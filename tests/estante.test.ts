import { describe, expect, it } from 'vitest'
import {
  comStatus,
  consultaDaEstante,
  medidasDaLombada,
  montarPrateleiras,
  mostraEstante,
  statusUnico,
  tituloDaLombada,
} from '../src/dominio/estante.ts'
import { CONSULTA_VAZIA } from '../src/dominio/filtros.ts'
import type { Livro } from '../src/dominio/livro.ts'
import { contraste, corPredominante, faixaPara, PALETAS, paletaDoLivro, tintaSobre } from '../src/dominio/marcador.ts'
import { gerarLivros, LIVROS } from './acervo-ficticio.ts'

const livro = (id: string, autor?: string): Livro => ({ id, titulo: id, status: 'nao-lido', ...(autor ? { autores: [autor] } : {}) })

describe('prateleiras', () => {
  it('agrupa por gênero, da maior para a menor, e o resto por sobrenome', () => {
    const prateleiras = montarPrateleiras([...LIVROS, livro('x', 'Zilda Abreu Neto'), livro('y', 'Caio Ábaco')])
    expect(prateleiras.map((p) => [p.nome, p.livros.map((l) => l.id)])).toEqual([
      ['Romance', ['2', '3']],
      ['Crônica', ['1']],
      ['Autores com A', ['y', 'x']],
      ['Sem autor informado', ['4']],
    ])
  })

  it('não perde nem repete livro', () => {
    const livros = [...gerarLivros(500), ...Array.from({ length: 50 }, (_, i) => livro(`s${i}`, i % 3 ? `Pessoa ${i}` : undefined))]
    const ids = montarPrateleiras(livros).flatMap((p) => p.livros.map((l) => l.id))
    expect(ids).toHaveLength(550)
    expect(new Set(ids).size).toBe(550)
  })

  it('monta 2.000 livros em menos de 100 ms', () => {
    const livros = gerarLivros(2000).map((l, i) => (i % 2 ? l : { ...l, genero: '' }))
    montarPrateleiras(livros)
    const inicio = performance.now()
    montarPrateleiras(livros)
    expect(performance.now() - inicio).toBeLessThan(100)
  })
})

describe('quando a estante aparece', () => {
  it('só sem busca, ordem ou filtro além da situação', () => {
    expect(mostraEstante(CONSULTA_VAZIA)).toBe(true)
    expect(mostraEstante(comStatus(CONSULTA_VAZIA, 'lido'))).toBe(true)
    expect(mostraEstante({ ...CONSULTA_VAZIA, texto: 'mar' })).toBe(false)
    expect(mostraEstante({ ...CONSULTA_VAZIA, ordem: 'titulo' })).toBe(false)
    expect(mostraEstante({ ...CONSULTA_VAZIA, opcoes: { genero: ['Romance'] } })).toBe(false)
    expect(mostraEstante({ ...CONSULTA_VAZIA, faixas: { ano: { de: 1990 } } })).toBe(false)
  })

  it('trocar a situação mantém os outros filtros', () => {
    const c = { ...CONSULTA_VAZIA, texto: 'mar', opcoes: { genero: ['Romance'], status: ['lido', 'lendo'] } }
    expect(statusUnico(c)).toBeUndefined()
    expect(comStatus(c, 'lendo').opcoes).toEqual({ genero: ['Romance'], status: ['lendo'] })
    expect(comStatus(c).opcoes).toEqual({ genero: ['Romance'] })
    expect(consultaDaEstante(comStatus(c, 'lido'))).toEqual({ ...CONSULTA_VAZIA, opcoes: { status: ['lido'] } })
  })
})

describe('lombada', () => {
  it('engrossa com as páginas, sem ficar menor que o toque', () => {
    expect(medidasDaLombada({ ...LIVROS[0]!, paginas: 1 }).largura).toBeGreaterThanOrEqual(2.75)
    expect(medidasDaLombada({ ...LIVROS[0]!, paginas: 800 }).largura).toBeGreaterThan(medidasDaLombada(LIVROS[0]!).largura)
    expect(medidasDaLombada({ ...LIVROS[0]!, paginas: 90000 }).largura).toBeLessThanOrEqual(5)
  })

  it('encurta títulos longos entre palavras', () => {
    expect(tituloDaLombada('O Farol: crônicas do litoral')).toBe('O Farol')
    expect(tituloDaLombada('Uma história muito longa sobre faróis e mares distantes')).toBe('Uma história muito longa sobre faróis e…')
    expect(tituloDaLombada('a'.repeat(60))).toHaveLength(43)
  })
})

describe('cores', () => {
  it('repete as cores para a mesma pessoa autora', () => {
    expect(paletaDoLivro(LIVROS[0]!)).toBe(paletaDoLivro(LIVROS[2]!))
  })

  it('mantém o texto legível nas capas e sobre qualquer foto', () => {
    for (const p of PALETAS) expect(contraste(p.fundo, p.tinta)).toBeGreaterThanOrEqual(4.5)
    for (let r = 0; r < 256; r += 15)
      for (let g = 0; g < 256; g += 15)
        for (let b = 0; b < 256; b += 15) {
          const cor = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
          expect(contraste(cor, tintaSobre(cor))).toBeGreaterThanOrEqual(4.5)
        }
  })

  it('escolhe uma faixa que não esconde a capa', () => {
    expect(faixaPara('#e6d6ba')).toBe('#24357f')
    expect(faixaPara('#24357f')).toBe('#e6d6ba')
  })

  it('acha a cor que mais aparece, sem misturar com o resto', () => {
    const pontos = [...[200, 10, 10, 255], ...[202, 12, 12, 255], ...[0, 0, 255, 255]]
    expect(corPredominante(pontos)).toBe('#c90b0b')
    expect(corPredominante([])).toBe('#000000')
  })
})
