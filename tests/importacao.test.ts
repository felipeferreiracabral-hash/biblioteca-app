import { describe, expect, it } from 'vitest'
import { converter, type Equivalencias } from '../scripts/converter.ts'
import { lerCsv } from '../scripts/csv.ts'
import { gerarRelatorio, totais } from '../scripts/relatorio.ts'
import { isbn13Valido, normalizarIsbn } from '../src/dominio/isbn.ts'
import { serializarBase, somenteNovos } from '../src/dominio/livro.ts'

// Livros fictícios. Nunca use dados do acervo real neste repositório.
const COLUNAS = [
  'Book Id', 'ISBN', 'Title', 'Subtitle', 'Language', 'Categories', 'Authors', 'Illustrators', 'Translators',
  'Editors', 'Publisher', 'Page Count', 'Published At', 'Format', 'Series', 'Volume', 'Tags', 'Read', 'My Rating',
  'Number of copies', 'Description', 'Date added',
]

const registro = (campos: Record<string, string> = {}) => ({
  ...Object.fromEntries(COLUNAS.map((c) => [c, ''])),
  'Book Id': '1',
  Title: 'O Farol Imaginário',
  Authors: 'Ana Exemplo',
  Read: '0',
  ...campos,
})

const equivalencias: Equivalencias = {
  pessoas: { 'A. Exemplo': ['Ana Exemplo'], 'Ana e Beto': ['Ana Exemplo', 'Beto Modelo'], _: [] },
  editoras: { 'EDITORA FAROL': 'Farol' },
  pessoasDuvidosas: { Beto: 'nome incompleto' },
  editorasDuvidosas: { Loja: 'parece ser uma loja' },
  livrosDuvidosos: { '99': 'autor a confirmar' },
  categoriasDescartadas: ['Lixo'],
}

const converterUm = (campos: Record<string, string>) => converter([registro(campos)], equivalencias).livros[0]!

describe('lerCsv', () => {
  it('lê aspas, vírgulas e quebras de linha dentro dos campos', () => {
    expect(lerCsv('\uFEFF"a","b"\r\n"x, ""y""","1\n2"\r\n')).toEqual([{ a: 'x, "y"', b: '1\n2' }])
  })

  it('preserva campo vazio no fim, mesmo sem quebra de linha final', () => {
    expect(lerCsv('a,b\n1,')).toEqual([{ a: '1', b: '' }])
  })

  it('aceita o ponto e vírgula do Excel em português', () => {
    expect(lerCsv('a;b\r\n1,5;2')).toEqual([{ a: '1,5', b: '2' }])
  })

  it('recusa registro com número errado de campos e aspas abertas', () => {
    expect(() => lerCsv('a,b\n1')).toThrow('registro 1')
    expect(() => lerCsv('a\n"1')).toThrow('aspas')
  })
})

describe('ISBN', () => {
  it('valida o dígito verificador', () => {
    expect(isbn13Valido('9780000000002')).toBe(true)
    expect(isbn13Valido('9780000000003')).toBe(false)
  })

  it('remove separadores e converte ISBN-10', () => {
    expect(normalizarIsbn('978-0-00-000000-2')).toBe('9780000000002')
    expect(normalizarIsbn('0-00-000000-0')).toBe('9780000000002')
    expect(normalizarIsbn('0-8044-2957-X')).toBe('9780804429573')
    expect(normalizarIsbn('0-8044-2957-1')).toBeNull()
  })
})

describe('converter', () => {
  it('omite campos vazios', () => {
    expect(converterUm({})).toEqual({ id: '1', titulo: 'O Farol Imaginário', autores: ['Ana Exemplo'], status: 'nao-lido' })
  })

  it('converte todos os campos', () => {
    expect(
      converterUm({
        ISBN: '9780000000002', Title: 'O  Farol\n\nImaginário', Language: 'Português ', Categories: 'Mar, Costa e Ilhas,Ficção',
        Translators: 'Beto Modelo,Caio Teste', Publisher: 'EDITORA FAROL', 'Page Count': '120', 'Published At': '2020-01-01',
        Format: 'hardcover', Series: 'Faróis', Volume: '2', Tags: 'mar', Read: '1', 'My Rating': '4.5',
        'Number of copies': '1', Description: 'Uma história.', 'Date added': '2025-02-02',
      }),
    ).toEqual({
      id: '1', titulo: 'O Farol Imaginário', autores: ['Ana Exemplo'], tradutores: ['Beto Modelo', 'Caio Teste'],
      isbn: '9780000000002', editora: 'Farol', ano: 2020, paginas: 120, idiomas: ['pt'], formato: 'capa-dura',
      serie: 'Faróis', volume: '2', categorias: ['Mar, Costa e Ilhas', 'Ficção'], etiquetas: ['mar'], status: 'lido',
      nota: 4.5, exemplares: 1, descricao: 'Uma história.', adicionadoEm: '2025-02-02',
    })
  })

  it('corrige aspas exportadas como caracteres de controle', () => {
    expect(converterUm({ Description: 'um \u0093farol\u0094 \u0097 aceso' }).descricao).toBe('um “farol” — aceso')
  })

  it('limpa ruído de loja no título e sinaliza título de anúncio', () => {
    expect(converterUm({ Title: 'O Farol (Em Portugues do Bras' }).titulo).toBe('O Farol')
    expect(converterUm({ Title: 'O Farol (Em Portuguese do Brasil)' }).titulo).toBe('O Farol')
    expect(converterUm({ Title: 'O Farol', Subtitle: 'O Farol (em Portuguese Do Brasil)' })).not.toHaveProperty('subtitulo')
    expect(converterUm({ Title: 'livro o farol ana exemplo Ed. 2018' }).revisar).toHaveLength(1)
  })

  it('unifica, separa e descarta autores', () => {
    expect(converterUm({ Authors: 'A. Exemplo,Ana Exemplo' }).autores).toEqual(['Ana Exemplo'])
    expect(converterUm({ Authors: 'Ana e Beto' }).autores).toEqual(['Ana Exemplo', 'Beto Modelo'])
    const semAutor = converterUm({ Authors: '_' })
    expect(semAutor.autores).toBeUndefined()
    expect(semAutor.revisar).toEqual(['autor não informado'])
  })

  it('não confunde nomes do CSV com propriedades internas de objetos', () => {
    expect(converterUm({ Authors: 'constructor', Publisher: 'toString' })).toMatchObject({ autores: ['constructor'], editora: 'toString' })
  })

  it('mantém o valor duvidoso e registra o motivo', () => {
    const livro = converterUm({ 'Book Id': '99', Authors: 'Beto', Publisher: 'Loja', Language: 'pt - grg' })
    expect(livro).toMatchObject({ autores: ['Beto'], editora: 'Loja', idiomas: ['pt', 'grc'] })
    expect(livro.revisar).toHaveLength(4)
  })

  it('não inventa valor para dado inválido', () => {
    const livro = converterUm({ ISBN: '123', 'Page Count': 'abc', 'Published At': '20', Language: 'xx', Format: 'pedra' })
    for (const campo of ['isbn', 'paginas', 'ano', 'idiomas', 'formato']) expect(livro).not.toHaveProperty(campo)
    expect(livro.revisar).toHaveLength(5)
  })

  it('descarta categorias inúteis', () => {
    expect(converterUm({ Categories: 'Lixo,nyt:lista=2020,Ficção' }).categorias).toEqual(['Ficção'])
    expect(converterUm({ Categories: 'Lixo' }).categorias).toBeUndefined()
  })

  it('marca descrição cortada', () => {
    expect(converterUm({ Description: 'a'.repeat(1500) }).revisar).toEqual(['descrição provavelmente cortada na exportação'])
    expect(converterUm({ Description: 'a'.repeat(1499) }).revisar).toBeUndefined()
  })

  it('recusa id repetido e coluna ausente', () => {
    expect(() => converter([registro(), registro()], equivalencias)).toThrow('repetido')
    expect(() => converter([{ 'Book Id': '1' }], equivalencias)).toThrow('Coluna ausente')
  })
})

describe('saídas', () => {
  const registros = [registro({ 'Book Id': '2', Publisher: 'EDITORA FAROL' }), registro({ Authors: '_', Read: '1' })]
  const resultado = converter(registros, equivalencias)

  it('ordena a base por id e é estável', () => {
    const json = serializarBase({ versao: 1, livros: resultado.livros })
    expect(JSON.parse(json).livros.map((l: { id: string }) => l.id)).toEqual(['1', '2'])
    expect(serializarBase({ versao: 1, livros: [...resultado.livros].reverse() })).toBe(json)
  })

  it('não altera livros que já estão na base', () => {
    const base = [{ id: '1', titulo: 'Editado', status: 'lido' as const, isbn: '9780000000002' }]
    const novo = (id: string, isbn?: string) => ({ id, titulo: 'X', status: 'nao-lido' as const, ...(isbn && { isbn }) })
    expect(somenteNovos(base, [novo('1'), novo('2', '9780000000002'), novo('3')]).map((l) => l.id)).toEqual(['3'])
  })

  it('compara totais e lista trocas e pendências', () => {
    expect(totais(registros, resultado.livros)).toContainEqual(['Lidos', 1, 1])
    const relatorio = gerarRelatorio(registros, resultado)
    expect(relatorio).toContain('| editora: EDITORA FAROL → Farol | 1 |')
    expect(relatorio).toContain('### autor não informado (1)')
  })
})
