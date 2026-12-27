import type { Livro } from './livro.ts'

export interface Contagem {
  nome: string
  total: number
  lidos: number
}
export interface Seculo {
  seculo: number
  nome: string
  livros: Livro[]
  /** Primeiro e último ano, para abrir estes livros no acervo. */
  de: number
  ate: number
}
export interface Retrato {
  total: number
  lidos: number
  paginasLidas: number
  /** Livros lidos que não têm o número de páginas. */
  lidosSemPaginas: number
  autores: Contagem[]
  estantes: Contagem[]
  idiomas: Contagem[]
  seculos: Seculo[]
  /** Livros sem o ano em que a obra foi escrita. */
  semAno: number
  maisAntigo?: Livro
  maisLongo?: Livro
}

function contar(livros: Livro[], valores: (l: Livro) => string[]): Contagem[] {
  const mapa = new Map<string, Contagem>()
  for (const l of livros)
    for (const nome of new Set(valores(l))) {
      const c = mapa.get(nome) ?? { nome, total: 0, lidos: 0 }
      c.total++
      if (l.status === 'lido') c.lidos++
      mapa.set(nome, c)
    }
  return [...mapa.values()].sort((a, b) => b.total - a.total || b.lidos - a.lidos || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Não houve ano zero: o século I vai do ano 1 ao 100, e o século I a.C., de -100 a -1. */
export const seculoDe = (ano: number) => (ano > 0 ? Math.ceil(ano / 100) : Math.min(-1, Math.floor(ano / 100)))

export function romano(n: number): string {
  let resto = n
  let texto = ''
  for (const [valor, letra] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const)
    for (; resto >= valor; resto -= valor) texto += letra
  return texto
}

export const nomeDoSeculo = (s: number) => `Século ${romano(Math.abs(s))}${s < 0 ? ' a.C.' : ''}`

export function retratar(livros: Livro[]): Retrato {
  const lidos = livros.filter((l) => l.status === 'lido')
  const datados = livros.filter((l) => l.anoOriginal).sort((a, b) => a.anoOriginal! - b.anoOriginal!)
  const seculos = new Map<number, Livro[]>()
  for (const l of datados) {
    const s = seculoDe(l.anoOriginal!)
    const grupo = seculos.get(s)
    if (grupo) grupo.push(l)
    else seculos.set(s, [l])
  }
  const maisLongo = livros.reduce<Livro | undefined>((m, l) => ((l.paginas ?? 0) > (m?.paginas ?? 0) ? l : m), undefined)
  return {
    total: livros.length,
    lidos: lidos.length,
    paginasLidas: lidos.reduce((soma, l) => soma + (l.paginas ?? 0), 0),
    lidosSemPaginas: lidos.filter((l) => !l.paginas).length,
    autores: contar(livros, (l) => l.autores ?? []),
    estantes: contar(livros, (l) => (l.estante ? [l.estante] : [])),
    idiomas: contar(livros, (l) => (l.idiomaOriginal ? [l.idiomaOriginal] : [])),
    seculos: [...seculos].map(([s, grupo]) => ({
      seculo: s,
      nome: nomeDoSeculo(s),
      livros: grupo,
      ...(s > 0 ? { de: s * 100 - 99, ate: s * 100 } : { de: s * 100, ate: s * 100 + 99 }),
    })),
    semAno: livros.length - datados.length,
    ...(datados[0] ? { maisAntigo: datados[0] } : {}),
    ...(maisLongo ? { maisLongo } : {}),
  }
}

/** Obras de uma pessoa, da mais antiga para a mais nova. Sem o ano da obra, ficam no fim. */
export function obrasDe(livros: Iterable<Livro>, nome: string): Livro[] {
  return [...livros]
    .filter((l) => l.autores?.includes(nome))
    .sort((a, b) => (a.anoOriginal ?? 9999) - (b.anoOriginal ?? 9999) || a.titulo.localeCompare(b.titulo, 'pt-BR'))
}
