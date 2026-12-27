import { afterEach, describe, expect, it, vi } from 'vitest'
import { buscarPorIsbn, juntar, lerBrasilApi, lerOpenLibrary } from '../src/dados/catalogos.ts'
import { codigoDeLivro, lerImagem, lerLinha } from '../src/dominio/codigoDeBarras.ts'
import { fontesUsadas, paraFormulario, preencher, semDadosDeOutroLivro } from '../src/dominio/formulario.ts'

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const PARIDADE = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
const negar = (s: string) => [...s].map((b) => (b === '1' ? '0' : '1')).join('')
const inverter = (s: string) => [...s].reverse().join('')
/** Desenha o código como na especificação: 1 é barra escura. */
function modulos(ean: string) {
  const d = [...ean].map(Number)
  const esquerda = d.slice(1, 7).map((n, i) => (PARIDADE[d[0]!]![i] === 'L' ? L[n]! : inverter(negar(L[n]!))))
  return `101${esquerda.join('')}01010${d.slice(7).map((n) => negar(L[n]!)).join('')}101`
}
function linha(ean: string, modulo: number, { ruido = 0, sombra = 0, borrao = 0 } = {}) {
  const bits = '0'.repeat(20) + modulos(ean) + '0'.repeat(20)
  const n = Math.round(bits.length * modulo)
  const luz = Float32Array.from({ length: n }, (_, i) => {
    // Cada ponto da câmera soma a luz de toda a sua área, inclusive nas bordas das barras.
    let claros = 0
    for (let k = 0; k < 10; k++) if (bits[Math.floor((i + (k + 0.5) / 10) / modulo)] === '0') claros++
    return 40 + claros * 17
  })
  return luz.map((_, i) => {
    let soma = 0
    for (let k = -borrao; k <= borrao; k++) soma += luz[Math.min(n - 1, Math.max(0, i + k))]!
    return soma / (2 * borrao + 1) - (sombra * i) / n + Math.sin(i * 12.9898) * ruido
  })
}
const CODIGOS = ['9780306406157', '9780000000002', '9791034567898', '7891000315507']

describe('leitura do código de barras', () => {
  it.each(CODIGOS)('lê %s nos dois sentidos e em tamanhos de câmera', (ean) => {
    for (const modulo of [2.5, 3.4, 6]) {
      expect(lerLinha(linha(ean, modulo))).toBe(ean)
      expect(lerLinha(linha(ean, modulo).reverse())).toBe(ean)
    }
  })
  it('aguenta sombra, ruído e desfoque leves', () => {
    expect(lerLinha(linha(CODIGOS[0]!, 4, { sombra: 90, ruido: 12, borrao: 1 }))).toBe(CODIGOS[0])
  })
  it('não inventa código em imagem sem código', () => {
    expect(lerLinha(Float32Array.from({ length: 1280 }, (_, i) => 128 + Math.sin(i * i) * 100))).toBeNull()
    expect(lerLinha(new Float32Array(1280).fill(200))).toBeNull()
  })
  it('lê a imagem deitada e de pé, e exige duas linhas iguais', () => {
    const l = linha(CODIGOS[0]!, 3)
    const imagem = (largura: number, altura: number, luz: (x: number, y: number) => number) => {
      const p = new Uint8ClampedArray(largura * altura * 4)
      for (let y = 0; y < altura; y++) for (let x = 0; x < largura; x++) p.fill(luz(x, y), (y * largura + x) * 4, (y * largura + x) * 4 + 3)
      return p
    }
    expect(lerImagem(imagem(l.length, 100, (x) => l[x]!), l.length, 100)).toBe(CODIGOS[0])
    expect(lerImagem(imagem(100, l.length, (_, y) => l[y]!), 100, l.length)).toBe(CODIGOS[0])
    expect(lerImagem(imagem(l.length, 96, (x, y) => (y === 48 ? l[x]! : 200)), l.length, 96)).toBeNull()
  })
  it('separa livro de outros produtos', () => {
    expect(codigoDeLivro('9780306406157')).toBe(true)
    expect(codigoDeLivro('7891000315507')).toBe(false)
  })
})

const ISBN = '9780306406157'
const BRASIL = {
  isbn: ISBN, title: ' O Farol  Fictício ', subtitle: null, authors: ['Exemplo, Ângela', 'Beto Farol'],
  publisher: 'EDITORA CORACAO', year: 2011, page_count: 210, synopsis: 'Um farol.',
}
const OPEN = {
  [`ISBN:${ISBN}`]: {
    url: 'https://openlibrary.org/books/OL1M/x', title: 'O farol', subtitle: 'contos', authors: [{ name: 'Outra' }],
    publishers: [{ name: 'Modelo' }], number_of_pages: 208, publish_date: 'May 12, 2010',
  },
}

describe('catálogos', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('interpreta a BrasilAPI e recusa outra edição', () => {
    expect(lerBrasilApi(ISBN, BRASIL)!.campos).toEqual({
      titulo: 'O Farol Fictício', autores: ['Ângela Exemplo', 'Beto Farol'], editora: 'EDITORA CORACAO', paginas: '210', ano: '2011', descricao: 'Um farol.',
    })
    expect(lerBrasilApi(ISBN, { ...BRASIL, isbn: '9780000000002' })).toBeNull()
    expect(lerBrasilApi(ISBN, { ...BRASIL, page_count: 0, year: null, authors: null })!.campos).not.toHaveProperty('paginas')
  })
  it('interpreta a Open Library', () => {
    expect(lerOpenLibrary(ISBN, OPEN)).toMatchObject({
      campos: { titulo: 'O farol', editora: 'Modelo', ano: '2010', paginas: '208' }, fontes: { ano: 'https://openlibrary.org/books/OL1M/x' },
    })
    expect(lerOpenLibrary(ISBN, {})).toBeNull()
  })
  it('junta pela ordem, com a fonte de cada campo', () => {
    const { paginas: _, ...semPaginas } = lerBrasilApi(ISBN, BRASIL)!.campos
    const j = juntar([{ ...lerBrasilApi(ISBN, BRASIL)!, campos: semPaginas, fontes: { titulo: 'a' } }, lerOpenLibrary(ISBN, OPEN)!])
    expect(j.campos).toMatchObject({ titulo: 'O Farol Fictício', paginas: '208' })
    expect(j.campos).not.toHaveProperty('subtitulo')
    expect(j.fontes).toMatchObject({ titulo: 'a', paginas: 'https://openlibrary.org/books/OL1M/x' })
  })

  it('separa autor de tradutor quando outro catálogo confirma, e registra a dúvida quando não', () => {
    const brasil = lerBrasilApi(ISBN, { ...BRASIL, authors: ['ÂNGELA DE EXEMPLO', 'TÚLIO TRADUTOR'] })!
    expect(brasil.campos.autores).toEqual(['Ângela de Exemplo', 'Túlio Tradutor'])
    expect(juntar([brasil])).toMatchObject({ autoresIncertos: true })
    const open = (nome: string) =>
      lerOpenLibrary(ISBN, { [`ISBN:${ISBN}`]: { ...OPEN[`ISBN:${ISBN}`], url: 'http://openlibrary.org/books/OL1M/x', authors: [{ name: nome }] } })!
    const certo = juntar([brasil, open('Angela de Exemplo')])
    expect(certo.campos.autores).toEqual(['Angela de Exemplo'])
    expect(certo.fontes.autores).toBe('https://openlibrary.org/books/OL1M/x')
    expect(certo.autoresIncertos).toBeUndefined()
    expect(juntar([brasil, open('Outra Pessoa')])).toMatchObject({ autoresIncertos: true, campos: { autores: brasil.campos.autores } })
  })

  const responder = (por: (url: string) => Response | Error) => {
    const pedidos: [string, RequestInit][] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      pedidos.push([url, init])
      const r = por(url)
      if (r instanceof Error) throw r
      return r
    })
    return pedidos
  }
  const sinal = () => new AbortController().signal

  it('uma fonte fora do ar não impede as outras, e só o ISBN é enviado', async () => {
    const pedidos = responder((u) => (u.includes('openlibrary') ? new Response(JSON.stringify(OPEN)) : new TypeError('Failed to fetch')))
    expect(await buscarPorIsbn(ISBN, sinal())).toMatchObject({ situacao: 'achou', achado: { campos: { titulo: 'O farol' } } })
    for (const [url, init] of pedidos) {
      expect(url).toContain(ISBN)
      expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
      expect(init.headers).toBeUndefined()
      expect(init.body).toBeUndefined()
    }
  })
  it('distingue livro desconhecido de falta de conexão', async () => {
    responder((u) => (u.includes('openlibrary') ? new Response('{}') : new Response('{}', { status: 404 })))
    expect(await buscarPorIsbn(ISBN, sinal())).toEqual({ situacao: 'nada' })
    responder((u) => (u.includes('openlibrary') ? new Response('{}') : new Response('{}', { status: 503 })))
    expect(await buscarPorIsbn(ISBN, sinal())).toEqual({ situacao: 'falhou' })
    responder(() => new TypeError('Failed to fetch'))
    expect(await buscarPorIsbn(ISBN, sinal())).toEqual({ situacao: 'falhou' })
  })
})

describe('preencher o formulário', () => {
  const vazio = { ...paraFormulario(), isbn: ISBN }
  const achado = lerBrasilApi(ISBN, BRASIL)!
  const conhecidos = { editoras: ['Editora Coração'], pessoas: ['Beto Farol'] }

  it('não toca no que a pessoa digitou e usa a grafia do acervo', () => {
    const { form, preenchidos } = preencher({ ...vazio, titulo: 'Meu título' }, achado.campos, {}, conhecidos)
    expect(form).toMatchObject({ titulo: 'Meu título', editora: 'Editora Coração', paginas: '210' })
    expect(preenchidos).not.toHaveProperty('titulo')
  })
  it('outro livro troca só o que a busca tinha preenchido', () => {
    const um = preencher(vazio, achado.campos)
    const corrigido = { ...um.form, editora: 'Corrigida' }
    const dois = preencher(corrigido, { titulo: 'Outro' }, um.preenchidos)
    expect(dois.form).toMatchObject({ titulo: 'Outro', editora: 'Corrigida', paginas: '', autores: [] })
  })
  it('trocar o ISBN tira na hora os dados do livro anterior, e só eles', () => {
    const { form, preenchidos } = preencher(vazio, achado.campos)
    const a = { ...achado, campos: preenchidos }
    expect(semDadosDeOutroLivro({ ...form, isbn: '978-0-306-40615-7' }, a).achado).toBe(a)
    for (const isbn of ['9780000000002', '97803', '']) {
      const r = semDadosDeOutroLivro({ ...form, isbn, editora: 'Corrigida' }, a)
      expect(r).toMatchObject({ achado: undefined, form: { isbn, titulo: '', paginas: '', autores: [], editora: 'Corrigida' } })
    }
  })
  it('guarda a fonte só do que ficou como veio, e do mesmo ISBN', () => {
    const { form, preenchidos } = preencher(vazio, achado.campos)
    const a = { ...achado, campos: preenchidos }
    expect(fontesUsadas({ ...form, titulo: 'Corrigido' }, a)).toEqual(expect.not.objectContaining({ titulo: expect.anything() }))
    expect(fontesUsadas(form, a)).toMatchObject({ titulo: `https://brasilapi.com.br/api/isbn/v1/${ISBN}` })
    expect(fontesUsadas({ ...form, isbn: '9780000000002' }, a)).toBeUndefined()
  })
})
