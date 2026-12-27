import { useSyncExternalStore } from 'react'
import { indexar, type LivroIndexado } from '../dominio/busca.ts'
import { ordenarPorTitulo } from '../dominio/filtros.ts'
import type { Livro } from '../dominio/livro.ts'
import { aplicarPessoal, paraPessoal, PESSOAL_VAZIO, type Pessoal } from '../dominio/pessoal.ts'
import { aplicar, caminhoDaFoto, mensagemDoCommit, pedePesquisa, type LivroCru, type MudarPessoal, type NovaOperacao, type Operacao } from '../dominio/operacoes.ts'
import { esquecerRascunhos } from '../rascunho.ts'
import { apagar, apagarCapas, apagarTudo, atualizarNaFila, gravar, ler, lerFila, type Acesso, type CopiaLocal } from './banco.ts'
import { desfazerCapa, esquecerCapas, trocarCapa } from './capas.ts'
import {
  abrirIssue,
  baixarBase,
  baixarBaseCrua,
  baixarPessoal,
  baixarVocabulario,
  ErroDeAcesso,
  gravarBase,
  gravarCapa,
  gravarPessoal,
  paraConsulta,
  type BaseBaixada,
  type PessoalBaixado,
  type Vocabulario,
} from './github.ts'

export interface Estado {
  fase: 'abrindo' | 'sem-acesso' | 'pronto'
  dono: string
  /** Ordenado por título. */
  indice: LivroIndexado[]
  porId: Map<string, Livro>
  /** Metas, planos e desejos, com as alterações da fila. */
  pessoal: Pessoal
  conferidaEm?: number
  /** Nomes das prateleiras, na ordem do vocabulário. */
  estantes: string[]
  sincronizando: boolean
  erro?: ErroDeAcesso
  /** Alterações que o GitHub ainda não confirmou, na ordem de envio. Os livros acima já as mostram. */
  fila: Operacao[]
  /** Última alteração confirmada pelo GitHub desde que o aplicativo abriu. */
  salva?: Operacao
}

const INICIAL: Estado = { fase: 'abrindo', dono: '', indice: [], porId: new Map(), pessoal: PESSOAL_VAZIO, estantes: [], sincronizando: false, fila: [] }
const INTERVALO = 5 * 60_000
const TENTATIVAS = 6

let estado = INICIAL
let acesso: Acesso | undefined
let copia: CopiaLocal | undefined
let copiaPessoal: PessoalBaixado | undefined
/** Fila do aparelho, inclusive de outro usuário que já se conectou aqui. */
let fila: Operacao[] = []
let ultimoId = 0
/** Cancela downloads em andamento ao esquecer o aparelho ou trocar a chave. */
let sessao = new AbortController()
let emAndamento: Promise<void> | undefined
/** Troca de chave em andamento. Esquecer o aparelho também a cancela. */
let conexao: { controle: AbortController; termino: Promise<void> } | undefined
/** Avisa as outras abas abertas de que o aparelho foi esquecido. */
let canal: BroadcastChannel | undefined
/** Avisa as outras abas de que a fila ou a cópia mudaram. */
let canalDaFila: BroadcastChannel | undefined
let ultimaTentativa = 0
const ouvintes = new Set<() => void>()

function mudar(parte: Partial<Estado>) {
  estado = { ...estado, ...parte }
  for (const avisar of ouvintes) avisar()
}

const assinar = (avisar: () => void) => {
  ouvintes.add(avisar)
  return () => void ouvintes.delete(avisar)
}

export const lerEstado = () => estado
export const acessoAtual = () => acesso
export const sinalDaSessao = () => sessao.signal
export const useAcervo = () => useSyncExternalStore(assinar, lerEstado)

const doDono = (op: Operacao) => op.dono.toLowerCase() === acesso?.dono.toLowerCase()

/** Livros da cópia com as alterações da fila por cima. */
function camposDaCopia(c: CopiaLocal | undefined): Partial<Estado> {
  const minhas = fila.filter(doDono)
  let livros = c?.livros ?? []
  for (const op of minhas) livros = (aplicar(livros as unknown as LivroCru[], op) ?? livros) as unknown as Livro[]
  return {
    indice: indexar(ordenarPorTitulo(livros)),
    porId: new Map(livros.map((l) => [l.id, l])),
    pessoal: paraPessoal(
      minhas.reduce((dados, op) => (op.tipo === 'pessoal' ? aplicarPessoal(dados, op.pessoal) : dados), copiaPessoal?.dados ?? {}),
    ),
    fila: minhas,
    ...(c ? { conferidaEm: c.conferidaEm } : {}),
  }
}

const comoErro = (erro: unknown) =>
  erro instanceof ErroDeAcesso ? erro : new ErroDeAcesso('servidor', 'Algo deu errado ao atualizar os livros.')

/** Abre a cópia do aparelho primeiro e só depois procura novidades na internet. */
export async function iniciar(): Promise<void> {
  try {
    ;[acesso, copia, copiaPessoal, fila] = await Promise.all([
      ler('geral', 'acesso'),
      ler('geral', 'copia'),
      ler('geral', 'pessoal'),
      lerFila(),
    ])
  } catch {
    // Navegação anônima ou armazenamento bloqueado: segue sem cópia local.
  }
  if (!acesso) {
    mudar({ fase: 'sem-acesso' })
    return
  }
  const estantes = (await ler('geral', 'vocabulario').catch(() => undefined))?.estantes ?? []
  let campos: Partial<Estado> = {}
  try {
    if (copia || copiaPessoal || fila.length) campos = camposDaCopia(copia)
  } catch {
    // Cópia ilegível: baixa tudo de novo em vez de deixar a tela em branco.
    copia = undefined
    campos = camposDaCopia(undefined)
  }
  mudar({ fase: 'pronto', dono: acesso.dono, estantes, ...campos })
  await sincronizar()
}

export function sincronizar(): Promise<void> {
  emAndamento ??= executar().finally(() => (emAndamento = undefined))
  return emAndamento
}

async function executar(): Promise<void> {
  if (!acesso) return
  const { signal } = sessao
  ultimaTentativa = Date.now()
  mudar({ sincronizando: true })
  let erro: unknown
  let enviou = false
  try {
    enviou = await umaAbaPorVez(() => enviarFila(signal), signal)
  } catch (e) {
    // A consulta não depende do envio: ainda vale procurar novidades.
    erro = e
  }
  if (signal.aborted) return
  try {
    // Logo depois de gravar, o GitHub ainda pode devolver a versão anterior.
    if (!enviou) {
      const baixada = await baixarBase(acesso, copia, signal)
      if (signal.aborted) return
      const nova = baixada && atrasada(baixada.sha) ? null : baixada
      // Outra aba pode ter esquecido o aparelho: não regrava os livros depois disso.
      if (!(await ler('geral', 'acesso').catch(() => acesso))) {
        zerar()
        return
      }
      if (signal.aborted) return
      await guardar(nova)
      await atualizarPessoal(signal)
    }
  } catch (e) {
    erro ??= e
  }
  if (!signal.aborted) mudar({ sincronizando: false, erro: erro === undefined ? undefined : comoErro(erro) })
}

async function atualizarPessoal(sinal: AbortSignal): Promise<void> {
  if (!acesso) return
  const antes = copiaPessoal
  const nova = await baixarPessoal(acesso, copiaPessoal, sinal)
  // Uma gravação pode ter terminado durante o download: a cópia dela é mais nova.
  if (sinal.aborted || !nova || atrasada(nova.sha) || copiaPessoal !== antes) return
  copiaPessoal = nova
  mudar(camposDaCopia(copia))
  await gravar('geral', 'pessoal', nova).catch(() => undefined)
}

/** Uma gravação por vez, mesmo com o aplicativo aberto em duas abas. O sinal desiste da espera. */
const umaAbaPorVez = <T>(tarefa: () => Promise<T>, signal: AbortSignal): Promise<T> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? (navigator.locks.request('biblioteca-pessoal:envio', { signal }, tarefa) as Promise<T>)
    : tarefa()

/**
 * Versões que este aparelho acabou de substituir. O GitHub pode devolvê-las por alguns segundos,
 * e decidir por elas faria uma alteração parecer já gravada. O sha vem do conteúdo e pode voltar a
 * valer, então cada um é lembrado por pouco tempo.
 */
const substituidas = new Map<string, number>()
const atrasada = (sha: string) => Date.now() - (substituidas.get(sha) ?? 0) < 60_000

/** Envia as alterações na ordem. A que não puder valer fica parada até a pessoa decidir, sem prender as outras. */
async function enviarFila(sinal: AbortSignal): Promise<boolean> {
  let enviou = false
  await relerFila()
  for (;;) {
    sinal.throwIfAborted()
    const parados = new Set<string>()
    const op = fila.find((o) => {
      if (!doDono(o)) return false
      if (o.erro) parados.add(o.livroId)
      return !parados.has(o.livroId)
    })
    if (!op || !acesso) return enviou
    try {
      await enviarOperacao(acesso, op, sinal)
      enviou = true
    } catch (erro) {
      if (!(erro instanceof ErroDeAcesso) || erro.tipo !== 'recusado') throw erro
      await trocarNaFila({ ...op, erro: erro.message })
    }
  }
}

async function enviarOperacao(comAcesso: Acesso, op: Operacao, sinal: AbortSignal): Promise<void> {
  const caminho = caminhoDaFoto(op)
  if (op.foto && !op.fotoEnviada && caminho) {
    const { foto } = op
    await insistir(() => gravarCapa(comAcesso, caminho, foto, `${mensagemDoCommit(op)} (${caminho.startsWith('fotos/') ? 'foto' : 'capa'})`, sinal), sinal)
    op = { ...op, fotoEnviada: true }
    await trocarNaFila(op)
  }
  if (op.tipo === 'pessoal') return enviarPessoal(comAcesso, op, sinal)
  let capaAntiga: unknown
  const nova = await insistir(async () => {
    const { base, sha } = await baixarBaseCrua(comAcesso, sinal)
    if (atrasada(sha)) throw new ErroDeAcesso('conflito', 'O GitHub ainda está atualizando os livros. Vamos tentar de novo.')
    capaAntiga = base.livros.find((l) => l.id === op.livroId)?.capa
    const livros = aplicar(base.livros, op)
    if (!livros) throw new ErroDeAcesso('recusado', 'Este livro foi removido da base em outro lugar.')
    // Já estava gravado: a resposta de uma tentativa anterior se perdeu.
    if (livros === base.livros) return { livros, sha }
    const novoSha = await gravarBase(comAcesso, { ...base, livros }, sha, mensagemDoCommit(op), sinal)
    substituidas.set(sha, Date.now())
    if (novoSha) substituidas.delete(novoSha)
    return { livros, sha: novoSha }
  }, sinal)
  // A partir daqui o GitHub já confirmou: a alteração sai da fila mesmo que o resto falhe.
  copia = { livros: paraConsulta(nova.livros), sha: nova.sha ?? '', conferidaEm: Date.now() }
  if (!sinal.aborted) await gravar('geral', 'copia', copia).catch(() => undefined)
  await tirarDaFila(op)
  if (sinal.aborted) return
  // A foto retirada não pode reaparecer se a pesquisa puser outra capa no mesmo caminho.
  if (op.tipo === 'editar' && op.mudancas.capa === null && typeof capaAntiga === 'string') await desfazerCapa(capaAntiga)
  mudar({ salva: op })
  // Se falhar, a execução diária da tarefa encontra o livro pelo estado da pesquisa.
  const seraExcluido = fila.some((o) => o.tipo === 'remover' && o.livroId === op.livroId && doDono(o))
  if (pedePesquisa(op) && !seraExcluido) await abrirIssue(comAcesso, op.titulo, op.livroId, sinal).catch(() => undefined)
}

async function enviarPessoal(comAcesso: Acesso, op: MudarPessoal, sinal: AbortSignal): Promise<void> {
  const nova = await insistir(async () => {
    let lido: PessoalBaixado
    try {
      lido = (await baixarPessoal(comAcesso, undefined, sinal))!
    } catch (erro) {
      // Um arquivo ilegível para só esta alteração, e não a fila inteira.
      if (erro instanceof ErroDeAcesso && erro.tipo === 'base') throw new ErroDeAcesso('recusado', erro.message)
      throw erro
    }
    const { dados: antes, sha } = lido
    if (atrasada(sha)) throw new ErroDeAcesso('conflito', 'O GitHub ainda está atualizando os dados. Vamos tentar de novo.')
    const dados = aplicarPessoal(antes, op.pessoal)
    if (dados === antes) return { dados, sha }
    const novoSha = await gravarPessoal(comAcesso, dados, sha, mensagemDoCommit(op), sinal)
    substituidas.set(sha, Date.now())
    if (novoSha) substituidas.delete(novoSha)
    // Sem o sha novo, um valor que nunca coincide força a próxima leitura.
    return { dados, sha: novoSha ?? '?' }
  }, sinal)
  copiaPessoal = nova
  if (!sinal.aborted) await gravar('geral', 'pessoal', nova).catch(() => undefined)
  await tirarDaFila(op)
  if (!sinal.aborted) mudar({ salva: op })
}

/** Em conflito, relê a base e reaplica só esta operação. */
async function insistir<T>(tentar: () => Promise<T>, sinal: AbortSignal): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      return await tentar()
    } catch (erro) {
      if (!(erro instanceof ErroDeAcesso) || erro.tipo !== 'conflito' || n === TENTATIVAS) throw erro
      await new Promise((seguir) => setTimeout(seguir, n * espera))
      sinal.throwIfAborted()
    }
  }
}
let espera = 500
export const definirEspera = (ms: number) => void (espera = ms)

// Fila

async function relerFila() {
  fila = await lerFila().catch(() => fila)
}

function mostrarFila() {
  mudar(camposDaCopia(copia))
  canalDaFila?.postMessage('mudou')
}

async function trocarNaFila(op: Operacao) {
  await atualizarNaFila(op)
  fila = fila.map((o) => (o.id === op.id ? op : o))
  mostrarFila()
}

async function tirarDaFila(op: Operacao) {
  // Se o aparelho não deixar apagar, a repetição não muda nada no GitHub.
  await apagar('fila', op.id).catch(() => undefined)
  fila = fila.filter((o) => o.id !== op.id)
  mostrarFila()
}

/** Guarda a alteração no aparelho e tenta enviar. Só rejeita se nem o aparelho puder guardá-la. */
export async function registrar(nova: NovaOperacao): Promise<void> {
  if (!acesso) throw new ErroDeAcesso('chave', 'Conecte este aparelho antes de salvar.')
  ultimoId = Math.max(Date.now(), ultimoId + 1)
  const op = { ...nova, id: `${String(ultimoId).padStart(15, '0')}-${crypto.randomUUID()}`, dono: acesso.dono } as Operacao
  try {
    await gravar('fila', op.id, op)
  } catch {
    throw new ErroDeAcesso('servidor', 'O aparelho não deixou guardar a alteração. Confira o espaço livre e tente de novo.')
  }
  const caminho = caminhoDaFoto(op)
  if (op.foto && caminho) await trocarCapa(caminho, op.foto).catch(() => undefined)
  fila = [...fila.filter((o) => o.id !== op.id), op]
  estado = { ...estado, salva: undefined }
  mostrarFila()
  enviarQuandoPuder()
}

/** Uma atualização em andamento pode já ter passado pela fila. */
function enviarQuandoPuder() {
  void (emAndamento ?? Promise.resolve()).then(() => {
    if (temParaEnviar()) void sincronizar()
  })
}

const temParaEnviar = () => fila.some((o) => doDono(o) && !o.erro)

/** Desiste de uma alteração não enviada. Sem o cadastro, as outras alterações do mesmo livro não têm onde valer. */
export async function descartar(op: Operacao): Promise<void> {
  // Espera o envio em andamento, aqui ou em outra aba: ele pode ser justamente o desta alteração.
  await emAndamento
  await umaAbaPorVez(async () => {
    await relerFila()
    if (!fila.some((o) => o.id === op.id)) {
      mostrarFila()
      throw new ErroDeAcesso('conflito', 'Esta alteração já tinha sido enviada ao GitHub.')
    }
    await tirarDescartadas(op)
  }, sessao.signal)
}

async function tirarDescartadas(op: Operacao) {
  const saem = op.tipo === 'adicionar' ? fila.filter((o) => o.livroId === op.livroId) : [op]
  for (const o of saem) {
    await apagar('fila', o.id)
    const caminho = caminhoDaFoto(o)
    if (o.foto && caminho) await desfazerCapa(caminho)
  }
  fila = fila.filter((o) => !saem.some((s) => s.id === o.id))
  mostrarFila()
}

export async function tentarDeNovo(): Promise<void> {
  for (const op of fila.filter((o) => doDono(o) && o.erro)) {
    const { erro: _, ...limpa } = op
    await trocarNaFila(limpa as Operacao)
  }
  enviarQuandoPuder()
}

/** Gêneros e assuntos permitidos, do repositório privado. Sem internet, vale a última cópia. */
export async function obterVocabulario(): Promise<Vocabulario | undefined> {
  const { signal } = sessao
  const guardado = await ler('geral', 'vocabulario').catch(() => undefined)
  if (!acesso) return guardado
  try {
    const novo = await baixarVocabulario(acesso, signal)
    if (!signal.aborted) {
      mudar({ estantes: novo.estantes })
      await gravar('geral', 'vocabulario', novo).catch(() => undefined)
    }
    return novo
  } catch {
    return guardado
  }
}

async function guardar(nova: BaseBaixada | null): Promise<void> {
  const conferidaEm = Date.now()
  if (nova) {
    const candidata = { ...nova, conferidaEm }
    const campos = camposDaCopia(candidata)
    copia = candidata
    mudar(campos)
  } else if (copia) {
    copia = { ...copia, conferidaEm }
    mudar({ conferidaEm })
  }
  // A ordem das prateleiras muda junto com a base. Sem ela, valem a última guardada ou a alfabética.
  if (nova || !estado.estantes.length) void obterVocabulario()
  // Sem espaço para gravar, a consulta continua com o que está na memória.
  if (copia) await gravar('geral', 'copia', copia).catch(() => undefined)
}

/** Testa a chave baixando os livros. Só guarda no aparelho se funcionar. */
export function conectar(novo: Acesso): Promise<void> {
  conexao?.controle.abort()
  const anterior = conexao?.termino
  const controle = new AbortController()
  const resultado = (async () => {
    await anterior
    await executarConexao(novo, controle.signal)
  })()
  conexao = { controle, termino: resultado.catch(() => undefined) }
  return resultado
}

async function executarConexao(novo: Acesso, sinal: AbortSignal): Promise<void> {
  const mesmoDono = acesso?.dono.toLowerCase() === novo.dono.toLowerCase()
  const antes = copia
  const nova = await baixarBase(novo, mesmoDono ? copia : undefined, sinal)
  sinal.throwIfAborted()
  sessao.abort()
  await emAndamento
  sessao = new AbortController()
  if (!mesmoDono) {
    esquecerCapas()
    await apagarCapas().catch(() => undefined)
    copiaPessoal = undefined
    await apagar('geral', 'pessoal').catch(() => undefined)
  }
  sinal.throwIfAborted()
  acesso = novo
  await relerFila()
  // Se uma gravação terminou durante o download, a cópia dela é mais nova.
  await guardar(mesmoDono && copia !== antes ? null : nova)
  sinal.throwIfAborted()
  await gravar('geral', 'acesso', novo).catch(() => {
    throw new ErroDeAcesso('servidor', 'O navegador não deixou guardar a chave. Saia da navegação anônima e tente de novo.')
  })
  sinal.throwIfAborted()
  void navigator.storage?.persist?.().catch(() => undefined)
  mudar({ fase: 'pronto', dono: novo.dono, sincronizando: false, erro: undefined })
  // Uma gravação pode ter terminado durante a troca: envia o que restou e confere a base.
  if (temParaEnviar()) void sincronizar()
  // Sem elas, a consulta aos livros já funciona: uma falha aqui fica para a próxima atualização.
  else void atualizarPessoal(sessao.signal).catch(() => undefined)
}

function zerar() {
  conexao?.controle.abort()
  sessao.abort()
  sessao = new AbortController()
  acesso = undefined
  copia = undefined
  copiaPessoal = undefined
  fila = []
  substituidas.clear()
  esquecerRascunhos()
  esquecerCapas()
  estado = INICIAL
  mudar({ fase: 'sem-acesso' })
}

/** Apaga a chave, os livros e as capas deste aparelho. Nada muda no GitHub. */
export async function esquecerAparelho(): Promise<void> {
  sessao.abort()
  conexao?.controle.abort()
  // As outras abas também param, antes de os dados serem apagados.
  canal?.postMessage('esquecer')
  // Espera quem já estava gravando, para apagar por último.
  await Promise.all([emAndamento, conexao?.termino])
  try {
    // Se outra aba não responder, apaga mesmo assim.
    let apagou = false
    const apagarAgora = async () => {
      apagou = true
      await apagarTudo()
    }
    await umaAbaPorVez(apagarAgora, AbortSignal.timeout(3000)).catch((erro: unknown) => {
      if (apagou) throw erro
      return apagarTudo()
    })
  } catch (erro) {
    sessao = new AbortController()
    mudar({ sincronizando: false })
    throw erro
  }
  canal?.postMessage('esquecer')
  zerar()
}

/** Procura novidades ao voltar para o aplicativo e quando a internet volta. */
export function acompanharAparelho(): void {
  canal = new BroadcastChannel('biblioteca-pessoal')
  canal.onmessage = zerar
  canalDaFila = new BroadcastChannel('biblioteca-pessoal:fila')
  canalDaFila.onmessage = () => void relerAparelho()
  addEventListener('online', () => void sincronizar())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (temParaEnviar() || Date.now() - ultimaTentativa > INTERVALO)) void sincronizar()
  })
  // O celular nem sempre avisa que a internet voltou.
  setInterval(() => {
    if (document.visibilityState === 'visible' && temParaEnviar()) void sincronizar()
  }, 60_000)
}

async function relerAparelho() {
  if (!acesso) return
  await relerFila()
  copia = (await ler('geral', 'copia').catch(() => undefined)) ?? copia
  copiaPessoal = (await ler('geral', 'pessoal').catch(() => undefined)) ?? copiaPessoal
  if (acesso) mudar(camposDaCopia(copia))
}
