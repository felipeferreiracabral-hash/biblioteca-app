import type { Anotacao, Leitura, Livro } from './livro.ts'

const TEXTOS = [
  'subtitulo', 'isbn', 'editora', 'formato', 'serie', 'volume', 'descricao', 'resumo', 'adicionadoEm', 'capa',
  'tituloOriginal', 'idiomaOriginal', 'genero', 'estante', 'cdd', 'local',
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

const comoData = (v: unknown) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v.slice(0, 10))) ? v.slice(0, 10) : undefined

const comId = (v: unknown) => (Array.isArray(v) ? v : [v]).filter((i): i is Record<string, unknown> & { id: string } => objeto(i) && typeof i.id === 'string' && i.id !== '')

const semVazios = <T extends object>(item: T) => Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined)) as T

function comoLeituras(v: unknown): Leitura[] | undefined {
  const itens = comId(v).map((i) => semVazios({ id: i.id, inicio: comoData(i.inicio), fim: comoData(i.fim), pagina: comoNumero(i.pagina) }) as Leitura)
  // Em ordem de tempo. A que não terminou é a mais recente.
  const quando = (l: Leitura) => l.fim ?? '9999'
  return itens.length ? itens.sort((a, b) => quando(a).localeCompare(quando(b)) || (a.inicio ?? '').localeCompare(b.inicio ?? '')) : undefined
}

function comoAnotacoes(v: unknown): Anotacao[] | undefined {
  const itens = comId(v).flatMap((i) => {
    const texto = comoTexto(i.texto) ?? ''
    const foto = comoTexto(i.foto)
    if (!texto && !foto) return []
    const tipo = i.tipo === 'citacao' ? 'citacao' : 'anotacao'
    return [semVazios({ id: i.id, tipo, texto, pagina: comoNumero(i.pagina), foto, criadaEm: comoTexto(i.criadaEm) }) as Anotacao]
  })
  return itens.length ? itens : undefined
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
  ajustar(['leituras'], comoLeituras)
  ajustar(['anotacoes'], comoAnotacoes)
  ajustar(['fontes'], (v) =>
    objeto(v) ? Object.fromEntries(Object.entries(v).filter(([, endereco]) => typeof endereco === 'string')) : undefined,
  )
  if (livro.status !== 'lido' && livro.status !== 'lendo') livro.status = 'nao-lido'
  return livro as unknown as Livro
}
