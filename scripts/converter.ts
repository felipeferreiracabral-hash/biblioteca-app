import { normalizarIsbn } from '../src/dominio/isbn.ts'
import type { Formato, Livro } from '../src/dominio/livro.ts'

/**
 * Decisões de limpeza que dependem do acervo. Ficam em `equivalencias.json`, no repositório
 * privado. Chaves dos mapas são os valores exatos do CSV.
 */
export interface Equivalencias {
  /** Grafia do CSV para a grafia adotada. Uma lista separa várias pessoas; lista vazia descarta. */
  pessoas: Record<string, string[]>
  editoras: Record<string, string>
  /** Valores mantidos como estão, com o motivo da dúvida. */
  pessoasDuvidosas: Record<string, string>
  editorasDuvidosas: Record<string, string>
  livrosDuvidosos: Record<string, string>
  categoriasDescartadas: string[]
}

export interface Resultado {
  livros: Livro[]
  /** Trocas aplicadas: "campo: de → para" e quantas vezes. */
  trocas: Map<string, number>
}

const IDIOMAS: Record<string, string[]> = {
  pt: ['pt'],
  'pt-br': ['pt'],
  br: ['pt'],
  'pt br': ['pt'],
  português: ['pt'],
  en: ['en'],
  fr: ['fr'],
  la: ['la'],
  'pt - grg': ['pt', 'grc'],
}

const FORMATOS: Record<string, Formato> = {
  paperback: 'brochura',
  hardcover: 'capa-dura',
  board: 'cartonado',
  ebook: 'ebook',
}

/** Tamanho em que o Bookshelf corta as descrições ao exportar. */
const LIMITE_DESCRICAO = 1500

const windows1252 = new TextDecoder('windows-1252')

/** Aspas e travessões que o Bookshelf exportou como caracteres de controle. */
const corrigirAcentuacao = (texto: string) =>
  texto.replace(/[\u0080-\u009f]/g, (c) => windows1252.decode(Uint8Array.of(c.charCodeAt(0))))

const limpar = (texto: string) => texto.replace(/\s+/g, ' ').trim()

/** "(Em Portugues do Brasil)", às vezes cortado, é ruído de loja e não faz parte do título. */
const SUFIXO_DE_LOJA = /\s*\(em portugu[eê]se? do bras[^)]*\)?$/i
const TITULO_DE_ANUNCIO = /^_? ?livro .*\bEd\. ?\d{4}$/i

/** O Bookshelf separa itens por vírgula sem espaço. Vírgula com espaço faz parte do item. */
const separar = (texto: string) => texto.split(/,(?! )/).map(limpar).filter(Boolean)

const semRepetir = (itens: string[]) => [...new Set(itens)]

const lista = (itens: string[]) => (itens.length ? itens : undefined)

function numeroPositivo(texto: string, campo: string, revisar: string[]): number | undefined {
  if (!texto.trim()) return undefined
  const n = Number(texto)
  if (Number.isFinite(n) && n > 0) return n
  revisar.push(`${campo} inválido no CSV: "${texto}"`)
  return undefined
}

function omitirVazios(livro: Livro): Livro {
  return Object.fromEntries(Object.entries(livro).filter(([, v]) => v !== undefined && v !== '')) as unknown as Livro
}

export function converter(registros: Record<string, string>[], eq: Equivalencias): Resultado {
  const trocas = new Map<string, number>()
  const anotar = (campo: string, de: string, para: string) => {
    if (de === para) return
    const chave = `${campo}: ${de} → ${para || '(vazio)'}`
    trocas.set(chave, (trocas.get(chave) ?? 0) + 1)
  }
  const descartadas = new Set(eq.categoriasDescartadas)
  const ids = new Set<string>()

  const livros = registros.map((registro): Livro => {
    const campo = (nome: string) => {
      const valor = registro[nome]
      if (valor === undefined) throw new Error(`Coluna ausente no CSV: ${nome}`)
      return corrigirAcentuacao(valor)
    }
    const revisar: string[] = []

    const id = campo('Book Id').trim()
    const tituloNoCsv = limpar(campo('Title'))
    const titulo = tituloNoCsv.replace(SUFIXO_DE_LOJA, '')
    anotar('título', tituloNoCsv, titulo)
    const subtituloNoCsv = limpar(campo('Subtitle'))
    const subtituloLimpo = subtituloNoCsv.replace(SUFIXO_DE_LOJA, '')
    const subtitulo = subtituloLimpo.toLowerCase() === titulo.toLowerCase() ? '' : subtituloLimpo
    anotar('subtítulo', subtituloNoCsv, subtitulo)
    if (TITULO_DE_ANUNCIO.test(titulo)) revisar.push('título parece vir de anúncio de loja')
    if (!id || !titulo) throw new Error(`Livro sem id ou título: id "${id}", título "${titulo}".`)
    if (ids.has(id)) throw new Error(`Id repetido no CSV: ${id}`)
    ids.add(id)

    const pessoas = (coluna: string, rotulo: string) =>
      semRepetir(
        separar(campo(coluna)).flatMap((nome) => {
          if (Object.hasOwn(eq.pessoasDuvidosas, nome)) revisar.push(`${rotulo} "${nome}": ${eq.pessoasDuvidosas[nome]}`)
          const adotado = Object.hasOwn(eq.pessoas, nome) ? eq.pessoas[nome]! : [nome]
          anotar(rotulo, nome, adotado.join(' + '))
          return adotado
        }),
      )

    const autores = pessoas('Authors', 'autor')
    if (!autores.length) revisar.push('autor não informado')

    const isbnOriginal = campo('ISBN').trim()
    const isbn = isbnOriginal ? normalizarIsbn(isbnOriginal) : null
    if (isbnOriginal && !isbn) revisar.push(`ISBN inválido no CSV: "${isbnOriginal}"`)

    const editoraOriginal = limpar(campo('Publisher'))
    const editora = Object.hasOwn(eq.editoras, editoraOriginal) ? eq.editoras[editoraOriginal]! : editoraOriginal
    anotar('editora', editoraOriginal, editora)
    if (Object.hasOwn(eq.editorasDuvidosas, editoraOriginal)) {
      revisar.push(`editora "${editoraOriginal}": ${eq.editorasDuvidosas[editoraOriginal]}`)
    }

    const publicacao = campo('Published At').trim()
    const anoTexto = /^(\d{4})(-\d{2}-\d{2})?$/.exec(publicacao)?.[1]
    if (publicacao && !anoTexto) revisar.push(`data de publicação inválida no CSV: "${publicacao}"`)

    const idiomaOriginal = limpar(campo('Language')).toLowerCase()
    const idiomas = Object.hasOwn(IDIOMAS, idiomaOriginal) ? IDIOMAS[idiomaOriginal] : undefined
    if (idiomaOriginal && !idiomas) revisar.push(`idioma desconhecido no CSV: "${idiomaOriginal}"`)
    if (idiomas && idiomas.length > 1) revisar.push(`idioma "${idiomaOriginal}" no CSV: confirmar se a edição é bilíngue`)

    const formatoOriginal = campo('Format').trim()
    const formato = Object.hasOwn(FORMATOS, formatoOriginal) ? FORMATOS[formatoOriginal] : undefined
    if (formatoOriginal && !formato) revisar.push(`formato desconhecido no CSV: "${formatoOriginal}"`)

    const categorias = separar(campo('Categories')).filter((categoria) => {
      const fora = descartadas.has(categoria) || categoria.startsWith('nyt:')
      if (fora) anotar('categoria', categoria, '')
      return !fora
    })

    const descricao = campo('Description').trim()
    if ([...descricao].length >= LIMITE_DESCRICAO) revisar.push('descrição provavelmente cortada na exportação')
    else if (descricao && descricao.length < 3) revisar.push('descrição sem conteúdo útil')

    if (Object.hasOwn(eq.livrosDuvidosos, id)) revisar.push(eq.livrosDuvidosos[id]!)

    return omitirVazios({
      id,
      titulo,
      subtitulo,
      autores: lista(autores),
      tradutores: lista(pessoas('Translators', 'tradutor')),
      ilustradores: lista(pessoas('Illustrators', 'ilustrador')),
      organizadores: lista(pessoas('Editors', 'organizador')),
      isbn: isbn ?? undefined,
      editora,
      ano: anoTexto ? Number(anoTexto) : undefined,
      paginas: numeroPositivo(campo('Page Count'), 'número de páginas', revisar),
      idiomas,
      formato,
      serie: limpar(campo('Series')),
      volume: campo('Volume').trim(),
      categorias: lista(semRepetir(categorias)),
      etiquetas: lista(separar(campo('Tags'))),
      status: campo('Read').trim() === '1' ? 'lido' : 'nao-lido',
      nota: numeroPositivo(campo('My Rating'), 'nota', revisar),
      exemplares: numeroPositivo(campo('Number of copies'), 'número de exemplares', revisar),
      descricao,
      adicionadoEm: campo('Date added').trim(),
      revisar: lista(revisar),
    })
  })

  return { livros, trocas }
}
