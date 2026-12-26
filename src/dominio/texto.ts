/** Letras que a decomposição Unicode não separa do sinal gráfico. */
const LETRAS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', æ: 'ae', œ: 'oe', ß: 'ss', ı: 'i' }

/** Minúsculas, sem acentos e com pontuação trocada por um espaço. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[øłđæœßı]/g, (l) => LETRAS[l]!)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}
