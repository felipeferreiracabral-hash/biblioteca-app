import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { conectar, definirEspera, esquecerAparelho, lerEstado, registrar, sincronizar } from '../src/dados/acervo.ts'
import { apagarTudo } from '../src/dados/banco.ts'
import { serializarBase } from '../src/dominio/livro.ts'
import type { MudancaPessoal } from '../src/dominio/pessoal.ts'
import { LIVROS } from './acervo-ficticio.ts'

/** GitHub de mentira com vários arquivos. Sem sha, recusa gravar por cima, como o de verdade. */
let arquivos: Map<string, { texto: string; v: number }>
let mensagens: string[]
let foraDoAr: boolean
let antesDeGravar: () => void
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })
const pessoal = () => JSON.parse(arquivos.get('pessoal.json')!.texto) as Record<string, { id: string }[]>
const por = (caminho: string, texto: string) => arquivos.set(caminho, { texto, v: (arquivos.get(caminho)?.v ?? 0) + 1 })

async function github(url: string, init: RequestInit): Promise<Response> {
  if (foraDoAr) throw new TypeError('Failed to fetch')
  const caminho = url.split('biblioteca-dados/')[1]!
  if ((init.method ?? 'GET') === 'GET') {
    if (caminho.startsWith('git/blobs/')) {
      const [nome, v] = caminho.slice(10).split('@')
      const a = arquivos.get(nome!)
      return a && String(a.v) === v ? new Response(a.texto) : json({}, 404)
    }
    const nome = caminho.replace('contents/', '')
    const a = arquivos.get(nome)
    return a ? json({ sha: `${nome}@${a.v}` }) : json({}, 404)
  }
  antesDeGravar()
  const nome = caminho.replace('contents/', '')
  const corpo = JSON.parse(init.body as string) as { sha?: string; content: string; message: string }
  const a = arquivos.get(nome)
  if (a && !corpo.sha) return json({}, 422)
  if (corpo.sha !== (a && `${nome}@${a.v}`)) return json({}, 409)
  por(nome, new TextDecoder().decode(Uint8Array.from(atob(corpo.content), (c) => c.charCodeAt(0))))
  mensagens.push(corpo.message)
  return json({ content: { sha: `${nome}@${arquivos.get(nome)!.v}` } })
}

const mudar = (m: MudancaPessoal, livroId = 'pessoal:x') => registrar({ tipo: 'pessoal', livroId, titulo: 'Coração', pessoal: m })
const enviado = () => vi.waitFor(() => expect([lerEstado().fila, lerEstado().sincronizando]).toEqual([[], false]))

beforeEach(async () => {
  vi.stubGlobal('fetch', github)
  definirEspera(0)
  foraDoAr = false
  antesDeGravar = () => undefined
  mensagens = []
  arquivos = new Map()
  por('livros.json', serializarBase({ versao: 1, livros: LIVROS }))
  await esquecerAparelho()
  await apagarTudo()
  await conectar({ dono: 'pessoa-ficticia', chave: 'github_pat_ficticia' })
})

it('cria o arquivo na primeira gravação, com acentos, e não toca nos livros', async () => {
  const antes = arquivos.get('livros.json')
  await mudar({ desejos: { d: { titulo: 'Coração à Deriva' } } })
  expect(lerEstado().pessoal.desejos).toEqual([{ id: 'd', titulo: 'Coração à Deriva' }])
  await enviado()
  expect(pessoal()).toEqual({ versao: 1, desejos: [{ id: 'd', titulo: 'Coração à Deriva' }] })
  expect(mensagens).toEqual(['Atualiza: Coração'])
  expect(arquivos.get('livros.json')).toBe(antes)
})

it('mantém o que outro aparelho criou no mesmo instante', async () => {
  antesDeGravar = () => {
    antesDeGravar = () => undefined
    por('pessoal.json', JSON.stringify({ versao: 1, planos: [{ id: 'p', nome: 'Do outro' }] }))
  }
  await mudar({ metas: { 2027: { livros: 12 } } })
  await enviado()
  expect(pessoal()).toMatchObject({ planos: [{ id: 'p' }], metas: [{ id: '2027', livros: 12 }] })
  expect(lerEstado().pessoal.planos).toEqual([{ id: 'p', nome: 'Do outro' }])
})

it('espera na fila sem internet e envia depois', async () => {
  foraDoAr = true
  await mudar({ metas: { 2027: { livros: 12 } } })
  await vi.waitFor(() => expect(lerEstado().sincronizando).toBe(false))
  expect(lerEstado().fila).toHaveLength(1)
  expect(lerEstado().pessoal.metas).toHaveLength(1)
  foraDoAr = false
  await sincronizar()
  await enviado()
  expect(pessoal().metas).toEqual([{ id: '2027', livros: 12 }])
})

it('não grava por cima de arquivo ilegível nem prende os livros', async () => {
  por('pessoal.json', 'isto não é json')
  await mudar({ metas: { 2027: { livros: 12 } } })
  await registrar({ tipo: 'editar', livroId: '1', titulo: 'Farol', mudancas: { nota: 3 } })
  await vi.waitFor(() => {
    expect(lerEstado().fila).toHaveLength(1)
    expect(lerEstado().fila[0]!.erro).toBeTruthy()
    expect(mensagens).toEqual(['Edita: Farol'])
  })
  expect(arquivos.get('pessoal.json')!.texto).toBe('isto não é json')
})

it('traz o que mudou em outro aparelho e some ao esquecer este', async () => {
  por('pessoal.json', JSON.stringify({ versao: 1, metas: [{ id: '2027', livros: 9 }] }))
  await sincronizar()
  expect(lerEstado().pessoal.metas).toEqual([{ id: '2027', livros: 9 }])
  await esquecerAparelho()
  expect(lerEstado().pessoal.metas).toEqual([])
})
