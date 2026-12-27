import type { Livro } from './livro.ts'

export const TAMANHOS = {
  qualquer: { nome: 'Qualquer', de: 0, ate: Infinity },
  curto: { nome: 'Curto', de: 1, ate: 199 },
  medio: { nome: 'Médio', de: 200, ate: 399 },
  longo: { nome: 'Longo', de: 400, ate: Infinity },
} as const
export type Tamanho = keyof typeof TAMANHOS

/** Não lidos que atendem à escolha. Sem o número de páginas, o livro só entra em "Qualquer". */
export function candidatos(livros: Iterable<Livro>, estante: string, tamanho: Tamanho): Livro[] {
  const { de, ate } = TAMANHOS[tamanho]
  return [...livros].filter(
    (l) => l.status === 'nao-lido' && (!estante || l.estante === estante) && (l.paginas ?? 0) >= de && (l.paginas ?? 0) <= ate,
  )
}

/** Sorteia sem repetir os que já saíram, até todos terem saído. `acaso` vai de 0 a 1, sem incluir 1. */
export function sortear(livros: Livro[], jaSairam: string[], acaso: number): Livro | undefined {
  const novos = livros.filter((l) => !jaSairam.includes(l.id))
  const urna = novos.length ? novos : livros.filter((l) => l.id !== jaSairam.at(-1))
  return urna[Math.floor(acaso * urna.length)] ?? livros[0]
}
