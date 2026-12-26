import type { Livro } from './livro.ts'
import { normalizar } from './texto.ts'

export const CORES = 8

const LIGACOES = new Set(
  'a o as os um uma uns umas de da do das dos e em no na nos nas para por com the an of and in to le la les et du des'.split(' '),
)

/** Até duas iniciais das palavras que carregam sentido: "O Farol Imaginário" vira "FI". */
export function iniciais(titulo: string): string {
  const palavras = titulo.match(/[\p{L}\p{N}]+/gu) ?? []
  const fortes = palavras.filter((p) => !LIGACOES.has(normalizar(p)))
  return (fortes.length ? fortes : palavras)
    .slice(0, 2)
    .map((p) => [...p][0]!.toUpperCase())
    .join('')
}

/** A mesma pessoa autora recebe sempre a mesma cor, como em uma coleção encadernada. */
export function corDaCapa(livro: Livro): number {
  let soma = 7
  for (const letra of normalizar(livro.autores?.[0] ?? livro.titulo)) soma = (soma * 31 + letra.codePointAt(0)!) >>> 0
  return soma % CORES
}
