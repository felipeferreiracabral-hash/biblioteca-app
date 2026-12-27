import type { Livro } from './livro.ts'
import { normalizar } from './texto.ts'

/** Cores de uma capa ou lombada, em `#rrggbb`. */
export interface Paleta {
  fundo: string
  tinta: string
  detalhe: string
}

export const PALETAS: Paleta[] = [
  { fundo: '#24357f', tinta: '#dfe6ff', detalhe: '#8fa6f5' },
  { fundo: '#e6d6ba', tinta: '#24357f', detalhe: '#c8694e' },
  { fundo: '#0f5560', tinta: '#f0e2c8', detalhe: '#69b3ad' },
  { fundo: '#dfe6ff', tinta: '#2a45bd', detalhe: '#0b1026' },
  { fundo: '#eeb0a4', tinta: '#3a1846', detalhe: '#f8e4d8' },
  { fundo: '#5a2a68', tinta: '#f3c4ba', detalhe: '#a873b5' },
]

export const DESENHOS = ['mare', 'arcos', 'lua', 'colunas', 'diagonal', 'horizonte'] as const
export type Desenho = (typeof DESENHOS)[number]

/** Número que se repete para o mesmo texto. */
export function sorteio(texto: string): number {
  let soma = 7
  for (const letra of texto) soma = (soma * 31 + letra.codePointAt(0)!) >>> 0
  return soma
}

/** A mesma pessoa autora recebe sempre as mesmas cores, como em uma coleção. */
export const paletaDoLivro = (livro: Livro): Paleta =>
  PALETAS[sorteio(normalizar(livro.autores?.[0] ?? livro.titulo)) % PALETAS.length]!

export const desenhoDoLivro = (livro: Livro): Desenho => DESENHOS[sorteio(normalizar(livro.titulo)) % DESENHOS.length]!

function luminancia(cor: string): number {
  const canais = [1, 3, 5].map((i) => {
    const v = parseInt(cor.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * canais[0]! + 0.7152 * canais[1]! + 0.0722 * canais[2]!
}

export function contraste(a: string, b: string): number {
  const [menor, maior] = [luminancia(a), luminancia(b)].sort((x, y) => x - y) as [number, number]
  return (maior + 0.05) / (menor + 0.05)
}

/** Branco ou preto, o que se lê melhor. Um dos dois sempre passa de 4,5. */
export const tintaSobre = (fundo: string): string => (contraste(fundo, '#ffffff') >= 4.5 ? '#ffffff' : '#000000')

/** Faixa atrás do livro aberto, escolhida para a capa não sumir nela. */
export const faixaPara = (capa: string): string =>
  contraste(capa, '#e6d6ba') >= contraste(capa, '#24357f') ? '#e6d6ba' : '#24357f'

/** Cor que mais aparece em uma imagem RGBA: junta tons próximos e tira a média do maior grupo. */
export function corPredominante(pontos: ArrayLike<number>): string {
  const grupos = new Map<number, [n: number, r: number, g: number, b: number]>()
  let maior: [number, number, number, number] = [0, 0, 0, 0]
  for (let i = 0; i + 3 < pontos.length; i += 4) {
    const [r, g, b] = [pontos[i]!, pontos[i + 1]!, pontos[i + 2]!]
    const chave = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const grupo = grupos.get(chave) ?? [0, 0, 0, 0]
    grupo[0]++
    grupo[1] += r
    grupo[2] += g
    grupo[3] += b
    grupos.set(chave, grupo)
    if (grupo[0] > maior[0]) maior = grupo
  }
  const [n, ...somas] = maior
  return '#' + somas.map((s) => Math.round(s / (n || 1)).toString(16).padStart(2, '0')).join('')
}
