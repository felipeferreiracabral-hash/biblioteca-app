import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  conectar,
  definirEspera,
  descartar,
  esquecerAparelho,
  iniciar,
  lerEstado,
  registrar,
  sincronizar,
  tentarDeNovo,
} from '../src/dados/acervo.ts'
import { apagarTudo, lerFila } from '../src/dados/banco.ts'
import { paraBase64 } from '../src/dados/github.ts'
import { serializarBase, type Livro } from '../src/dominio/livro.ts'
import { aplicar, type LivroCru, type Operacao } from '../src/dominio/operacoes.ts'
import { LIVROS } from './acervo-ficticio.ts'

const ACESSO = { dono: 'pessoa-ficticia', chave: 'github_pat_ficticia' }
const NOVO: Livro = { id: 'n1', titulo: 'Coração à Deriva', status: 'nao-lido', pesquisa: { estado: 'pendente' } }

/** GitHub de mentira, com controle de versão por arquivo como o de verdade. */
let texto: string
let versao: number
let capas: Map<string, string>
let gravacoes: { caminho: string; mensagem: string }[]
let issues: { title: string; body: string }[]
let semInternet: boolean
/** Interfere antes de cada pedido. Pode devolver uma resposta no lugar da normal. */
let interferir: (metodo: string, caminho: string) => Response | undefined | void
let depoisDeGravar: () => void

const daBase64 = (b: string) => new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)))
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })
const livros = () => (JSON.parse(texto) as { livros: LivroCru[] }).livros
const mudarNoGitHub = (mudar: (l: LivroCru[]) => LivroCru[]) => {
  texto = JSON.stringify({ versao: 1, livros: mudar(livros()) })
  versao++
}

async function github(url: string, init: RequestInit): Promise<Response> {
  if (semInternet) throw new TypeError('Failed to fetch')
  expect(url).not.toContain(ACESSO.chave)
  const metodo = init.method ?? 'GET'
  const caminho = url.replace('https://api.github.com/repos/pessoa-ficticia/biblioteca-dados/', '')
  const outra = interferir(metodo, caminho)
  if (outra) return outra
  if (metodo === 'GET') {
    if (caminho === 'contents/livros.json') return json({ sha: `v${versao}` })
    if (caminho === `git/blobs/v${versao}`) return new Response(texto)
    const capa = capas.get(caminho)
    return capa ? json({ sha: 'sha-da-capa' }) : json({}, 404)
  }
  const corpo = JSON.parse(init.body as string)
  if (caminho === 'issues') {
    issues.push(corpo)
    return json({}, 201)
  }
  if (caminho === 'contents/livros.json') {
    if (corpo.sha !== `v${versao}`) return json({}, 409)
    texto = daBase64(corpo.content)
    versao++
  } else {
    if (capas.has(caminho) && corpo.sha !== 'sha-da-capa') return json({}, 422)
    capas.set(caminho, daBase64(corpo.content))
  }
  gravacoes.push({ caminho, mensagem: corpo.message })
  depoisDeGravar()
  return json({ content: { sha: `v${versao}` } })
}

const adicionar = (livro = NOVO, foto?: Blob) =>
  registrar({ tipo: 'adicionar', livroId: livro.id, titulo: livro.titulo, livro, ...(foto ? { foto } : {}) })
const editar = (livroId: string, mudancas: object, mais: object = {}) =>
  registrar({ tipo: 'editar', livroId, titulo: 'Teste', mudancas, ...mais })
const assentar = () => vi.waitFor(() => expect(lerEstado().sincronizando).toBe(false))
const tudoEnviado = () =>
  vi.waitFor(() => {
    expect(lerEstado().fila).toEqual([])
    expect(lerEstado().sincronizando).toBe(false)
  })

beforeEach(async () => {
  vi.stubGlobal('fetch', github)
  definirEspera(0)
  semInternet = false
  interferir = () => undefined
  depoisDeGravar = () => undefined
  texto = serializarBase({ versao: 1, livros: LIVROS })
  versao = 1
  capas = new Map()
  gravacoes = []
  issues = []
  await esquecerAparelho()
  await apagarTudo()
  await conectar(ACESSO)
})

describe('gravação', () => {
  it('cadastra, preserva acentos, mantém a ordem e abre a issue depois do commit', async () => {
    await adicionar()
    expect(lerEstado().porId.get('n1')!.titulo).toBe('Coração à Deriva')
    expect(lerEstado().salva).toBeUndefined()
    await tudoEnviado()
    expect(texto).toBe(serializarBase({ versao: 1, livros: [...LIVROS, NOVO] }))
    expect(gravacoes).toEqual([{ caminho: 'contents/livros.json', mensagem: 'Adiciona: Coração à Deriva' }])
    await vi.waitFor(() => expect(issues).toEqual([{ title: 'Completar: Coração à Deriva', body: expect.stringContaining('n1') }]))
    expect(lerEstado().salva).toMatchObject({ livroId: 'n1' })
  })

  it('converte para Base64 passando por UTF-8, mesmo em texto grande', () => {
    const original = 'Ação, coração e 日本 — “aspas” 📚'.repeat(5000)
    expect(daBase64(paraBase64(new TextEncoder().encode(original)))).toBe(original)
  })

  it('falha ao abrir a issue não vira erro de cadastro', async () => {
    interferir = (m, c) => (m === 'POST' && c === 'issues' ? json({}, 403) : undefined)
    await adicionar()
    await tudoEnviado()
    expect(lerEstado().erro).toBeUndefined()
    expect(lerEstado().salva).toMatchObject({ livroId: 'n1' })
  })

  it('edita só os campos mudados e preserva o que o aplicativo não conhece', async () => {
    mudarNoGitHub((ls) => ls.map((l) => (l.id === '1' ? { ...l, campoNovo: { a: [1] }, isbn: 9780000000002, fontes: { editora: 'https://x.org', ano: 'https://y.org' } } : l)))
    texto = JSON.stringify({ ...JSON.parse(texto), extra: 'da base' })
    await editar('1', { editora: 'Outra', nota: null })
    await tudoEnviado()
    const { nota: _, ...resto } = LIVROS[0]!
    expect(livros().find((l) => l.id === '1')).toEqual({
      ...resto, isbn: 9780000000002, editora: 'Outra', campoNovo: { a: [1] }, fontes: { ano: 'https://y.org' },
    })
    expect(JSON.parse(texto).extra).toBe('da base')
  })

  it('exclui o livro e nada mais', async () => {
    await registrar({ tipo: 'remover', livroId: '2', titulo: 'Água de Outono' })
    expect(lerEstado().porId.has('2')).toBe(false)
    await tudoEnviado()
    expect(livros().map((l) => l.id)).toEqual(['1', '3', '4'])
    expect(gravacoes[0]!.mensagem).toBe('Remove: Água de Outono')
  })

  it('envia a foto antes da base, e não a reenvia se só a base falhou', async () => {
    let falhas = 1
    interferir = (m, c) => (m === 'PUT' && c === 'contents/livros.json' && falhas-- > 0 ? json({}, 500) : undefined)
    await adicionar({ ...NOVO, capa: 'capas/n1.jpg' }, new Blob(['imagem']))
    await assentar()
    expect(gravacoes.map((g) => g.caminho)).toEqual(['contents/capas/n1.jpg'])
    expect(lerEstado().fila).toHaveLength(1)
    await sincronizar()
    await tudoEnviado()
    expect(gravacoes.map((g) => g.caminho)).toEqual(['contents/capas/n1.jpg', 'contents/livros.json'])
    expect(capas.get('contents/capas/n1.jpg')).toBe('imagem')
  })

  it('troca uma foto que já existe', async () => {
    capas.set('contents/capas/1.jpg', 'velha')
    await editar('1', { capa: 'capas/1.jpg' }, { foto: new Blob(['nova']) })
    await tudoEnviado()
    expect(capas.get('contents/capas/1.jpg')).toBe('nova')
  })
})

describe('conflito', () => {
  it('relê a base e reaplica só a operação, sem desfazer a mudança de fora', async () => {
    let vezes = 0
    interferir = (m, c) => {
      if (m !== 'PUT' || c !== 'contents/livros.json' || vezes++) return
      mudarNoGitHub((ls) => [...ls.map((l) => (l.id === '1' ? { ...l, genero: 'Ensaio' } : l)), { id: 'fora', titulo: 'De fora' }])
    }
    await editar('1', { status: 'lendo' })
    await tudoEnviado()
    expect(vezes).toBe(2)
    expect(livros().find((l) => l.id === '1')).toMatchObject({ genero: 'Ensaio', status: 'lendo' })
    expect(livros().some((l) => l.id === 'fora')).toBe(true)
    expect(lerEstado().porId.has('fora')).toBe(true)
  })

  it('conflito que não passa deixa a operação na fila', async () => {
    interferir = (m) => (m === 'PUT' ? json({}, 409) : undefined)
    await editar('1', { status: 'lendo' })
    await assentar()
    expect(lerEstado().erro!.tipo).toBe('conflito')
    expect(await lerFila()).toHaveLength(1)
  })

  it('resposta perdida depois de gravar não duplica o livro', async () => {
    depoisDeGravar = () => {
      depoisDeGravar = () => undefined
      throw new TypeError('Failed to fetch')
    }
    await adicionar()
    await assentar()
    expect(lerEstado().fila).toHaveLength(1)
    await sincronizar()
    await tudoEnviado()
    expect(livros().filter((l) => l.id === 'n1')).toHaveLength(1)
    expect(gravacoes).toHaveLength(1)
    await vi.waitFor(() => expect(issues).toHaveLength(1))
  })
})

describe('sem internet', () => {
  it('guarda na ordem, sobrevive ao fechamento e envia quando a conexão volta', async () => {
    semInternet = true
    await adicionar()
    await editar('n1', { status: 'lendo' })
    await editar('1', { status: 'nao-lido' })
    await assentar()
    expect(lerEstado()).toMatchObject({ erro: { tipo: 'sem-internet' }, salva: undefined })
    await iniciar()
    expect(lerEstado().fila).toHaveLength(3)
    expect(lerEstado().porId.get('n1')!.status).toBe('lendo')
    semInternet = false
    await sincronizar()
    await tudoEnviado()
    expect(gravacoes).toHaveLength(3)
    expect(livros().find((l) => l.id === 'n1')!.status).toBe('lendo')
    expect(livros().find((l) => l.id === '1')!.status).toBe('nao-lido')
    expect(await lerFila()).toEqual([])
  })

  it.each([[401, 'chave'], [403, 'permissao'], [500, 'servidor'], [429, 'limite']])(
    'resposta %i mantém a alteração na fila e a consulta funcionando',
    async (status, tipo) => {
      interferir = (m) => (m === 'PUT' ? json({}, status) : undefined)
      await editar('1', { status: 'lendo' })
      await assentar()
      expect(lerEstado().erro!.tipo).toBe(tipo)
      expect(await lerFila()).toHaveLength(1)
      expect(lerEstado().porId.get('1')!.status).toBe('lendo')
    },
  )

  it('a alteração impossível para sozinha, sem prender nem ser descartada', async () => {
    mudarNoGitHub((ls) => ls.filter((l) => l.id !== '2'))
    await editar('2', { status: 'lido' })
    await editar('3', { status: 'lido' })
    await assentar()
    await vi.waitFor(() => expect(livros().find((l) => l.id === '3')!.status).toBe('lido'))
    await assentar()
    expect(lerEstado().fila).toMatchObject([{ livroId: '2', erro: expect.stringContaining('removido') }])
    await tentarDeNovo()
    await vi.waitFor(async () => expect((await lerFila())[0]!.erro).toBeDefined())
    await assentar()
    await descartar(lerEstado().fila[0]!)
    expect(await lerFila()).toEqual([])
  })

  it('descartar um cadastro leva junto as edições dele', async () => {
    semInternet = true
    await adicionar()
    await editar('n1', { status: 'lendo' })
    await assentar()
    await descartar(lerEstado().fila[0]!)
    expect(lerEstado().fila).toEqual([])
    expect(lerEstado().porId.has('n1')).toBe(false)
  })

  it('não grava na base de outra pessoa o que ficou pendente', async () => {
    semInternet = true
    await adicionar()
    await assentar()
    semInternet = false
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => github(url.replace('/outra/', '/pessoa-ficticia/'), init))
    await conectar({ ...ACESSO, dono: 'outra' })
    await sincronizar()
    expect(lerEstado().fila).toEqual([])
    expect(gravacoes).toEqual([])
    expect(await lerFila()).toHaveLength(1)
    await conectar(ACESSO)
    await tudoEnviado()
    expect(gravacoes).toHaveLength(1)
  })
})

/** O GitHub devolve a versão anterior na primeira leitura depois de cada gravação. */
function atrasarLeituras() {
  let antes = { texto, versao }
  let atrasar = false
  interferir = (m, c) => {
    if (m === 'PUT') antes = { texto, versao }
    else if (c === 'contents/livros.json' && atrasar) {
      atrasar = false
      return json({ sha: `v${antes.versao}` })
    } else if (c === `git/blobs/v${antes.versao}`) return new Response(antes.texto)
  }
  depoisDeGravar = () => void (atrasar = true)
}

describe('leitura atrasada do GitHub', () => {
  const comFila = async (registrarTudo: () => Promise<void>) => {
    semInternet = true
    await registrarTudo()
    await assentar()
    semInternet = false
    atrasarLeituras()
    await sincronizar()
    await tudoEnviado()
  }
  it('não faz a volta ao valor antigo parecer já gravada', async () => {
    const original = livros().find((l) => l.id === '1')!.status
    await comFila(async () => {
      await editar('1', { status: 'lendo' })
      await editar('1', { status: original })
    })
    expect(livros().find((l) => l.id === '1')!.status).toBe(original)
    expect(gravacoes).toHaveLength(2)
  })
  it('não perde a exclusão nem a edição de um livro recém-cadastrado', async () => {
    await comFila(async () => {
      await adicionar()
      await editar('n1', { status: 'lendo' })
      await adicionar({ ...NOVO, id: 'n2' })
      await registrar({ tipo: 'remover', livroId: 'n2', titulo: 'x' })
    })
    expect(livros().find((l) => l.id === 'n1')!.status).toBe('lendo')
    expect(livros().some((l) => l.id === 'n2')).toBe(false)
    // Não pede pesquisa de um livro que já vai ser excluído.
    await vi.waitFor(() => expect(issues).toHaveLength(1))
  })
})

describe('descartar e esquecer durante o envio', () => {
  it('avisa quando a alteração já foi enviada, e não a traz de volta', async () => {
    semInternet = true
    await adicionar({ ...NOVO, capa: 'capas/n1.jpg' }, new Blob(['i']))
    await assentar()
    const op = lerEstado().fila[0]!
    semInternet = false
    const envio = sincronizar()
    await expect(descartar(op)).rejects.toThrow('já tinha sido enviada')
    await envio
    expect(await lerFila()).toEqual([])
    expect(livros().some((l) => l.id === 'n1')).toBe(true)
  })
  it('esquecer termina mesmo com outra aba segurando o envio', async () => {
    const presa = (_: string, { signal }: { signal: AbortSignal }) =>
      new Promise((__, recusar) => {
        if (signal.aborted) recusar(signal.reason)
        signal.addEventListener('abort', () => recusar(signal.reason))
      })
    vi.stubGlobal('navigator', { locks: { request: presa } })
    void sincronizar()
    await esquecerAparelho()
    vi.unstubAllGlobals()
    expect(lerEstado().fase).toBe('sem-acesso')
  })
})

describe('aplicar', () => {
  it('corrigir um campo encerra as dúvidas sobre ele, e só elas', () => {
    const livro = { id: '1', titulo: 'A', editora: 'X', revisar: ['editora com grafia incerta', 'ano sugerido, conferir', 'título parece anúncio'] }
    const editarCampo = (mudancas: object) => aplicar([livro], op({ mudancas }))![0]!.revisar
    expect(editarCampo({ editora: 'Y' })).toEqual(['ano sugerido, conferir', 'título parece anúncio'])
    expect(editarCampo({ ano: 1990 })).toEqual(['editora com grafia incerta', 'título parece anúncio'])
    expect(editarCampo({ status: 'lido' })).toEqual(livro.revisar)
  })

  const op = (parte: object) => ({ tipo: 'editar', id: 'x', dono: 'd', livroId: '1', titulo: 't', mudancas: {}, ...parte }) as Operacao
  const base = [{ id: '1', titulo: 'A', revisar: ['a', 'b'], pesquisa: { estado: 'concluida', data: '2026-01-01', naoEncontrados: ['ano'] } }]

  it('repetir a operação não muda nada', () => {
    for (const o of [op({ mudancas: { ano: 1999 }, conferidas: ['a'], pesquisar: true }), op({ tipo: 'remover' }), op({ tipo: 'adicionar', livroId: '9', livro: { id: '9', titulo: 'N' } })]) {
      const uma = aplicar(base, o)!
      expect(uma).not.toBe(base)
      expect(aplicar(uma, o)).toBe(uma)
    }
  })

  it('tira só a dúvida conferida e volta a pesquisa para pendente', () => {
    expect(aplicar(base, op({ conferidas: ['a'] }))![0]).toMatchObject({ revisar: ['b'] })
    expect(aplicar(base, op({ conferidas: ['a', 'b'] }))![0]).not.toHaveProperty('revisar')
    expect(aplicar(base, op({ pesquisar: true }))![0]!.pesquisa).toEqual({ estado: 'pendente' })
  })
})
