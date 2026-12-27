import { normalizarIsbn } from './isbn.ts'
import type { Livro } from './livro.ts'
import { normalizar } from './texto.ts'

/** Campos do formulário como a pessoa os digita. */
export interface Formulario {
  isbn: string
  titulo: string
  editora: string
  paginas: string
  subtitulo: string
  autores: string[]
  tradutores: string[]
  organizadores: string[]
  ilustradores: string[]
  ano: string
  idiomas: string[]
  formato: string
  serie: string
  volume: string
  genero: string
  estante: string
  local: string
  assuntos: string[]
  categorias: string[]
  etiquetas: string[]
  exemplares: string
  tituloOriginal: string
  idiomaOriginal: string
  anoOriginal: string
  resumo: string
  descricao: string
}
export type Campo = keyof Formulario

export const LISTAS = [
  'autores', 'tradutores', 'organizadores', 'ilustradores', 'idiomas', 'assuntos', 'categorias', 'etiquetas',
] as const
export type CampoDeLista = (typeof LISTAS)[number]
const NUMEROS = ['paginas', 'ano', 'exemplares', 'anoOriginal'] as const
const TEXTOS = [
  'isbn', 'titulo', 'editora', 'subtitulo', 'formato', 'serie', 'volume', 'genero', 'estante', 'local', 'tituloOriginal', 'idiomaOriginal',
  'resumo', 'descricao',
] as const
export const CAMPOS: Campo[] = [...TEXTOS, ...NUMEROS, ...LISTAS]

export function paraFormulario(livro?: Livro): Formulario {
  const f: Record<string, string | string[]> = {}
  for (const c of TEXTOS) f[c] = livro?.[c] ?? ''
  for (const c of NUMEROS) f[c] = livro?.[c] === undefined ? '' : String(livro[c])
  for (const c of LISTAS) f[c] = livro?.[c] ?? []
  return f as unknown as Formulario
}

const arrumar = (texto: string) => texto.replace(/\s+/g, ' ').trim()

/** Valor a gravar, ou `null` se o campo ficou vazio. */
function valorDe(f: Formulario, campo: Campo): string | number | string[] | null {
  const digitado = f[campo]
  if (Array.isArray(digitado)) {
    const itens = [...new Set(digitado.map(arrumar).filter(Boolean))]
    return itens.length ? itens : null
  }
  if (campo === 'isbn') return digitado.trim() ? normalizarIsbn(digitado) : null
  const texto = campo === 'descricao' ? digitado.trim() : arrumar(digitado)
  if (!texto) return null
  return (NUMEROS as readonly string[]).includes(campo) ? Number(texto) : texto
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Só os campos em que a pessoa mexeu, para não regravar o que outra mudança já corrigiu. */
export function diferencas(antes: Formulario, depois: Formulario): Partial<Record<Campo, string | number | string[] | null>> {
  const mudancas: Partial<Record<Campo, string | number | string[] | null>> = {}
  for (const campo of CAMPOS) {
    if (igual(antes[campo], depois[campo])) continue
    const valor = valorDe(depois, campo)
    if (!igual(valor, valorDe(antes, campo))) mudancas[campo] = valor
  }
  return mudancas
}

const inteiro = (texto: string, min: number, max: number) => {
  const t = texto.trim()
  return /^-?\d+$/.test(t) && Number(t) >= min && Number(t) <= max
}

/** Confere só o que a pessoa mudou: um dado antigo com problema não impede de salvar o resto. */
export function errosDe(antes: Formulario, depois: Formulario, anoAtual = new Date().getFullYear()): Partial<Record<Campo, string>> {
  const erros: Partial<Record<Campo, string>> = {}
  const mudou = (campo: Campo) => !igual(antes[campo], depois[campo])
  if (!arrumar(depois.titulo)) erros.titulo = 'Digite o título.'
  if (mudou('isbn') && depois.isbn.trim() && !normalizarIsbn(depois.isbn))
    erros.isbn = 'Este ISBN não confere. Compare com o número do livro ou deixe em branco.'
  const numeros: [Campo, number, number, string][] = [
    ['paginas', 1, 20000, 'Digite só o número de páginas.'],
    ['ano', 1000, anoAtual + 1, `Digite um ano com quatro números, até ${anoAtual + 1}.`],
    ['anoOriginal', -3000, anoAtual + 1, 'Digite só o ano. Antes de Cristo, use o sinal de menos.'],
    ['exemplares', 1, 999, 'Digite quantos exemplares você tem.'],
  ]
  for (const [campo, min, max, mensagem] of numeros) {
    const texto = depois[campo] as string
    if (mudou(campo) && texto.trim() && !inteiro(texto, min, max)) erros[campo] = mensagem
  }
  if (mudou('assuntos') && depois.assuntos.length > 3) erros.assuntos = 'Escolha até três assuntos.'
  return erros
}

/** Livro novo. O que ficou em branco é omitido, e o Claude completa depois. */
export function livroNovo(f: Formulario, id: string, hoje: string): Livro {
  const campos = Object.fromEntries(Object.entries(diferencas(paraFormulario(), f)).filter(([, v]) => v !== null))
  return {
    id,
    titulo: '',
    status: 'nao-lido',
    exemplares: 1,
    ...campos,
    adicionadoEm: hoje,
    pesquisa: { estado: 'pendente' },
  }
}

/**
 * Troca o que a busca anterior preencheu pelo que a nova achou. O que a pessoa digitou ou corrigiu fica.
 * Nomes já usados no acervo mantêm a grafia dele.
 */
export function preencher(
  f: Formulario,
  novos: Partial<Formulario>,
  anteriores: Partial<Formulario> = {},
  conhecidos: { editoras?: string[]; pessoas?: string[] } = {},
): { form: Formulario; preenchidos: Partial<Formulario> } {
  const form: Record<string, string | string[]> = { ...f }
  for (const [campo, valor] of Object.entries(anteriores))
    if (igual(form[campo], valor)) form[campo] = Array.isArray(valor) ? [] : ''
  const comoNoAcervo = (nome: string, usados: string[] = []) => usados.find((u) => normalizar(u) === normalizar(nome)) ?? nome
  const preenchidos: Record<string, string | string[]> = {}
  for (const [campo, bruto] of Object.entries(novos)) {
    if (form[campo]?.length) continue
    const valor = Array.isArray(bruto)
      ? bruto.map((n) => comoNoAcervo(n, conhecidos.pessoas))
      : campo === 'editora'
        ? comoNoAcervo(bruto, conhecidos.editoras)
        : bruto
    form[campo] = preenchidos[campo] = valor
  }
  return { form: form as unknown as Formulario, preenchidos }
}

/** Com outro ISBN, os dados que a busca trouxe são de outro livro e saem do formulário na mesma hora. */
export function semDadosDeOutroLivro<A extends { isbn: string; campos: Partial<Formulario> }>(
  f: Formulario,
  achado: A | undefined,
): { form: Formulario; achado: A | undefined } {
  if (!achado || normalizarIsbn(f.isbn) === achado.isbn) return { form: f, achado }
  return { form: preencher(f, {}, achado.campos).form, achado: undefined }
}

/** Fontes dos campos que a pessoa salvou como o catálogo os trouxe. */
export function fontesUsadas(f: Formulario, achado: { isbn: string; campos: Partial<Formulario>; fontes: Partial<Record<Campo, string>> }) {
  if (normalizarIsbn(f.isbn) !== achado.isbn) return undefined
  const usadas = Object.entries(achado.fontes).filter(([c]) => achado.campos[c as Campo] && igual(f[c as Campo], achado.campos[c as Campo]))
  return usadas.length ? Object.fromEntries(usadas) : undefined
}

/** Data do aparelho, e não a de Greenwich, que à noite já é a de amanhã. */
export function dataDeHoje(agora = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, '0')
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`
}

/** Livro que parece ser o mesmo. Só avisa: pode ser outra edição ou outro exemplar. */
export function parecido(livros: Iterable<Livro>, f: Formulario, ignorarId?: string): { livro: Livro; motivo: 'isbn' | 'titulo' } | undefined {
  const isbn = normalizarIsbn(f.isbn)
  const titulo = normalizar(f.titulo)
  const autores = new Set(f.autores.map(normalizar).filter(Boolean))
  let porTitulo: Livro | undefined
  for (const livro of livros) {
    if (livro.id === ignorarId) continue
    if (isbn && livro.isbn === isbn) return { livro, motivo: 'isbn' }
    if (porTitulo || !titulo || normalizar(livro.titulo) !== titulo) continue
    // Sem autor em um dos lados, o título igual já merece o aviso.
    if (!autores.size || !livro.autores?.length || livro.autores.some((a) => autores.has(normalizar(a)))) porTitulo = livro
  }
  return porTitulo && { livro: porTitulo, motivo: 'titulo' }
}

/** Valores já usados em um campo, do mais comum para o menos. */
export function valoresUsados(livros: Iterable<Livro>, campos: (keyof Livro)[]): string[] {
  const vezes = new Map<string, number>()
  for (const livro of livros)
    for (const campo of campos) {
      const valor = livro[campo]
      for (const v of Array.isArray(valor) ? valor : [valor]) if (typeof v === 'string') vezes.set(v, (vezes.get(v) ?? 0) + 1)
    }
  return [...vezes].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'pt-BR')).map(([v]) => v)
}

/** Sugestões para o que foi digitado: todas as palavras, sem ligar para acentos. */
export function sugerir(valores: string[], digitado: string, quantas = 3): string[] {
  const palavras = normalizar(digitado).split(' ').filter(Boolean)
  if (!palavras.length) return []
  const achados = valores.filter((v) => {
    const texto = ` ${normalizar(v)}`
    return palavras.every((p) => texto.includes(` ${p}`))
  })
  return achados.length === 1 && achados[0] === digitado ? [] : achados.slice(0, quantas)
}
