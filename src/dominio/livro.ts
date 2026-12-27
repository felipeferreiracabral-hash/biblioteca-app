export type Status = 'nao-lido' | 'lendo' | 'lido'
export type Formato = 'brochura' | 'capa-dura' | 'cartonado' | 'ebook'

/** Situação da pesquisa de dados feita pelo Claude no repositório `biblioteca-dados`. */
export interface Pesquisa {
  estado: 'pendente' | 'concluida'
  data?: string
  /** Campos procurados e não encontrados em fonte confiável. */
  naoEncontrados?: string[]
}

/** Campos vazios são omitidos. */
export interface Livro {
  id: string
  titulo: string
  subtitulo?: string
  autores?: string[]
  tradutores?: string[]
  ilustradores?: string[]
  organizadores?: string[]
  isbn?: string
  editora?: string
  ano?: number
  paginas?: number
  idiomas?: string[]
  formato?: Formato
  serie?: string
  volume?: string
  categorias?: string[]
  etiquetas?: string[]
  status: Status
  nota?: number
  exemplares?: number
  /** Descrição longa, em geral da editora. */
  descricao?: string
  /** Um parágrafo curto, escrito na pesquisa. */
  resumo?: string
  adicionadoEm?: string
  /** Caminho da imagem em `biblioteca-dados`, por exemplo `capas/123.jpg`. */
  capa?: string
  tituloOriginal?: string
  idiomaOriginal?: string
  anoOriginal?: number
  /** Termos de `vocabulario.json`, usados nos filtros. */
  genero?: string
  /** Prateleira da tela inicial, da lista `estantes` do vocabulário. */
  estante?: string
  assuntos?: string[]
  /** Classe da CDD sugerida pelo assunto. */
  cdd?: string
  /** Endereço de onde veio cada campo preenchido por pesquisa. */
  fontes?: Record<string, string>
  pesquisa?: Pesquisa
  /** Dúvidas que uma pessoa precisa conferir. */
  revisar?: string[]
}

export interface Base {
  versao: 1
  livros: Livro[]
}

/** Ordena por id e indenta, para que cada commit mostre só o que mudou. Mantém o que mais houver na base. */
export function serializarBase<T extends { id: string }>(base: { versao: 1; livros: T[] }): string {
  const livros = [...base.livros].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return JSON.stringify({ ...base, livros }, null, 2) + '\n'
}

/** Livros importados que ainda não estão na base, comparando id e ISBN. */
export function somenteNovos(existentes: Livro[], importados: Livro[]): Livro[] {
  const ids = new Set(existentes.map((l) => l.id))
  const isbns = new Set(existentes.flatMap((l) => l.isbn ?? []))
  return importados.filter((l) => !ids.has(l.id) && !(l.isbn && isbns.has(l.isbn)))
}
