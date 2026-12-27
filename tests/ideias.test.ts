import { describe, expect, it } from 'vitest'
import { lerDuvida, pendencias } from '../src/dominio/conferencia.ts'
import { citacaoDoDia } from '../src/dominio/diario.ts'
import { consultar, CONSULTA_VAZIA, escreverConsulta, filtrosAtivos, lerConsulta } from '../src/dominio/filtros.ts'
import { indexar } from '../src/dominio/busca.ts'
import { livroParaConsulta } from '../src/dominio/leitura.ts'
import type { Livro } from '../src/dominio/livro.ts'
import { aplicar, caminhoDaFoto, type LivroCru, type Operacao } from '../src/dominio/operacoes.ts'
import {
  acrescentarAoPlano,
  apagarPlano,
  aplicarPessoal,
  moverNoPlano,
  paraPessoal,
  passosDoPlano,
  ritmoDaMeta,
  type MudancaPessoal,
  type PessoalCru,
} from '../src/dominio/pessoal.ts'
import { candidatos, sortear } from '../src/dominio/proxima.ts'
import { nomeDoSeculo, obrasDe, retratar, seculoDe } from '../src/dominio/retrato.ts'
import { LIVROS } from './acervo-ficticio.ts'

const livro = (id: string, mais: Partial<Livro> = {}): Livro => ({ id, titulo: id, status: 'nao-lido', ...mais })

describe('retrato', () => {
  it('conta séculos sem ano zero, inclusive antes de Cristo', () => {
    expect([1, 100, 101, 1900, 1901, 2026, -1, -100, -101, -380].map(seculoDe)).toEqual([1, 1, 2, 19, 20, 21, -1, -1, -2, -4])
    expect([nomeDoSeculo(19), nomeDoSeculo(-4), nomeDoSeculo(21), nomeDoSeculo(14)]).toEqual(['Século XIX', 'Século IV a.C.', 'Século XXI', 'Século XIV'])
  })
  it('os limites do século correspondem a ele', () => {
    const r = retratar([-380, -101, -1, 1, 1844, 2000].map((anoOriginal, i) => livro(String(i), { anoOriginal })))
    for (const s of r.seculos) expect([seculoDe(s.de), seculoDe(s.ate), s.ate - s.de]).toEqual([s.seculo, s.seculo, 99])
    expect(r.seculos.map((s) => s.seculo)).toEqual([-4, -2, -1, 1, 19, 20])
  })
  it('soma páginas só do que foi lido e separa o que não tem dado', () => {
    const r = retratar(LIVROS)
    expect(r).toMatchObject({ total: 4, lidos: 1, paginasLidas: 210, lidosSemPaginas: 0, semAno: 4 })
    expect(r.autores[0]).toEqual({ nome: 'Ângela Exemplo', total: 2, lidos: 1 })
    expect(r.maisLongo!.id).toBe('4')
    expect(retratar([])).toMatchObject({ total: 0, seculos: [] })
  })
  it('põe as obras em ordem, e as sem ano no fim', () => {
    const obras = [livro('a', { autores: ['X'] }), livro('b', { autores: ['X'], anoOriginal: 1900 }), livro('c', { autores: ['X', 'Y'], anoOriginal: -50 }), livro('d')]
    expect(obrasDe(obras, 'X').map((l) => l.id)).toEqual(['c', 'b', 'a'])
  })
})

it('filtra pelo ano da obra, com anos negativos na URL', () => {
  const indice = indexar([livro('a', { anoOriginal: -380 }), livro('b', { anoOriginal: 1844 }), livro('c')])
  for (const [faixa, ids] of [[{ de: -400, ate: -301 }, ['a']], [{ ate: -1 }, ['a']], [{ de: -400 }, ['a', 'b']], [{ de: 1801, ate: 1900 }, ['b']]] as const) {
    const c = { ...CONSULTA_VAZIA, faixas: { anoOriginal: faixa } }
    const lida = lerConsulta(new URLSearchParams(escreverConsulta(c)))
    expect(lida.faixas).toEqual({ anoOriginal: faixa })
    expect(consultar(indice, lida).map((l) => l.id)).toEqual(ids)
  }
  expect(filtrosAtivos({ ...CONSULTA_VAZIA, faixas: { anoOriginal: { de: -400, ate: -301 } } })[0]!.nome).toBe('Obras de 400 a.C. a 301 a.C.')
})

describe('o que ler agora', () => {
  const livros = [livro('a', { paginas: 100, estante: 'E' }), livro('b', { paginas: 500 }), livro('c'), livro('d', { status: 'lido', paginas: 100 })]
  it('só oferece não lidos do tamanho pedido', () => {
    expect(candidatos(livros, '', 'qualquer').map((l) => l.id)).toEqual(['a', 'b', 'c'])
    expect(candidatos(livros, '', 'curto').map((l) => l.id)).toEqual(['a'])
    expect(candidatos(livros, 'E', 'longo')).toEqual([])
  })
  it('não repete até acabar, e não sai o mesmo duas vezes seguidas', () => {
    const tres = livros.slice(0, 3)
    expect(sortear(tres, ['a', 'b'], 0.99)!.id).toBe('c')
    expect(sortear(tres, ['a', 'b', 'c'], 0.99)!.id).toBe('b')
    expect(sortear([livros[0]!], ['a'], 0.5)!.id).toBe('a')
    expect(sortear([], [], 0)).toBeUndefined()
  })
})

describe('conferência', () => {
  it('entende as sugestões', () => {
    const casos: [string, unknown][] = [
      ['ano sugerido, conferir no exemplar: 2024 (https://exemplo.com/x)', { campo: 'ano', valor: 2024 }],
      ['paginas diferente na fonte: 304 (https://exemplo.com/p)', { campo: 'paginas', valor: 304 }],
      ['título parece vir de anúncio de loja, sugestão: Fulano: o outro', { campo: 'titulo', valor: 'Fulano: o outro' }],
      ['editora "Casa Zebra": confirmar se deve ser unificada com Zebra', { campo: 'editora', valor: 'Zebra' }],
      ['tradutor a confirmar no exemplar: Túlio Modelo', { campo: 'tradutores', valor: ['Túlio Modelo'] }],
      ['as lojas divergem neste ISBN: 1174 ou 1184 páginas, ano 2017 ou 2019', undefined],
      ['descrição provavelmente cortada na exportação', undefined],
    ]
    for (const [texto, sugestao] of casos) expect(lerDuvida(texto).sugestao).toEqual(sugestao)
  })
  it('começa pelo que se resolve com um toque e deixa as descrições por último', () => {
    const completo = { autores: ['X'], editora: 'E', ano: 2000, paginas: 1, idiomas: ['pt'] }
    const lista = pendencias([
      livro('ok', completo),
      livro('descricao', { ...completo, revisar: ['descrição provavelmente cortada na exportação'] }),
      livro('falta', { ...completo, ano: undefined as never }),
      livro('sugere', { ...completo, ano: undefined as never, revisar: ['ano sugerido, conferir no exemplar: 2024 (https://e.com)'] }),
    ])
    expect(lista.map((p) => [p.livro.id, p.faltam])).toEqual([['sugere', []], ['falta', ['ano']], ['descricao', []]])
  })
  it('aceitar grava o valor e tira a dúvida', () => {
    const duvida = 'ISBN a conferir no exemplar: a editora informa 9780000000002'
    const op = { tipo: 'editar', livroId: 'a', mudancas: { isbn: '9780000000002' }, conferidas: [duvida] } as unknown as Operacao
    expect(aplicar([{ id: 'a', titulo: 'A', revisar: [duvida] }], op)).toEqual([{ id: 'a', titulo: 'A', isbn: '9780000000002' }])
  })
})

it('a citação do dia não muda durante o dia e percorre todas', () => {
  const c = (id: string, tipo: 'citacao' | 'anotacao' = 'citacao') => ({ id, tipo, texto: id, criadaEm: id })
  const livros = [livro('a', { anotacoes: [c('1'), c('2', 'anotacao'), { ...c('3'), texto: '' }] }), livro('b', { anotacoes: [c('4'), c('5')] })]
  const dias = ['2026-12-30', '2026-12-31', '2027-01-01'].map((d) => citacaoDoDia(livros, d)!.anotacao.id)
  expect(new Set(dias)).toEqual(new Set(['1', '4', '5']))
  expect(citacaoDoDia([livro('z')], '2026-01-01')).toBeUndefined()
})

describe('dados pessoais', () => {
  const com = (cru: PessoalCru, m: MudancaPessoal) => aplicarPessoal(cru, m)
  const base = com({ versao: 1, extra: 'fica' }, { planos: { p: { nome: 'Gregos' } } })

  it('repetir não muda nada, e o desconhecido é preservado', () => {
    const m: MudancaPessoal = { metas: { 2027: { livros: 24 } } }
    const depois = com(base, m)
    expect(depois).toMatchObject({ versao: 1, extra: 'fica', metas: [{ id: '2027', livros: 24 }] })
    expect(com(depois, m)).toBe(depois)
    expect(com(depois, { metas: { 2027: null } })).not.toHaveProperty('metas')
  })
  it('acrescenta sem repetir, troca de lugar e apaga o plano com os livros dele', () => {
    let cru = com(base, acrescentarAoPlano(paraPessoal(base), 'p', ['a', 'b']))
    cru = com(cru, acrescentarAoPlano(paraPessoal(cru), 'p', ['b', 'c']))
    const ordem = () => passosDoPlano(paraPessoal(cru), 'p').map((x) => x.livro)
    expect(ordem()).toEqual(['a', 'b', 'c'])
    cru = com(cru, moverNoPlano(paraPessoal(cru), 'p', 'c', -1)!)
    expect(ordem()).toEqual(['a', 'c', 'b'])
    expect(moverNoPlano(paraPessoal(cru), 'p', 'a', -1)).toBeUndefined()
    cru = com(cru, apagarPlano(paraPessoal(cru), 'p'))
    expect(cru).toEqual({ versao: 1, extra: 'fica' })
  })
  it('desfaz o empate de dois aparelhos', () => {
    const cru = com(base, { passos: { 'p:a': { plano: 'p', livro: 'a', posicao: 1 }, 'p:b': { plano: 'p', livro: 'b', posicao: 1 } } })
    const depois = com(cru, moverNoPlano(paraPessoal(cru), 'p', 'b', -1)!)
    expect(passosDoPlano(paraPessoal(depois), 'p').map((x) => x.livro)).toEqual(['b', 'a'])
  })
  it('ignora itens com o tipo errado', () => {
    expect(paraPessoal({ metas: 'x', planos: [null, { id: 'p' }], passos: [{ id: 'z', plano: 'sumiu', livro: 'a' }], desejos: [{ id: 'd', titulo: 'Ok', autores: 5 }, { id: 'e' }] })).toEqual({
      metas: [],
      planos: [],
      passos: [],
      desejos: [{ id: 'd', titulo: 'Ok' }],
    })
  })
  it('calcula o ritmo da meta', () => {
    const meta = { id: '2027', livros: 24 }
    expect(ritmoDaMeta(meta, 0, '2027-01-01')).toEqual({ faltam: 24, dias: 15 })
    expect(ritmoDaMeta(meta, 23, '2027-12-31')).toEqual({ faltam: 1, dias: 1 })
    expect(ritmoDaMeta(meta, 30, '2027-06-01')).toEqual({ faltam: 0 })
    expect(ritmoDaMeta(meta, 0, '2026-12-27')).toEqual({ faltam: 24 })
  })
})

it('muda vários livros de uma vez, sem parar no que já foi removido', () => {
  const base = LIVROS as unknown as LivroCru[]
  const op = { tipo: 'varios', livroId: 'v', livros: ['1', 'removido', '3'], mudancas: { local: 'Sala' } } as unknown as Operacao
  const depois = aplicar(base, op)!
  expect(depois.map((l) => l.local)).toEqual(['Sala', undefined, 'Sala', undefined])
  expect(depois[1]).toBe(base[1])
  expect(aplicar(depois, op)).toBe(depois)
})

it('a anotação pode ser só uma foto', () => {
  const l = livroParaConsulta({ id: 'a', titulo: 'A', anotacoes: [{ id: 'n', tipo: 'citacao', foto: 'fotos/n.jpg' }, { id: 'vazia' }] })
  expect(l.anotacoes).toEqual([{ id: 'n', tipo: 'citacao', texto: '', foto: 'fotos/n.jpg' }])
  expect(caminhoDaFoto({ tipo: 'editar', mudancas: {}, anotacoes: { n: { foto: 'fotos/n.jpg' } } } as unknown as Operacao)).toBe('fotos/n.jpg')
})
