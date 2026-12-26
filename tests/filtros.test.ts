import { describe, expect, it } from 'vitest'
import { indexar } from '../src/dominio/busca.ts'
import {
  alternarOpcao,
  camposQueFaltam,
  consultar,
  CONSULTA_VAZIA,
  contarOpcoes,
  escreverConsulta,
  filtrosAtivos,
  lerConsulta,
  limparFiltros,
  ordemEfetiva,
  ordenarPorTitulo,
  type Consulta,
} from '../src/dominio/filtros.ts'
import { gerarLivros, LIVROS } from './acervo-ficticio.ts'

const indice = indexar(ordenarPorTitulo(LIVROS))
const filtrar = (parte: Partial<Consulta>) => consultar(indice, { ...CONSULTA_VAZIA, ...parte }).map((l) => l.id)
const quantidades = (parte: Partial<Consulta>, chave: 'genero' | 'status' | 'assunto' | 'nota') =>
  Object.fromEntries(contarOpcoes(indice, { ...CONSULTA_VAZIA, ...parte })[chave].map((o) => [o.valor, o.quantidade]))

describe('filtros', () => {
  it('soma opções do mesmo filtro e restringe entre filtros', () => {
    expect(filtrar({ opcoes: { genero: ['Romance', 'Crônica'] } })).toEqual(['2', '1', '3'])
    expect(filtrar({ opcoes: { genero: ['Romance', 'Crônica'], assunto: ['Mar'] } })).toEqual(['2', '1'])
    expect(filtrar({ opcoes: { genero: ['Romance'], status: ['lido'] } })).toEqual([])
  })

  it('combina com a busca', () => {
    expect(filtrar({ texto: 'farol', opcoes: { genero: ['Romance'] } })).toEqual(['2', '3'])
  })

  it('filtra por faixa, sem incluir livros sem o dado', () => {
    expect(filtrar({ faixas: { ano: { de: 1998 } } })).toEqual(['2', '1'])
    expect(filtrar({ faixas: { ano: { de: 1950, ate: 1998 } } })).toEqual(['1', '4'])
    expect(filtrar({ faixas: { ano: { ate: 2000 }, paginas: { ate: 300 } } })).toEqual(['1'])
  })

  it('filtra por capa, dúvidas e dados incompletos', () => {
    expect(filtrar({ opcoes: { capa: ['com'] } })).toEqual(['1'])
    expect(filtrar({ opcoes: { situacao: ['conferir'] } })).toEqual(['2'])
    expect(filtrar({ opcoes: { situacao: ['incompletos'] } })).toEqual(['4', '3'])
    expect(camposQueFaltam(LIVROS[3]!)).toEqual(['autores', 'editora'])
  })

  it('conta cada opção respeitando os outros filtros, mas não o próprio', () => {
    expect(quantidades({}, 'genero')).toEqual({ Romance: 2, Crônica: 1 })
    expect(quantidades({ opcoes: { genero: ['Romance'] } }, 'genero')).toEqual({ Romance: 2, Crônica: 1 })
    expect(quantidades({ opcoes: { genero: ['Romance'] } }, 'status')).toEqual({ 'nao-lido': 1, lendo: 1 })
    expect(quantidades({ opcoes: { genero: ['Romance'], status: ['lido'] } }, 'genero')).toEqual({ Crônica: 1, Romance: 0 })
    expect(quantidades({ opcoes: { genero: ['Romance'], status: ['lido'] } }, 'nota')).toEqual({})
    expect(quantidades({ texto: 'zebra' }, 'genero')).toEqual({ Romance: 1 })
  })

  it('lista os filtros ativos e tira um de cada vez', () => {
    const c = { ...CONSULTA_VAZIA, texto: 'farol', opcoes: { status: ['lido', 'lendo'] }, faixas: { ano: { de: 1990 } } }
    const ativos = filtrosAtivos(c)
    expect(ativos.map((f) => f.nome)).toEqual(['Lido', 'Lendo', 'Desde 1990'])
    expect(ativos[0]!.sem).toEqual({ ...c, opcoes: { status: ['lendo'] } })
    expect(ativos[2]!.sem.faixas).toEqual({})
    expect(limparFiltros({ ...c, comDescricao: true })).toEqual({ ...CONSULTA_VAZIA, texto: 'farol' })
    expect(alternarOpcao(alternarOpcao(c, 'genero', 'Romance'), 'genero', 'Romance')).toEqual(c)
  })

  it('mostra como filtro ativo a busca nas descrições', () => {
    const [ativo] = filtrosAtivos({ ...CONSULTA_VAZIA, comDescricao: true })
    expect(ativo).toMatchObject({ nome: 'Buscar nas descrições', sem: CONSULTA_VAZIA })
  })

  it('conta opções de 2.000 livros em menos de 100 ms', () => {
    const grande = indexar(ordenarPorTitulo(gerarLivros(2000)))
    const inicio = performance.now()
    contarOpcoes(grande, { ...CONSULTA_VAZIA, texto: 'farol', opcoes: { genero: ['Gênero 1'] } })
    expect(performance.now() - inicio).toBeLessThan(100)
  })
})

describe('ordenação', () => {
  it('ordena sem separar acentos e maiúsculas', () => {
    expect(filtrar({ ordem: 'titulo' })).toEqual(['2', '1', '4', '3'])
  })

  it('deixa quem não tem o dado no fim, nos dois sentidos', () => {
    expect(filtrar({ ordem: 'ano-novo' })).toEqual(['2', '1', '4', '3'])
    expect(filtrar({ ordem: 'ano-antigo' })).toEqual(['4', '1', '2', '3'])
    expect(filtrar({ ordem: 'paginas-menos' })).toEqual(['2', '1', '4', '3'])
    expect(filtrar({ ordem: 'recentes' })).toEqual(['2', '1', '4', '3'])
    expect(filtrar({ ordem: 'autor' })).toEqual(['1', '3', '2', '4'])
  })

  it('usa relevância na busca e título sem ela', () => {
    expect(ordemEfetiva(CONSULTA_VAZIA)).toBe('titulo')
    expect(ordemEfetiva({ ...CONSULTA_VAZIA, texto: 'a' })).toBe('relevancia')
    expect(ordemEfetiva({ ...CONSULTA_VAZIA, ordem: 'relevancia' })).toBe('titulo')
    expect(ordemEfetiva({ ...CONSULTA_VAZIA, texto: 'a', ordem: 'ano-novo' })).toBe('ano-novo')
  })
})

describe('consulta no endereço', () => {
  it('vai e volta sem perder nada', () => {
    const c: Consulta = {
      texto: 'coração & mar',
      comDescricao: true,
      opcoes: { autor: ['Exemplo, Ângela', 'A+B=C'], status: ['lido'] },
      faixas: { ano: { de: 1950 }, paginas: { ate: 300 } },
      ordem: 'ano-novo',
    }
    expect(lerConsulta(new URLSearchParams(escreverConsulta(c)))).toEqual(c)
    expect(escreverConsulta(CONSULTA_VAZIA)).toBe('')
  })

  it('ignora parâmetros inválidos', () => {
    expect(lerConsulta(new URLSearchParams('ano=abc&paginas=-&ordem=toString&autor=&outro=1'))).toEqual(CONSULTA_VAZIA)
  })
})
