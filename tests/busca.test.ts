import { describe, expect, it } from 'vitest'
import { indexar } from '../src/dominio/busca.ts'
import { consultar, CONSULTA_VAZIA, ordenarPorTitulo } from '../src/dominio/filtros.ts'
import { corDaCapa, iniciais } from '../src/dominio/marcador.ts'
import { normalizar } from '../src/dominio/texto.ts'
import { gerarLivros, LIVROS } from './acervo-ficticio.ts'

const indice = indexar(ordenarPorTitulo(LIVROS))
const buscar = (texto: string, comDescricao = false) =>
  consultar(indice, { ...CONSULTA_VAZIA, texto, comDescricao }).map((l) => l.id)

describe('normalizar', () => {
  it('ignora acentos, maiúsculas e pontuação', () => {
    expect(normalizar('  Dostoiévski: AÇÃO—e d’Água ')).toBe('dostoievski acao e d agua')
    expect(normalizar('Bjørn Łukasz')).toBe('bjorn lukasz')
  })
})

describe('busca', () => {
  it('encontra com e sem acento', () => {
    expect(buscar('agua')).toEqual(['2'])
    expect(buscar('ÁGUA')).toEqual(['2'])
    expect(buscar('imaginario')).toEqual(['1'])
  })

  it('ordena por título, depois autor, depois os demais campos', () => {
    expect(buscar('farol')).toEqual(['1', '2', '3'])
  })

  it('exige todas as palavras, em qualquer campo e ordem', () => {
    expect(buscar('exemplo farol')).toEqual(['1', '3'])
    expect(buscar('coracao angela imaginario')).toEqual(['1'])
    expect(buscar('farol inexistente')).toEqual([])
  })

  it.each([
    ['subtítulo', 'litoral'],
    ['tradutor', 'tulio'],
    ['editora', 'coracao'],
    ['assunto', 'viagem'],
    ['categoria', 'fiction'],
    ['etiqueta', 'emprestar'],
    ['título original', 'phare reve'],
  ])('procura em %s', (_, texto) => expect(buscar(texto)).toEqual(['1']))

  it('procura por ISBN inteiro, parcial, com hífens e no formato de 10 dígitos', () => {
    for (const isbn of ['9780000000002', '978-0-00-000000-2', '978000000', '978-0-00-0000', '0-00-000000-0'])
      expect(buscar(isbn)).toEqual(['1'])
  })

  it('só procura na descrição quando a opção está ligada', () => {
    expect(buscar('naufragio')).toEqual([])
    expect(buscar('naufragio', true)).toEqual(['1'])
  })

  it('mostra tudo quando a busca está vazia ou só tem pontuação', () => {
    expect(buscar('')).toHaveLength(4)
    expect(buscar(' - ')).toHaveLength(4)
  })

  it('responde em menos de 100 ms com 2.000 livros', () => {
    const grande = indexar(ordenarPorTitulo(gerarLivros(2000)))
    const inicio = performance.now()
    consultar(grande, { ...CONSULTA_VAZIA, texto: 'farol pessoa 1', comDescricao: true })
    expect(performance.now() - inicio).toBeLessThan(100)
  })
})

describe('marcador de capa', () => {
  it('usa as iniciais das palavras com sentido', () => {
    expect(iniciais('O Farol Imaginário')).toBe('FI')
    expect(iniciais('Água de Outono')).toBe('ÁO')
    expect(iniciais('A')).toBe('A')
    expect(iniciais('???')).toBe('')
  })

  it('repete a cor para a mesma pessoa autora', () => {
    expect(corDaCapa(LIVROS[0]!)).toBe(corDaCapa(LIVROS[2]!))
  })
})
