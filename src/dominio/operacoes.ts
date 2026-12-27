import type { Anotacao, Leitura, Livro } from './livro.ts'
import type { MudancaPessoal } from './pessoal.ts'
import { nomeDoCampo } from './rotulos.ts'

/** Livro como está em `livros.json`, inclusive com campos que o aplicativo não conhece. */
export type LivroCru = Record<string, unknown> & { id: string; titulo: string }

interface Comum {
  /** Começa pelo instante de criação: a ordem dos ids é a ordem de envio. */
  id: string
  dono: string
  livroId: string
  titulo: string
  /** Já enviada em uma tentativa anterior: falta só gravar `livros.json`. */
  fotoEnviada?: boolean
  foto?: Blob
  /** Motivo pelo qual esta operação parou e espera uma decisão da pessoa. */
  erro?: string
}

/** Mudanças em uma lista do diário, por id do item. `null` apaga o item ou o campo. */
export type MudancaDeItens<T> = Record<string, { [K in keyof Omit<T, 'id'>]?: T[K] | null } | null>

export interface Adicionar extends Comum {
  tipo: 'adicionar'
  livro: Livro
}
export interface Editar extends Comum {
  tipo: 'editar'
  /** Só o que mudou. `null` apaga o campo. */
  mudancas: Partial<Record<keyof Livro, unknown>>
  /**
   * Item por item, e nunca a lista inteira: outro aparelho pode ter escrito no mesmo livro.
   */
  leituras?: MudancaDeItens<Leitura>
  anotacoes?: MudancaDeItens<Anotacao>
  /** Dúvidas de `revisar` que a pessoa marcou como conferidas. */
  conferidas?: string[]
  /** Volta a pesquisa para pendente. */
  pesquisar?: boolean
}
export interface Remover extends Comum {
  tipo: 'remover'
}
/** A mesma mudança em vários livros, em uma gravação só. */
export interface EditarVarios extends Comum {
  tipo: 'varios'
  livros: string[]
  mudancas: Partial<Record<keyof Livro, unknown>>
}
/** Metas, planos e desejos, que ficam em `pessoal.json`. `livroId` identifica o item mudado. */
export interface MudarPessoal extends Comum {
  tipo: 'pessoal'
  pessoal: MudancaPessoal
}
export type Operacao = Adicionar | Editar | Remover | EditarVarios | MudarPessoal

type SemComum<T> = T extends Operacao ? Omit<T, 'id' | 'dono' | 'erro' | 'fotoEnviada'> : never
export type NovaOperacao = SemComum<Operacao>

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Dúvidas de cada campo, como a importação e a pesquisa as escrevem em `revisar`. Enquanto há uma,
 * a pesquisa pode trocar o valor do campo: por isso ela sai quando a pessoa o corrige.
 */
const DUVIDAS: Partial<Record<string, RegExp>> = {
  titulo: /^título /i,
  autores: /^(autor |confirmar o autor)/i,
  tradutores: /^tradutor /i,
  editora: /^editora /i,
  idiomas: /^idioma /i,
  descricao: /^descrição /i,
}
const duvidaDe = (campo: string, duvida: string) =>
  DUVIDAS[campo]?.test(duvida) || duvida.startsWith(`${campo} sugerido`) || duvida.startsWith(`${campo} diferente na fonte`)

export function mudarItens(original: unknown, mudancas: MudancaDeItens<{ id: string }>): unknown[] {
  const itens: unknown[] = original === undefined ? [] : Array.isArray(original) ? [...original] : [original]
  for (const [id, mudanca] of Object.entries(mudancas)) {
    const i = itens.findIndex((item) => objeto(item) && item.id === id)
    if (mudanca === null) {
      if (i >= 0) itens.splice(i, 1)
      continue
    }
    const item: Record<string, unknown> = { ...(i >= 0 ? (itens[i] as object) : { id }) }
    for (const [campo, valor] of Object.entries(mudanca)) {
      if (valor === null) delete item[campo]
      else item[campo] = valor
    }
    if (i >= 0) itens[i] = item
    else itens.push(item)
  }
  return itens
}

function editar(original: LivroCru, op: Pick<Editar, 'mudancas' | 'leituras' | 'anotacoes' | 'conferidas' | 'pesquisar'>): LivroCru {
  const livro: LivroCru = { ...original }
  const fontes = objeto(livro.fontes) ? { ...livro.fontes } : undefined
  for (const [campo, valor] of Object.entries(op.mudancas)) {
    if (valor === null) delete livro[campo]
    else livro[campo] = valor
    // O valor novo é da pessoa: a fonte antiga não vale mais para ele.
    if (fontes) delete fontes[campo]
  }
  for (const lista of ['leituras', 'anotacoes'] as const) {
    const mudancas = op[lista]
    if (!mudancas) continue
    const itens = mudarItens(livro[lista], mudancas)
    if (itens.length) livro[lista] = itens
    else delete livro[lista]
  }
  if (fontes && Object.keys(fontes).length) livro.fontes = fontes
  else if (fontes) delete livro.fontes
  if (livro.revisar !== undefined) {
    const atuais: unknown[] = Array.isArray(livro.revisar) ? livro.revisar : [livro.revisar]
    const corrigidos = Object.keys(op.mudancas)
    const restantes = atuais.filter(
      (d) => !op.conferidas?.includes(String(d)) && !corrigidos.some((campo) => duvidaDe(campo, String(d))),
    )
    if (!restantes.length) delete livro.revisar
    else if (restantes.length < atuais.length) livro.revisar = restantes
  }
  if (op.pesquisar) {
    const { naoEncontrados: _, data: __, ...resto } = objeto(livro.pesquisa) ? livro.pesquisa : {}
    livro.pesquisa = { ...resto, estado: 'pendente' }
  }
  return livro
}

/**
 * Aplica uma operação sobre a versão mais recente da base, sem tocar nos outros livros.
 * Repetir a mesma operação não muda nada: a resposta do GitHub pode se perder depois de gravar.
 * Devolve `null` se o livro a editar não existe mais.
 */
export function aplicar(livros: LivroCru[], op: Operacao): LivroCru[] | null {
  if (op.tipo === 'pessoal') return livros
  if (op.tipo === 'varios') {
    const escolhidos = new Set(op.livros)
    // Livro removido em outro aparelho não impede a mudança nos demais.
    const novos = livros.map((l) => (escolhidos.has(l.id) ? seMudou(l, editar(l, op)) : l))
    return novos.some((l, n) => l !== livros[n]) ? novos : livros
  }
  const i = livros.findIndex((l) => l.id === op.livroId)
  if (op.tipo === 'adicionar') return i >= 0 ? livros : [...livros, op.livro as unknown as LivroCru]
  if (op.tipo === 'remover') return i >= 0 ? livros.toSpliced(i, 1) : livros
  if (i < 0) return null
  const editado = seMudou(livros[i]!, editar(livros[i]!, op))
  return editado === livros[i] ? livros : livros.with(i, editado)
}

const seMudou = (antes: LivroCru, depois: LivroCru) => (JSON.stringify(depois) === JSON.stringify(antes) ? antes : depois)

/** Onde fica, no repositório, a foto que acompanha a alteração. */
export function caminhoDaFoto(op: Operacao): string | undefined {
  if (op.tipo === 'adicionar') return op.livro.capa
  if (op.tipo !== 'editar') return undefined
  if (typeof op.mudancas.capa === 'string') return op.mudancas.capa
  for (const a of Object.values(op.anotacoes ?? {})) if (typeof a?.foto === 'string') return a.foto
  return undefined
}

const VERBOS = { adicionar: 'Adiciona', editar: 'Edita', remover: 'Remove', varios: 'Edita', pessoal: 'Atualiza' } as const
export const mensagemDoCommit = (op: Operacao) => `${VERBOS[op.tipo]}: ${op.titulo}`

/** O que a alteração faz, para a pessoa reconhecê-la na lista de pendentes. */
export function detalheDaOperacao(op: Operacao): string {
  if (op.tipo === 'adicionar') return 'Livro novo'
  if (op.tipo === 'remover') return 'Exclusão'
  if (op.tipo === 'varios') return Object.keys(op.mudancas).map(nomeDoCampo).join(', ')
  if (op.tipo === 'pessoal') return op.pessoal.metas ? 'Meta de leitura' : op.pessoal.desejos ? 'Lista de desejos' : 'Plano de leitura'
  return [
    ...Object.keys(op.mudancas).map(nomeDoCampo),
    ...(op.leituras ? ['Diário de leitura'] : []),
    ...Object.values(op.anotacoes ?? {}).map((a) => (a ? 'Citação ou anotação' : 'Exclusão de anotação')),
    ...(op.conferidas ?? []).map((d) => `Conferido: ${d}`),
    ...(op.pesquisar ? ['Pedido de pesquisa'] : []),
  ].join(', ')
}

/** A pesquisa do Claude é pedida em livro novo e em "Pesquisar de novo". */
export const pedePesquisa = (op: Operacao) =>
  (op.tipo === 'adicionar' && op.livro.pesquisa?.estado === 'pendente') || (op.tipo === 'editar' && op.pesquisar === true)
