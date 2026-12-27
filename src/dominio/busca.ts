import { normalizarIsbn } from './isbn.ts'
import type { Livro } from './livro.ts'
import { normalizar } from './texto.ts'

/** Livro com o texto de busca já normalizado, para responder a cada letra digitada. */
export interface LivroIndexado {
  livro: Livro
  titulo: string
  autores: string
  outros: string
  descricao: string
}

/** Separa os valores, para que uma palavra não case com o fim de um campo e o começo de outro. */
const juntar = (valores: (string | undefined)[]) =>
  valores.map((v) => (v ? normalizar(v) : '')).filter(Boolean).join('|')

/** Uma mudança em um livro não refaz o índice dos outros, que continuam sendo os mesmos objetos. */
const indexados = new WeakMap<Livro, LivroIndexado>()

export function indexar(livros: Livro[]): LivroIndexado[] {
  return livros.map((livro) => {
    let pronto = indexados.get(livro)
    if (!pronto) indexados.set(livro, (pronto = indexarLivro(livro)))
    return pronto
  })
}

function indexarLivro(livro: Livro): LivroIndexado {
  return {
    livro,
    titulo: juntar([livro.titulo]),
    autores: juntar(livro.autores ?? []),
    outros: juntar([
      livro.subtitulo,
      livro.tituloOriginal,
      livro.editora,
      livro.serie,
      livro.isbn,
      ...(livro.tradutores ?? []),
      livro.genero,
      livro.estante,
      livro.local,
      ...(livro.assuntos ?? []),
      ...(livro.categorias ?? []),
      ...(livro.etiquetas ?? []),
    ]),
    descricao: juntar([livro.resumo, livro.descricao]),
  }
}

const comecaPalavra = (texto: string, palavra: string) =>
  texto.startsWith(palavra) || texto.includes(' ' + palavra) || texto.includes('|' + palavra)

/** Título vale mais que autor, e autor mais que os demais. Início de palavra desempata. */
function pontosDaPalavra(l: LivroIndexado, palavra: string, comDescricao: boolean): number {
  if (l.titulo.includes(palavra)) return comecaPalavra(l.titulo, palavra) ? 101 : 100
  if (l.autores.includes(palavra)) return comecaPalavra(l.autores, palavra) ? 11 : 10
  if (l.outros.includes(palavra)) return 2
  if (comDescricao && l.descricao.includes(palavra)) return 1
  return 0
}

/**
 * Devolve uma função que dá a relevância de um livro, ou 0 se ele não corresponde.
 * Todas as palavras precisam aparecer, em qualquer campo e ordem.
 */
export function criarBusca(consulta: string, comDescricao = false): (l: LivroIndexado) => number {
  const isbn = normalizarIsbn(consulta)
  if (isbn) return (l) => (l.livro.isbn === isbn ? 1 : 0)
  // ISBN incompleto digitado com hífens: junta os números.
  const numeros = /^[\d\s-]{6,}$/.test(consulta) ? consulta.replace(/\D/g, '') : ''
  const texto = normalizar(consulta)
  const palavras = numeros ? [numeros] : texto.split(' ').filter(Boolean)
  if (!palavras.length) return () => 1
  return (l) => {
    let total = 0
    for (const palavra of palavras) {
      const pontos = pontosDaPalavra(l, palavra, comDescricao)
      if (!pontos) return 0
      total += pontos
    }
    if (l.titulo === texto) total += 1000
    else if (l.titulo.startsWith(texto)) total += 50
    return total
  }
}
