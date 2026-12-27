import { isbn13Valido } from './isbn.ts'

/** Larguras das quatro faixas de cada algarismo, na codificação L do EAN-13. A R tem as mesmas; a G, invertidas. */
const LARGURAS = [
  [3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2],
  [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2],
] as const
/** O primeiro algarismo não tem barras: vem de quais dos seis seguintes usam G. */
const PRIMEIRO = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
const FAIXAS = 59
const MODULOS = 95

/** Alterna claro e escuro ao longo da linha, com limiar local para aguentar sombra e luz desigual. */
function medirFaixas(linha: Float32Array): { larguras: number[]; primeiraEscura: boolean } {
  const n = linha.length
  const raio = Math.max(8, Math.round(n / 24))
  const somas = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) somas[i + 1] = somas[i]! + linha[i]!
  const diferenca = (i: number) => {
    const de = Math.max(0, i - raio)
    const ate = Math.min(n, i + raio + 1)
    return linha[i]! - (somas[ate]! - somas[de]!) / (ate - de)
  }
  const larguras: number[] = []
  let anterior = diferenca(0)
  const primeiraEscura = anterior < 0
  let inicio = 0
  for (let i = 1; i < n; i++) {
    const atual = diferenca(i)
    if (atual < 0 !== anterior < 0) {
      // A borda fica entre dois pontos: a fração importa quando cada barra tem poucos pontos.
      const borda = i - 1 + anterior / (anterior - atual)
      larguras.push(borda - inicio)
      inicio = borda
    }
    anterior = atual
  }
  larguras.push(n - inicio)
  return { larguras, primeiraEscura }
}

function lerAlgarismo(faixas: number[], modulo: number): { algarismo: number; g: boolean } | null {
  const total = faixas.reduce((a, b) => a + b, 0)
  if (Math.abs(total / modulo - 7) > 1.5) return null
  let melhor = Infinity
  let segundo = Infinity
  let achado = { algarismo: 0, g: false }
  for (let d = 0; d < 10; d++)
    for (const g of [false, true]) {
      let erro = 0
      for (let i = 0; i < 4; i++) erro += Math.abs((faixas[i]! * 7) / total - LARGURAS[d]![g ? 3 - i : i]!)
      if (erro < melhor) {
        segundo = melhor
        melhor = erro
        achado = { algarismo: d, g }
      } else if (erro < segundo) segundo = erro
    }
  return melhor < 1.6 && segundo - melhor > 0.15 ? achado : null
}

function lerEan(faixas: number[]): string | null {
  const modulo = faixas.reduce((a, b) => a + b, 0) / MODULOS
  const guarda = (de: number, ate: number) => faixas.slice(de, ate).every((f) => f > modulo * 0.3 && f < modulo * 2.2)
  if (!guarda(0, 3) || !guarda(27, 32) || !guarda(56, 59)) return null
  let algarismos = ''
  let paridade = ''
  for (let i = 0; i < 12; i++) {
    const inicio = i < 6 ? 3 + i * 4 : 32 + (i - 6) * 4
    const lido = lerAlgarismo(faixas.slice(inicio, inicio + 4), modulo)
    if (!lido || (i >= 6 && lido.g)) return null
    algarismos += lido.algarismo
    if (i < 6) paridade += lido.g ? 'G' : 'L'
  }
  const primeiro = PRIMEIRO.indexOf(paridade)
  return primeiro < 0 ? null : primeiro + algarismos
}

export function eanValido(codigo: string): boolean {
  if (!/^\d{13}$/.test(codigo)) return false
  return [...codigo].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0
}

/** Lê um EAN-13 em uma linha de luminosidades, em qualquer um dos dois sentidos. */
export function lerLinha(linha: Float32Array): string | null {
  const { larguras, primeiraEscura } = medirFaixas(linha)
  for (let i = primeiraEscura ? 0 : 1; i + FAIXAS <= larguras.length; i += 2) {
    const faixas = larguras.slice(i, i + FAIXAS)
    const codigo = lerEan(faixas) ?? lerEan(faixas.reverse())
    if (codigo && eanValido(codigo)) return codigo
  }
  return null
}

/** Lê o código em uma imagem RGBA. Duas linhas precisam concordar: uma só pode acertar o verificador por acaso. */
export function lerImagem(pontos: Uint8ClampedArray, largura: number, altura: number): string | null {
  const vistos = new Set<string>()
  const luz = (x: number, y: number) => {
    const i = (y * largura + x) * 4
    return pontos[i]! * 0.3 + pontos[i + 1]! * 0.59 + pontos[i + 2]! * 0.11
  }
  const LINHAS = 24
  // De pé também, para quem segura o livro ou o celular de lado.
  for (const deitado of [true, false]) {
    const comprimento = deitado ? largura : altura
    const outro = deitado ? altura : largura
    for (let n = 1; n < LINHAS; n++) {
      const posicao = Math.floor((outro * n) / LINHAS)
      const linha = new Float32Array(comprimento)
      for (let i = 0; i < comprimento; i++) linha[i] = deitado ? luz(i, posicao) : luz(posicao, i)
      const codigo = lerLinha(linha)
      if (!codigo) continue
      if (vistos.has(codigo)) return codigo
      vistos.add(codigo)
    }
  }
  return null
}

/** O código de barras de livro é o próprio ISBN-13. */
export const codigoDeLivro = (codigo: string) => isbn13Valido(codigo)
