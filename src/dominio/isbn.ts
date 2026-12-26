/** Confere o dígito verificador de um ISBN-13 sem separadores. */
export function isbn13Valido(isbn: string): boolean {
  if (!/^97[89]\d{10}$/.test(isbn)) return false
  const soma = [...isbn].reduce((total, d, i) => total + Number(d) * (i % 2 ? 3 : 1), 0)
  return soma % 10 === 0
}

function isbn10Valido(isbn: string): boolean {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false
  const soma = [...isbn].reduce((total, d, i) => total + (d === 'X' ? 10 : Number(d)) * (10 - i), 0)
  return soma % 11 === 0
}

/** Aceita ISBN-10 ou ISBN-13, com ou sem separadores. Devolve ISBN-13 ou `null` se for inválido. */
export function normalizarIsbn(texto: string): string | null {
  const limpo = texto.replace(/[\s-]/g, '').toUpperCase()
  if (isbn13Valido(limpo)) return limpo
  if (!isbn10Valido(limpo)) return null
  const prefixo = '978' + limpo.slice(0, 9)
  const soma = [...prefixo].reduce((total, d, i) => total + Number(d) * (i % 2 ? 3 : 1), 0)
  return prefixo + ((10 - (soma % 10)) % 10)
}
