import { livroParaConsulta } from '../dominio/leitura.ts'
import { serializarBase, type Livro } from '../dominio/livro.ts'
import type { LivroCru } from '../dominio/operacoes.ts'
import type { PessoalCru } from '../dominio/pessoal.ts'
import type { Acesso } from './banco.ts'

const API = 'https://api.github.com'
const LIMITE = 120_000
export const REPOSITORIO = 'biblioteca-dados'

export type TipoDeErro = 'chave' | 'permissao' | 'nao-encontrado' | 'limite' | 'sem-internet' | 'servidor' | 'base' | 'conflito' | 'recusado'

/** Falha com motivo conhecido. A mensagem é mostrada à pessoa e nunca contém a chave. */
export class ErroDeAcesso extends Error {
  tipo: TipoDeErro
  constructor(tipo: TipoDeErro, mensagem: string) {
    super(mensagem)
    this.tipo = tipo
  }
}

export const donoValido = (dono: string) => /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(dono)

async function buscar(url: string, init: RequestInit): Promise<Response> {
  // Conexão que não responde não pode prender a fila para sempre.
  const limite = 'any' in AbortSignal && init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(LIMITE)]) : init.signal
  try {
    return await fetch(url, { ...init, ...(limite ? { signal: limite } : {}) })
  } catch (erro) {
    if (init.signal?.aborted) throw erro
    throw new ErroDeAcesso('sem-internet', 'Não foi possível falar com o GitHub. Confira a internet e tente de novo.')
  }
}

const endereco = (acesso: Acesso, caminho: string) =>
  `${API}/repos/${encodeURIComponent(acesso.dono)}/${REPOSITORIO}/${caminho}`

async function pedir(acesso: Acesso, caminho: string, tipo: string, sinal?: AbortSignal, etag?: string) {
  const url = endereco(acesso, caminho)
  const cabecalhos = { Accept: tipo, Authorization: `Bearer ${acesso.chave}` }
  const init: RequestInit = { cache: 'no-store', headers: cabecalhos, ...(sinal ? { signal: sinal } : {}) }
  let resposta: Response
  if (etag) {
    try {
      resposta = await buscar(url, { ...init, headers: { ...cabecalhos, 'If-None-Match': etag } })
    } catch (erro) {
      if (sinal?.aborted) throw erro
      // Se um navegador barrar o cabeçalho extra, o pedido simples ainda funciona.
      resposta = await buscar(url, init)
    }
  } else resposta = await buscar(url, init)
  if (resposta.ok || resposta.status === 304) return resposta
  throw erroDaResposta(resposta)
}

/** Envia uma gravação. O corpo leva os dados; a chave vai só no cabeçalho. */
async function enviar(acesso: Acesso, metodo: 'PUT' | 'POST', caminho: string, dados: object, sinal?: AbortSignal) {
  const resposta = await buscar(endereco(acesso, caminho), {
    method: metodo,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${acesso.chave}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(dados),
    ...(sinal ? { signal: sinal } : {}),
  })
  if (resposta.ok) return resposta
  if (resposta.status === 409) throw new ErroDeAcesso('conflito', 'Os livros mudaram no GitHub durante o envio. Vamos tentar de novo.')
  if (resposta.status === 413 || resposta.status === 422)
    throw new ErroDeAcesso('recusado', `O GitHub recusou esta alteração (${resposta.status}).`)
  const erro = erroDaResposta(resposta)
  if (erro.tipo === 'permissao')
    throw new ErroDeAcesso('permissao', 'A chave não tem permissão para gravar. No GitHub, ponha Contents em Read and write.')
  throw erro
}

function erroDaResposta(r: Response): ErroDeAcesso {
  if (r.status === 401) return new ErroDeAcesso('chave', 'O GitHub não aceitou a chave de acesso. Ela pode ter vencido.')
  if (r.status === 429 || (r.status === 403 && (r.headers.get('X-RateLimit-Remaining') === '0' || r.headers.has('Retry-After'))))
    return new ErroDeAcesso('limite', 'O GitHub limitou os pedidos por enquanto. Tente de novo em uma hora.')
  if (r.status === 403)
    return new ErroDeAcesso('permissao', 'A chave não tem permissão para ler os livros. Confira a permissão Contents.')
  if (r.status === 404)
    return new ErroDeAcesso(
      'nao-encontrado',
      `Os livros não foram encontrados. Confira o usuário e se a chave dá acesso ao repositório ${REPOSITORIO}.`,
    )
  return new ErroDeAcesso('servidor', `O GitHub respondeu com erro (${r.status}). Tente de novo mais tarde.`)
}

/** Base com todos os campos originais, para gravar sem perder nada. */
export interface BaseCrua {
  versao: 1
  livros: LivroCru[]
}

function lerBase(texto: string): BaseCrua {
  let base: Partial<BaseCrua> | null
  try {
    base = JSON.parse(texto) as Partial<BaseCrua> | null
  } catch {
    throw new ErroDeAcesso('base', 'O arquivo livros.json está com erro e não pôde ser lido.')
  }
  if (typeof base?.versao === 'number' && base.versao > 1)
    throw new ErroDeAcesso('base', 'A base usa um formato mais novo. Feche e abra o aplicativo para atualizá-lo.')
  if (base?.versao !== 1 || !Array.isArray(base.livros))
    throw new ErroDeAcesso('base', 'O arquivo livros.json não está no formato esperado.')
  const ruim = base.livros.findIndex((l) => !l || typeof l.id !== 'string' || typeof l.titulo !== 'string')
  if (ruim >= 0) throw new ErroDeAcesso('base', `O livro número ${ruim + 1} de livros.json está sem id ou título.`)
  return base as BaseCrua
}

export const paraConsulta = (livros: LivroCru[]): Livro[] => livros.map((l) => livroParaConsulta({ ...l }))

export interface BaseBaixada {
  livros: Livro[]
  sha: string
  etag?: string
}

/** Devolve `null` quando a cópia conhecida ainda é a atual. */
export async function baixarBase(
  acesso: Acesso,
  conhecida?: { sha: string; etag?: string },
  sinal?: AbortSignal,
): Promise<BaseBaixada | null> {
  const arquivo = await pedir(
    acesso,
    'contents/livros.json',
    'application/vnd.github.object+json',
    sinal,
    conhecida?.etag,
  )
  if (arquivo.status === 304) return null
  const sha = await lerSha(arquivo, sinal)
  if (sha === conhecida?.sha) return null
  const etag = arquivo.headers.get('ETag')
  return { livros: paraConsulta((await baixarPeloSha(acesso, sha, sinal)).livros), sha, ...(etag ? { etag } : {}) }
}

async function lerSha(arquivo: Response, sinal?: AbortSignal): Promise<string> {
  const { sha } = (await corpo(() => arquivo.json(), sinal)) as { sha?: string }
  if (!sha) throw new ErroDeAcesso('base', 'O GitHub não informou a versão do arquivo.')
  return sha
}

/** O conteúdo vem pelo sha: assim os dois correspondem sempre, e não há o limite de 1 MB. */
async function baixarPeloSha(acesso: Acesso, sha: string, sinal?: AbortSignal): Promise<BaseCrua> {
  const conteudo = await pedir(acesso, `git/blobs/${sha}`, 'application/vnd.github.raw+json', sinal)
  return lerBase(await corpo(() => conteudo.text(), sinal))
}

export async function baixarBaseCrua(acesso: Acesso, sinal?: AbortSignal): Promise<{ base: BaseCrua; sha: string }> {
  const sha = await lerSha(await pedir(acesso, 'contents/livros.json', 'application/vnd.github.object+json', sinal), sinal)
  return { base: await baixarPeloSha(acesso, sha, sinal), sha }
}

/** `btoa` só aceita bytes: o texto vira UTF-8 antes, para os acentos chegarem inteiros. */
export function paraBase64(bytes: Uint8Array): string {
  let texto = ''
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(texto)
}

async function gravarArquivo(acesso: Acesso, caminho: string, mensagem: string, bytes: Uint8Array, sha?: string, sinal?: AbortSignal) {
  const dados = { message: mensagem, content: paraBase64(bytes), ...(sha ? { sha } : {}) }
  const resposta = await enviar(acesso, 'PUT', `contents/${codificar(caminho)}`, dados, sinal)
  // A gravação já valeu. Se a resposta não puder ser lida, a próxima atualização descobre o sha.
  const { content } = (await resposta.json().catch(() => ({}))) as { content?: { sha?: string } }
  return content?.sha
}

/** Grava a base sobre a versão `sha`. Se ela mudou no GitHub, falha com `conflito` e nada é sobrescrito. */
export const gravarBase = (acesso: Acesso, base: BaseCrua, sha: string, mensagem: string, sinal?: AbortSignal) =>
  gravarArquivo(acesso, 'livros.json', mensagem, new TextEncoder().encode(serializarBase(base)), sha, sinal)

const PESSOAL = 'contents/pessoal.json'

export interface PessoalBaixado {
  dados: PessoalCru
  /** Vazio enquanto o arquivo não existe. */
  sha: string
  etag?: string
}

/** Metas, planos e desejos. Devolve `null` quando a cópia conhecida ainda é a atual. */
export async function baixarPessoal(
  acesso: Acesso,
  conhecida?: { sha: string; etag?: string },
  sinal?: AbortSignal,
): Promise<PessoalBaixado | null> {
  let arquivo: Response
  try {
    arquivo = await pedir(acesso, PESSOAL, 'application/vnd.github.object+json', sinal, conhecida?.etag)
  } catch (erro) {
    // O arquivo nasce na primeira meta, plano ou desejo.
    if (erro instanceof ErroDeAcesso && erro.tipo === 'nao-encontrado') return conhecida?.sha === '' ? null : { dados: { versao: 1 }, sha: '' }
    throw erro
  }
  if (arquivo.status === 304) return null
  const sha = await lerSha(arquivo, sinal)
  if (sha === conhecida?.sha) return null
  const etag = arquivo.headers.get('ETag')
  const conteudo = await pedir(acesso, `git/blobs/${sha}`, 'application/vnd.github.raw+json', sinal)
  return { dados: lerPessoal(await corpo(() => conteudo.text(), sinal)), sha, ...(etag ? { etag } : {}) }
}

function lerPessoal(texto: string): PessoalCru {
  let dados: unknown
  try {
    dados = JSON.parse(texto)
  } catch {
    dados = undefined
  }
  // Nunca grava por cima de um arquivo que não entende.
  if (typeof dados !== 'object' || dados === null || (dados as PessoalCru).versao !== 1)
    throw new ErroDeAcesso('base', 'O arquivo pessoal.json não está no formato esperado.')
  return dados as PessoalCru
}

export async function gravarPessoal(acesso: Acesso, dados: PessoalCru, sha: string, mensagem: string, sinal?: AbortSignal) {
  const bytes = new TextEncoder().encode(JSON.stringify(dados, null, 2) + '\n')
  try {
    return await gravarArquivo(acesso, 'pessoal.json', mensagem, bytes, sha || undefined, sinal)
  } catch (erro) {
    // Sem sha, o GitHub recusa se outro aparelho acabou de criar o arquivo.
    if (!sha && erro instanceof ErroDeAcesso && erro.tipo === 'recusado') throw new ErroDeAcesso('conflito', erro.message)
    throw erro
  }
}

export async function gravarCapa(acesso: Acesso, caminho: string, foto: Blob, mensagem: string, sinal?: AbortSignal) {
  let sha: string | undefined
  try {
    sha = await lerSha(await pedir(acesso, `contents/${codificar(caminho)}`, 'application/vnd.github.object+json', sinal), sinal)
  } catch (erro) {
    if (!(erro instanceof ErroDeAcesso) || erro.tipo !== 'nao-encontrado') throw erro
  }
  await gravarArquivo(acesso, caminho, mensagem, new Uint8Array(await foto.arrayBuffer()), sha, sinal)
}

/** Aciona a tarefa do Claude em `biblioteca-dados`, que fecha a issue pelo título. */
export const abrirIssue = (acesso: Acesso, titulo: string, livroId: string, sinal?: AbortSignal) =>
  enviar(acesso, 'POST', 'issues', { title: `Completar: ${titulo}`, body: `Livro ${livroId}, pelo aplicativo.` }, sinal)

export interface Vocabulario {
  generos: string[]
  assuntos: Record<string, string>
  /** Prateleiras da tela inicial, na ordem em que aparecem. */
  estantes: string[]
}

export async function baixarVocabulario(acesso: Acesso, sinal?: AbortSignal): Promise<Vocabulario> {
  const r = await pedir(acesso, 'contents/vocabulario.json', 'application/vnd.github.raw+json', sinal)
  const v = (await corpo(() => r.json(), sinal)) as (Omit<Partial<Vocabulario>, 'estantes'> & { estantes?: unknown }) | null
  if (!Array.isArray(v?.generos) || typeof v.assuntos !== 'object' || !v.assuntos)
    throw new ErroDeAcesso('base', 'O arquivo vocabulario.json não está no formato esperado.')
  return { generos: v.generos, assuntos: v.assuntos, estantes: nomesDasEstantes(v.estantes) }
}

/** O arquivo guarda cada estante com a área e a CDD. O aplicativo só usa o nome e a ordem. */
const nomesDasEstantes = (v: unknown): string[] =>
  Array.isArray(v) ? v.flatMap((e: { nome?: unknown } | null) => (typeof e?.nome === 'string' && e.nome ? e.nome : [])) : []

const codificar = (caminho: string) => caminho.split('/').map(encodeURIComponent).join('/')

/** A conexão também pode cair no meio do download. */
async function corpo<T>(ler: () => Promise<T>, sinal?: AbortSignal): Promise<T> {
  try {
    return await ler()
  } catch (erro) {
    if (sinal?.aborted) throw erro
    throw new ErroDeAcesso('sem-internet', 'A conexão caiu durante o download. Tente de novo.')
  }
}

/** Devolve `null` se a imagem não existe no repositório. */
export async function baixarCapa(acesso: Acesso, caminho: string, sinal?: AbortSignal): Promise<Blob | null> {
  if (!/^(capas|fotos)\/[^/]+$/.test(caminho)) return null
  try {
    const r = await pedir(acesso, `contents/${codificar(caminho)}`, 'application/vnd.github.raw+json', sinal)
    const dados = await corpo(() => r.arrayBuffer(), sinal)
    return new Blob([dados], { type: tipoDaImagem(caminho) })
  } catch (erro) {
    if (erro instanceof ErroDeAcesso && erro.tipo === 'nao-encontrado') return null
    throw erro
  }
}

const tipoDaImagem = (caminho: string) =>
  /\.png$/i.test(caminho) ? 'image/png' : /\.webp$/i.test(caminho) ? 'image/webp' : 'image/jpeg'
