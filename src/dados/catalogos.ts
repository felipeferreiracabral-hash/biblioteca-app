import type { Campo, Formulario } from '../dominio/formulario.ts'
import { normalizarIsbn } from '../dominio/isbn.ts'
import { normalizar } from '../dominio/texto.ts'

/**
 * Catálogos públicos consultados ao cadastrar. Só o ISBN sai do aparelho: nunca a chave nem o acervo.
 * Os endereços também estão liberados em `connect-src`, no `vite.config.ts`.
 */
const LIMITE = 12_000

export type CamposAchados = Partial<Pick<Formulario, 'titulo' | 'subtitulo' | 'autores' | 'editora' | 'paginas' | 'ano' | 'descricao'>>
export interface Achado {
  isbn: string
  campos: CamposAchados
  /** Endereço de onde veio cada campo. */
  fontes: Partial<Record<Campo, string>>
  /** Os catálogos brasileiros misturam quem traduziu e organizou na lista de autores. */
  autoresIncertos?: boolean
}
export type Resultado = { situacao: 'achou'; achado: Achado } | { situacao: 'nada' } | { situacao: 'falhou' }

const texto = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const lista = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : [])

/** "Assis, Machado de" vira "Machado de Assis". */
function nomeDireto(nome: string): string {
  const partes = nome.split(',').map((p) => p.trim())
  return partes.length === 2 && partes[0] && partes[1] ? `${partes[1]} ${partes[0]}` : nome
}

/** "KATSUHIRO OTOMO" vira "Katsuhiro Otomo". Só mexe em nome todo em maiúsculas. */
function semCaixaAlta(nome: string): string {
  if (nome !== nome.toLocaleUpperCase('pt-BR') || !/\p{L}{3}/u.test(nome)) return nome
  return nome
    .split(' ')
    .map((p, i) => {
      if (p.includes('.')) return p
      const baixa = p.toLocaleLowerCase('pt-BR')
      if (i && /^(d[aeo]s?|e|von|van|del|la)$/.test(baixa)) return baixa
      return baixa.replace(/(^|[-'’])\p{L}/gu, (l) => l.toLocaleUpperCase('pt-BR'))
    })
    .join(' ')
}

function montar(isbn: string, fonte: string, bruto: Record<keyof CamposAchados, unknown>): Achado | null {
  const titulo = texto(bruto.titulo)
  if (!titulo) return null
  const campos: CamposAchados = { titulo }
  const subtitulo = texto(bruto.subtitulo)
  if (subtitulo && subtitulo !== titulo) campos.subtitulo = subtitulo
  const autores = [...new Set(lista(bruto.autores).map(texto).filter(Boolean).map(nomeDireto).map(semCaixaAlta))]
  if (autores.length) campos.autores = autores
  const editora = texto(bruto.editora)
  if (editora) campos.editora = editora
  const paginas = Number(bruto.paginas)
  if (Number.isInteger(paginas) && paginas > 0 && paginas <= 20000) campos.paginas = String(paginas)
  const ano = /\b(1[5-9]\d\d|20\d\d)\b/.exec(String(bruto.ano ?? ''))?.[1]
  if (ano && Number(ano) <= new Date().getFullYear() + 1) campos.ano = ano
  const descricao = typeof bruto.descricao === 'string' ? bruto.descricao.trim() : ''
  if (descricao) campos.descricao = descricao
  return { isbn, campos, fontes: Object.fromEntries(Object.keys(campos).map((c) => [c, fonte])) }
}

type Json = Record<string, unknown>

export function lerBrasilApi(isbn: string, r: Json): Achado | null {
  // Alguns provedores buscam por texto e podem trazer outra edição.
  if (normalizarIsbn(String(r.isbn ?? '')) !== isbn) return null
  const achado = montar(isbn, `https://brasilapi.com.br/api/isbn/v1/${isbn}`, {
    titulo: r.title,
    subtitulo: r.subtitle,
    autores: r.authors,
    editora: r.publisher,
    paginas: r.page_count,
    ano: r.year,
    descricao: r.synopsis,
  })
  if ((achado?.campos.autores?.length ?? 0) > 1) achado!.autoresIncertos = true
  return achado
}

export function lerOpenLibrary(isbn: string, r: Json): Achado | null {
  const livro = r[`ISBN:${isbn}`] as Json | undefined
  if (!livro) return null
  const nomes = (v: unknown) => lista(v).map((x) => (x as Json | null)?.name)
  const url = texto(livro.url).replace(/^http:/, 'https:')
  return montar(isbn, url.startsWith('https://openlibrary.org/') ? url : `https://openlibrary.org/isbn/${isbn}`, {
    titulo: livro.title,
    subtitulo: livro.subtitle,
    autores: nomes(livro.authors),
    editora: nomes(livro.publishers)[0],
    paginas: livro.number_of_pages,
    ano: livro.publish_date,
    descricao: undefined,
  })
}

/** Cada campo vem do primeiro catálogo que o tiver. */
export function juntar(achados: Achado[]): Achado {
  const [primeiro, ...outros] = achados as [Achado, ...Achado[]]
  const junto: Achado = { isbn: primeiro.isbn, campos: { ...primeiro.campos }, fontes: { ...primeiro.fontes } }
  for (const a of outros) {
    junto.campos = { ...a.campos, ...junto.campos }
    junto.fontes = { ...a.fontes, ...junto.fontes }
  }
  // Se outro catálogo lista só parte dos nomes, essa parte é quem escreveu.
  if (primeiro.autoresIncertos) {
    const nomes = primeiro.campos.autores!
    const confirmado = outros.find((a) => {
      const deles = a.autoresIncertos ? [] : (a.campos.autores ?? []).map(normalizar)
      return deles.length > 0 && deles.every((n) => nomes.some((m) => normalizar(m) === n))
    })
    if (confirmado) {
      junto.campos.autores = confirmado.campos.autores!
      junto.fontes.autores = confirmado.fontes.autores!
    } else junto.autoresIncertos = true
  } else if (junto.fontes.autores !== primeiro.fontes.autores && outros.find((a) => a.campos.autores)?.autoresIncertos) junto.autoresIncertos = true
  // Subtítulo de outro catálogo pode repetir o que o primeiro já pôs no título.
  if (junto.fontes.subtitulo !== junto.fontes.titulo) {
    delete junto.campos.subtitulo
    delete junto.fontes.subtitulo
  }
  return junto
}

async function pedir(url: string, sinal: AbortSignal): Promise<Json | null> {
  const resposta = await fetch(url, { signal: sinal, credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (resposta.status === 404) return null
  if (!resposta.ok) throw new Error(String(resposta.status))
  return (await resposta.json()) as Json
}

/** Procura o livro pelo ISBN. Não lança erro: sem resposta, a pessoa continua o cadastro à mão. */
export async function buscarPorIsbn(isbn: string, sinal: AbortSignal): Promise<Resultado> {
  const controle = new AbortController()
  const parar = () => controle.abort()
  sinal.addEventListener('abort', parar)
  const relogio = setTimeout(parar, LIMITE)
  const brasil = `https://brasilapi.com.br/api/isbn/v1/${isbn}?providers=`
  const pedidos: [string, (isbn: string, r: Json) => Achado | null][] = [
    // Primeiro a Câmara Brasileira do Livro, que registra as edições daqui.
    [`${brasil}cbl`, lerBrasilApi],
    [`${brasil}mercado-editorial,google-books`, lerBrasilApi],
    [`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&jscmd=data&format=json`, lerOpenLibrary],
  ]
  const respostas = await Promise.allSettled(
    pedidos.map(async ([url, interpretar]) => {
      const r = await pedir(url, controle.signal)
      return r && interpretar(isbn, r)
    }),
  )
  clearTimeout(relogio)
  sinal.removeEventListener('abort', parar)
  const achados = respostas.flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []))
  if (achados.length) return { situacao: 'achou', achado: juntar(achados) }
  // Com algum catálogo fora do ar, não dá para dizer que o livro não existe neles.
  return { situacao: respostas.every((r) => r.status === 'fulfilled') ? 'nada' : 'falhou' }
}
