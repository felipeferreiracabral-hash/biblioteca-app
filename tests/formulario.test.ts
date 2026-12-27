import { describe, expect, it } from 'vitest'
import { medidasDaFoto } from '../src/dados/foto.ts'
import { dataDeHoje, diferencas, errosDe, livroNovo, paraFormulario, parecido, sugerir, valoresUsados } from '../src/dominio/formulario.ts'
import { LIVROS } from './acervo-ficticio.ts'

const vazio = paraFormulario()

describe('formulário', () => {
  it('abrir e salvar sem mexer não muda nada', () => {
    for (const l of LIVROS) expect(diferencas(paraFormulario(l), paraFormulario(l))).toEqual({})
  })

  it('devolve só o que mudou, com o tipo da base', () => {
    const antes = paraFormulario(LIVROS[0])
    const depois = { ...antes, paginas: ' 300 ', editora: '', autores: ['Ângela  Exemplo ', 'Beto Farol'], isbn: '0-306-40615-2', titulo: antes.titulo + ' ' }
    expect(diferencas(antes, depois)).toEqual({ paginas: 300, editora: null, autores: ['Ângela Exemplo', 'Beto Farol'], isbn: '9780306406157' })
  })

  it('só o título é obrigatório, e o que mudou é conferido', () => {
    expect(errosDe(vazio, vazio)).toEqual({ titulo: expect.any(String) })
    expect(errosDe(vazio, { ...vazio, titulo: 'A' })).toEqual({})
    const ruim = { ...vazio, titulo: 'A', isbn: '9780306406158', paginas: '1a', ano: '99', anoOriginal: '-380', exemplares: '0' }
    expect(Object.keys(errosDe(vazio, ruim)).sort()).toEqual(['ano', 'exemplares', 'isbn', 'paginas'])
  })

  it('dado antigo com problema não impede de salvar outro campo', () => {
    const antes = { ...paraFormulario(LIVROS[0]), isbn: '123' }
    expect(errosDe(antes, { ...antes, editora: 'Nova' })).toEqual({})
  })

  it('monta o livro novo pendente de pesquisa e sem campos vazios', () => {
    expect(livroNovo({ ...vazio, titulo: ' Ponte ', paginas: '90' }, 'x', '2026-01-02')).toEqual({
      id: 'x', titulo: 'Ponte', paginas: 90, status: 'nao-lido', exemplares: 1, adicionadoEm: '2026-01-02', pesquisa: { estado: 'pendente' },
    })
  })

  it('usa a data do aparelho', () => {
    expect(dataDeHoje(new Date(2026, 0, 5, 23, 50))).toBe('2026-01-05')
  })
})

describe('livro repetido', () => {
  it('avisa por ISBN, com ou sem hífens, e por título com autor', () => {
    expect(parecido(LIVROS, { ...vazio, isbn: '978-0-00-000000-2' })).toMatchObject({ motivo: 'isbn', livro: { id: '1' } })
    expect(parecido(LIVROS, { ...vazio, titulo: 'agua de outono' })).toMatchObject({ motivo: 'titulo', livro: { id: '2' } })
    expect(parecido(LIVROS, { ...vazio, titulo: 'Água de Outono', autores: ['Outra Pessoa'] })).toBeUndefined()
    expect(parecido(LIVROS, vazio)).toBeUndefined()
  })
  it('não compara o livro com ele mesmo', () => {
    expect(parecido(LIVROS, paraFormulario(LIVROS[0]), '1')).toBeUndefined()
  })
})

describe('sugestões', () => {
  it('vêm do acervo, do mais usado para o menos, sem ligar para acentos', () => {
    const pessoas = valoresUsados(LIVROS, ['autores', 'tradutores'])
    expect(pessoas[0]).toBe('Ângela Exemplo')
    expect(sugerir(pessoas, 'angela')).toEqual(['Ângela Exemplo'])
    expect(sugerir(pessoas, 'exemplo ang')).toEqual(['Ângela Exemplo'])
    expect(sugerir(pessoas, 'Ângela Exemplo')).toEqual([])
    expect(sugerir(pessoas, ' ')).toEqual([])
  })
})

describe('foto', () => {
  it('reduz para até 900 no lado maior, sem aumentar', () => {
    expect(medidasDaFoto(4000, 3000)).toEqual([900, 675])
    expect(medidasDaFoto(3000, 4000)).toEqual([675, 900])
    expect(medidasDaFoto(300, 200)).toEqual([300, 200])
  })
})
