import { describe, expect, it } from 'vitest'
import { diasDeLeitura, erroDasDatas, leiturasPorAno, lerPagina, mudarPagina, mudarSituacao, todasAsAnotacoes } from '../src/dominio/diario.ts'
import { livroParaConsulta } from '../src/dominio/leitura.ts'
import type { Leitura, Livro, Status } from '../src/dominio/livro.ts'
import { aplicar, type LivroCru, type Operacao } from '../src/dominio/operacoes.ts'

const HOJE = '2026-05-20'
const livro = (status: Status, leituras?: Leitura[]): Livro => ({ id: 'a', titulo: 'Zebra', status, ...(leituras ? { leituras } : {}) })
const editar = (parte: object): Operacao => ({ id: 'op', dono: 'x', tipo: 'editar', livroId: 'a', titulo: 'Zebra', mudancas: {}, ...parte }) as Operacao
/** Troca a situação e devolve as leituras como ficam na base. */
const trocar = (l: Livro, status: Status, id = 'novo') =>
  aplicar([l as unknown as LivroCru], editar(mudarSituacao(l, status, HOJE, id)))![0] as unknown as Livro

describe('situação de leitura', () => {
  it('registra o começo e o término', () => {
    const lendo = trocar(livro('nao-lido'), 'lendo')
    expect(lendo).toMatchObject({ status: 'lendo', leituras: [{ id: 'novo', inicio: HOJE }] })
    expect(trocar(lendo, 'lido')).toMatchObject({ status: 'lido', leituras: [{ id: 'novo', inicio: HOJE, fim: HOJE }] })
  })
  it('não inventa data para livro que já tinha sido lido', () => {
    expect(trocar(livro('nao-lido'), 'lido').leituras).toBeUndefined()
  })
  it('desfaz toques por engano', () => {
    expect(trocar(trocar(livro('nao-lido'), 'lendo'), 'nao-lido').leituras).toBeUndefined()
    const lendo = livro('lendo', [{ id: 'x', inicio: '2026-05-01', pagina: 80 }])
    expect(trocar(trocar(lendo, 'lido'), 'lendo').leituras).toEqual(lendo.leituras)
  })
  it('releitura cria outra e mantém a anterior', () => {
    const lido = livro('lido', [{ id: 'x', inicio: '2020-01-01', fim: '2020-02-01' }])
    expect(trocar(lido, 'lendo').leituras).toEqual([...lido.leituras!, { id: 'novo', inicio: HOJE }])
  })
  it('leitura interrompida guarda o começo e a página, e continua depois', () => {
    const parado = trocar(livro('lendo', [{ id: 'x', inicio: '2026-01-01', pagina: 30 }]), 'nao-lido')
    expect(trocar(parado, 'lendo').leituras).toEqual([{ id: 'x', inicio: '2026-01-01', pagina: 30 }])
  })
})

describe('página atual', () => {
  it('aceita só páginas que existem', () => {
    expect(lerPagina(' 12 ', 90)).toEqual({ pagina: 12 })
    expect(lerPagina('')).toEqual({ pagina: null })
    for (const errada of ['0', '-3', '1,5', 'dez', '91']) expect(lerPagina(errada, 90)).toHaveProperty('erro')
  })
  it('vale para a leitura em curso ou começa uma sem data', () => {
    expect(mudarPagina(livro('lendo', [{ id: 'x' }]), 5, 'novo').leituras).toEqual({ x: { pagina: 5 } })
    expect(mudarPagina(livro('lendo'), 5, 'novo').leituras).toEqual({ novo: { pagina: 5 } })
  })
})

it('confere as datas', () => {
  expect(erroDasDatas('2026-01-01', '2026-02-01', HOJE, false)).toBe('')
  expect(erroDasDatas('', '2026-02-01', HOJE, false)).toBe('')
  expect(erroDasDatas('2026-01-01', '', HOJE, true)).toBe('')
  expect(erroDasDatas('2026-01-01', '', HOJE, false)).not.toBe('')
  expect(erroDasDatas('2026-03-01', '2026-02-01', HOJE, false)).not.toBe('')
  expect(erroDasDatas('', '2026-05-21', HOJE, false)).not.toBe('')
  expect(diasDeLeitura({ id: 'x', inicio: '2026-02-27', fim: '2026-03-02' })).toBe(4)
})

describe('gravação item por item', () => {
  const base = [{ id: 'a', titulo: 'Zebra', anotacoes: [{ id: 'outro', tipo: 'citacao', texto: 'Do outro aparelho', extra: 1 }] }] as LivroCru[]
  const nova = editar({ anotacoes: { n1: { tipo: 'anotacao', texto: 'Coração', pagina: 3 } } })

  it('mantém o que outro aparelho escreveu, e repetir não muda nada', () => {
    const depois = aplicar(base, nova)!
    expect(depois[0]!.anotacoes).toEqual([...(base[0]!.anotacoes as object[]), { id: 'n1', tipo: 'anotacao', texto: 'Coração', pagina: 3 }])
    expect(aplicar(depois, nova)).toBe(depois)
  })
  it('edita sem perder campos desconhecidos, e apaga', () => {
    const editada = aplicar(base, editar({ anotacoes: { outro: { texto: 'Novo' } } }))!
    expect(editada[0]!.anotacoes).toEqual([{ id: 'outro', tipo: 'citacao', texto: 'Novo', extra: 1 }])
    const apagar = editar({ anotacoes: { outro: null } })
    const sem = aplicar(base, apagar)!
    expect(sem[0]).not.toHaveProperty('anotacoes')
    expect(aplicar(sem, apagar)).toBe(sem)
  })
})

it('dados com o tipo errado não derrubam a consulta', () => {
  const l = livroParaConsulta({
    id: 'a',
    titulo: 'Zebra',
    leituras: [null, 'x', { id: 'b', inicio: '2026-01-02' }, { id: 'c', inicio: 5, fim: '2025-01-02', pagina: '7' }],
    anotacoes: [{ id: 'd' }, { id: 'e', texto: 'Oi', tipo: 'outro' }],
  })
  expect(l.leituras).toEqual([{ id: 'c', fim: '2025-01-02', pagina: 7 }, { id: 'b', inicio: '2026-01-02' }])
  expect(l.anotacoes).toEqual([{ id: 'e', tipo: 'anotacao', texto: 'Oi' }])
  expect(livroParaConsulta({ id: 'a', titulo: 'Z', leituras: 'x', anotacoes: 3 })).toEqual({ id: 'a', titulo: 'Z', status: 'nao-lido' })
})

it('reúne leituras por ano e anotações por data', () => {
  const a: Livro = { ...livro('lido', [{ id: '1', fim: '2025-03-01' }, { id: '2', fim: '2026-01-05' }, { id: '3' }]), paginas: 100 }
  const b: Livro = { id: 'b', titulo: 'B', status: 'lido', leituras: [{ id: '4', fim: '2026-02-01' }], anotacoes: [{ id: 'n', tipo: 'citacao', texto: 'x', criadaEm: '2026' }] }
  expect(leiturasPorAno([a, b]).map((g) => [g.ano, g.paginas, g.leituras.map((l) => l.leitura.id)])).toEqual([
    ['2026', 100, ['4', '2']],
    ['2025', 100, ['1']],
  ])
  expect(todasAsAnotacoes([{ ...a, anotacoes: [{ id: 'm', tipo: 'anotacao', texto: 'y', criadaEm: '2027' }] }, b]).map((x) => x.anotacao.id)).toEqual(['m', 'n'])
})
