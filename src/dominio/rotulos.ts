import type { Formato, Livro, Status } from './livro.ts'

export const STATUS: Record<Status, string> = { 'nao-lido': 'Não lido', lendo: 'Lendo', lido: 'Lido' }

export const FORMATOS: Record<Formato, string> = {
  brochura: 'Brochura',
  'capa-dura': 'Capa dura',
  cartonado: 'Cartonado',
  ebook: 'E-book',
}

const nomesDeIdioma = new Intl.DisplayNames('pt-BR', { type: 'language', fallback: 'code' })

export const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

export function nomeDoIdioma(codigo: string): string {
  // Falta nos nomes que alguns navegadores trazem.
  if (codigo === 'grc') return 'Grego antigo'
  try {
    return maiuscula(nomesDeIdioma.of(codigo) ?? codigo)
  } catch {
    return codigo
  }
}

export const numero = (n: number) => n.toLocaleString('pt-BR')

export const contarLivros = (n: number) => (n === 1 ? '1 livro' : `${numero(n)} livros`)

/** Antes de Cristo, o ano é gravado com sinal de menos. */
export const nomeDoAno = (ano: number) => (ano < 0 ? `${-ano} a.C.` : String(ano))

export const nomeDaNota = (nota: string | number) => `${Number(nota).toLocaleString('pt-BR')} de 5`

/** Nomes dos campos como a pessoa os vê, usados para falar de fontes e dados que faltam. */
const CAMPOS: Partial<Record<keyof Livro, string>> = {
  titulo: 'Título',
  subtitulo: 'Subtítulo',
  autores: 'Autor',
  tradutores: 'Tradução',
  ilustradores: 'Ilustração',
  organizadores: 'Organização',
  isbn: 'ISBN',
  editora: 'Editora',
  ano: 'Ano',
  paginas: 'Páginas',
  idiomas: 'Idioma',
  formato: 'Formato',
  serie: 'Série',
  volume: 'Volume',
  categorias: 'Categorias',
  etiquetas: 'Etiquetas',
  resumo: 'Resumo',
  descricao: 'Descrição',
  capa: 'Capa',
  tituloOriginal: 'Título original',
  idiomaOriginal: 'Idioma original',
  anoOriginal: 'Ano original',
  genero: 'Gênero',
  estante: 'Estante',
  local: 'Lugar na casa',
  assuntos: 'Assuntos',
  cdd: 'CDD',
  status: 'Leitura',
  nota: 'Nota',
  exemplares: 'Exemplares',
}

export const nomeDoCampo = (campo: string) => CAMPOS[campo as keyof Livro] ?? campo
