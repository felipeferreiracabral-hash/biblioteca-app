import type { Livro } from './livro.ts'

const TEXTOS = [
  'subtitulo', 'isbn', 'editora', 'formato', 'serie', 'volume', 'descricao', 'resumo', 'adicionadoEm', 'capa',
  'tituloOriginal', 'idiomaOriginal', 'genero', 'estante', 'cdd',
]
const NUMEROS = ['ano', 'paginas', 'nota', 'exemplares', 'anoOriginal']
const LISTAS = [
  'autores', 'tradutores', 'ilustradores', 'organizadores', 'idiomas', 'categorias', 'etiquetas', 'assuntos', 'revisar',
]

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const comoTexto = (v: unknown) => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : undefined)

function comoNumero(v: unknown): number | undefined {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined
}

function comoLista(v: unknown): string[] | undefined {
  const itens = (Array.isArray(v) ? v : [v]).flatMap((item) => comoTexto(item) ?? [])
  return itens.length ? [...new Set(itens)] : undefined
}

function comoPesquisa(v: unknown): Livro['pesquisa'] {
  if (!objeto(v) || (v.estado !== 'pendente' && v.estado !== 'concluida')) return undefined
  const data = comoTexto(v.data)
  const naoEncontrados = comoLista(v.naoEncontrados)
  return { estado: v.estado, ...(data ? { data } : {}), ...(naoEncontrados ? { naoEncontrados } : {}) }
}

/**
 * A base é escrita fora do aplicativo, e um campo com o tipo errado não pode derrubar a consulta.
 * O resultado serve só para mostrar. Para gravar, parta sempre do livro original lido do GitHub.
 */
export function livroParaConsulta(original: Record<string, unknown> & { id: string; titulo: string }): Livro {
  const livro: Record<string, unknown> = { ...original }
  const ajustar = (campos: string[], converter: (v: unknown) => unknown) => {
    for (const campo of campos) {
      if (!(campo in livro)) continue
      const valor = converter(livro[campo])
      if (valor === undefined) delete livro[campo]
      else livro[campo] = valor
    }
  }
  ajustar(TEXTOS, comoTexto)
  ajustar(NUMEROS, comoNumero)
  ajustar(LISTAS, comoLista)
  ajustar(['pesquisa'], comoPesquisa)
  ajustar(['fontes'], (v) =>
    objeto(v) ? Object.fromEntries(Object.entries(v).filter(([, endereco]) => typeof endereco === 'string')) : undefined,
  )
  if (livro.status !== 'lido' && livro.status !== 'lendo') livro.status = 'nao-lido'
  return livro as unknown as Livro
}
