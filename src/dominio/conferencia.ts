import { camposQueFaltam } from './filtros.ts'
import type { Livro } from './livro.ts'

export type CampoSugerido = 'ano' | 'paginas' | 'titulo' | 'editora' | 'tradutores' | 'idiomas' | 'isbn'
export interface Duvida {
  texto: string
  /** Valor que a dúvida propõe, pronto para gravar. */
  sugestao?: { campo: CampoSugerido; valor: string | number | string[] }
}
export interface Pendencia {
  livro: Livro
  duvidas: Duvida[]
  /** Campos vazios sem sugestão. */
  faltam: string[]
}

/** Textos que a importação e a pesquisa escrevem em `revisar`, com o valor proposto no fim. */
const FORMAS: [RegExp, (achado: string[]) => Duvida['sugestao']][] = [
  [/^(ano|paginas) (?:sugerido|diferente na fonte)[^:]*: (\d+)\b/, (a) => ({ campo: a[1] as 'ano' | 'paginas', valor: Number(a[2]) })],
  [/^título .*\bsugestão: (.+)$/, (a) => ({ campo: 'titulo', valor: a[1]! })],
  [/^editora ".*": confirmar se deve ser unificada com (.+)$/, (a) => ({ campo: 'editora', valor: a[1]! })],
  [/^tradutor a confirmar no exemplar: (.+)$/, (a) => ({ campo: 'tradutores', valor: [a[1]!] })],
  [/^idioma: a edição parece estar em português$/, () => ({ campo: 'idiomas', valor: ['pt'] })],
  [/^ISBN a conferir no exemplar: a editora informa (\d{13})$/, (a) => ({ campo: 'isbn', valor: a[1]! })],
]

/** As dúvidas guardam o endereço de onde vieram, que só atrapalha a leitura. */
export const semEndereco = (duvida: string) => duvida.replace(/\s*\(https?:\/\/[^\s)]*\)/g, '')

export function lerDuvida(texto: string): Duvida {
  const limpo = semEndereco(texto).trim()
  for (const [forma, montar] of FORMAS) {
    const achado = forma.exec(limpo)
    if (achado) return { texto, sugestao: montar([...achado])! }
  }
  return { texto }
}

/** Primeiro o que se resolve com um toque, depois o que exige o livro na mão e, por fim, as descrições cortadas. */
function peso({ duvidas, faltam }: Pendencia): number {
  if (duvidas.some((d) => d.sugestao)) return 0
  if (faltam.length) return 1
  return duvidas.every((d) => d.texto.startsWith('descrição')) ? 3 : 2
}

export function pendencias(livros: Iterable<Livro>): Pendencia[] {
  return [...livros]
    .map((livro) => {
      const duvidas = (livro.revisar ?? []).map(lerDuvida)
      const sugeridos = new Set<string>(duvidas.flatMap((d) => d.sugestao?.campo ?? []))
      return { livro, duvidas, faltam: camposQueFaltam(livro).filter((c) => !sugeridos.has(c)) }
    })
    .filter((p) => p.duvidas.length || p.faltam.length)
    .map((p) => ({ p, ordem: peso(p) }))
    .sort((a, b) => a.ordem - b.ordem || a.p.livro.titulo.localeCompare(b.p.livro.titulo, 'pt-BR'))
    .map(({ p }) => p)
}
