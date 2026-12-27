import { mudarItens, type MudancaDeItens } from './operacoes.ts'

/**
 * O que é da pessoa e não de um livro: metas, planos de leitura e lista de desejos. Fica em `pessoal.json`,
 * separado de `livros.json`, para que nenhuma ferramenta de catalogação mexa nele.
 */
export interface Meta {
  /** O ano, como `2027`. */
  id: string
  livros: number
}
export interface Plano {
  id: string
  nome: string
  criadoEm?: string
}
/** Um livro dentro de um plano. Cada um é um item, para dois aparelhos poderem mexer no mesmo plano. */
export interface Passo {
  id: string
  plano: string
  livro: string
  posicao: number
}
export interface Desejo {
  id: string
  titulo: string
  autores?: string[]
  editora?: string
  isbn?: string
  criadoEm?: string
}
export interface Pessoal {
  metas: Meta[]
  planos: Plano[]
  passos: Passo[]
  desejos: Desejo[]
}
export type MudancaPessoal = { [K in keyof Pessoal]?: MudancaDeItens<Pessoal[K][number]> }

/** Como está no arquivo, inclusive com o que o aplicativo não conhece. */
export type PessoalCru = Record<string, unknown>

export const PESSOAL_VAZIO: Pessoal = { metas: [], planos: [], passos: [], desejos: [] }
const LISTAS = ['metas', 'planos', 'passos', 'desejos'] as const

/** Repetir a mesma mudança não altera nada: devolve o próprio original. */
export function aplicarPessoal(original: PessoalCru, mudancas: MudancaPessoal): PessoalCru {
  const novo = { ...original }
  for (const lista of LISTAS) {
    const m = mudancas[lista]
    if (!m) continue
    const itens = mudarItens(novo[lista], m)
    if (itens.length) novo[lista] = itens
    else delete novo[lista]
  }
  return JSON.stringify(novo) === JSON.stringify(original) ? original : novo
}

const texto = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
const itens = (v: unknown) =>
  (Array.isArray(v) ? (v as unknown[]) : []).filter(
    (i): i is Record<string, unknown> & { id: string } => typeof i === 'object' && i !== null && !!texto((i as { id?: unknown }).id),
  )

/** Só para mostrar: descarta o que estiver com o tipo errado, sem mudar o arquivo. */
export function paraPessoal(cru: PessoalCru): Pessoal {
  const planos = itens(cru.planos).flatMap(({ id, nome, criadoEm }) =>
    texto(nome) ? [{ id, nome: nome as string, ...(texto(criadoEm) ? { criadoEm: criadoEm as string } : {}) }] : [],
  )
  const existentes = new Set(planos.map((p) => p.id))
  return {
    metas: itens(cru.metas).flatMap(({ id, livros }) =>
      /^\d{4}$/.test(id) && typeof livros === 'number' && livros > 0 ? [{ id, livros }] : [],
    ),
    planos,
    passos: itens(cru.passos)
      .flatMap(({ id, plano, livro, posicao }) =>
        texto(plano) && texto(livro) && existentes.has(plano as string)
          ? [{ id, plano: plano as string, livro: livro as string, posicao: typeof posicao === 'number' ? posicao : 0 }]
          : [],
      )
      .sort((a, b) => a.posicao - b.posicao || a.id.localeCompare(b.id)),
    desejos: itens(cru.desejos).flatMap(({ id, titulo, autores, editora, isbn, criadoEm }) => {
      if (!texto(titulo)) return []
      const nomes = Array.isArray(autores) ? autores.filter((a): a is string => !!texto(a)) : []
      return [
        {
          id,
          titulo: titulo as string,
          ...(nomes.length ? { autores: nomes } : {}),
          ...(texto(editora) ? { editora: editora as string } : {}),
          ...(texto(isbn) ? { isbn: isbn as string } : {}),
          ...(texto(criadoEm) ? { criadoEm: criadoEm as string } : {}),
        },
      ]
    }),
  }
}

// Metas

export interface Ritmo {
  faltam: number
  /** Um livro a cada tantos dias, até o fim do ano. Ausente se o ano já acabou ou ainda não começou. */
  dias?: number
}

export function ritmoDaMeta(meta: Meta, lidos: number, hoje: string): Ritmo {
  const faltam = Math.max(0, meta.livros - lidos)
  if (!faltam || hoje.slice(0, 4) !== meta.id) return { faltam }
  const restantes = Math.round((Date.parse(`${meta.id}-12-31`) - Date.parse(hoje)) / 86_400_000) + 1
  return { faltam, dias: Math.floor(restantes / faltam) }
}

// Planos

/** O id junta plano e livro: acrescentar duas vezes, em dois aparelhos, dá o mesmo item. */
export const idDoPasso = (plano: string, livro: string) => `${plano}:${livro}`

export const passosDoPlano = (p: Pessoal, plano: string) => p.passos.filter((x) => x.plano === plano)

export function acrescentarAoPlano(p: Pessoal, plano: string, livros: string[]): MudancaPessoal {
  const atuais = passosDoPlano(p, plano)
  const ultima = atuais.at(-1)?.posicao ?? 0
  const novos = livros.filter((l) => !atuais.some((x) => x.livro === l))
  return { passos: Object.fromEntries(novos.map((livro, i) => [idDoPasso(plano, livro), { plano, livro, posicao: ultima + i + 1 }])) }
}

/** Troca de lugar com o vizinho. Só mexe nos dois. */
export function moverNoPlano(p: Pessoal, plano: string, livro: string, sentido: -1 | 1): MudancaPessoal | undefined {
  const passos = passosDoPlano(p, plano)
  const i = passos.findIndex((x) => x.livro === livro)
  const [este, vizinho] = [passos[i], passos[i + sentido]]
  if (!este || !vizinho) return undefined
  if (este.posicao !== vizinho.posicao) return { passos: { [este.id]: { posicao: vizinho.posicao }, [vizinho.id]: { posicao: este.posicao } } }
  // Dois aparelhos acrescentaram ao mesmo tempo e empataram: refaz a numeração.
  const ordem = passos.with(i, vizinho).with(i + sentido, este)
  return { passos: Object.fromEntries(ordem.map((x, n) => [x.id, { posicao: n + 1 }])) }
}

export const apagarPlano = (p: Pessoal, plano: string): MudancaPessoal => ({
  planos: { [plano]: null },
  passos: Object.fromEntries(passosDoPlano(p, plano).map((x) => [x.id, null])),
})
