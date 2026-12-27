import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { conectar, esquecerAparelho, iniciar, lerEstado, sincronizar } from '../src/dados/acervo.ts'
import { apagarTudo, gravar, ler } from '../src/dados/banco.ts'
import { baixarBase, baixarCapa, donoValido } from '../src/dados/github.ts'
import { serializarBase } from '../src/dominio/livro.ts'
import { LIVROS } from './acervo-ficticio.ts'

const ACESSO = { dono: 'pessoa-ficticia', chave: 'github_pat_ficticia' }

/** GitHub de mentira. `null` simula falta de internet. */
let github: { sha: string; texto: string; status: number } | null
let pedidos: { url: string; init: RequestInit }[]

const responder = async (url: string, init: RequestInit) => {
  pedidos.push({ url, init })
  if (!github) throw new TypeError('Failed to fetch')
  if (github.status !== 200) return new Response('{}', { status: github.status })
  const cabecalhos = init.headers as Record<string, string>
  if (url.endsWith('/contents/livros.json')) {
    const etag = `"${github.sha}"`
    if (cabecalhos['If-None-Match'] === etag) return new Response(null, { status: 304 })
    // Acima de 1 MB o GitHub devolve o conteúdo vazio neste endereço.
    return new Response(JSON.stringify({ sha: github.sha, content: '' }), { headers: { ETag: etag } })
  }
  if (url.endsWith(`/git/blobs/${github.sha}`)) return new Response(new TextEncoder().encode(github.texto))
  return new Response('{}', { status: 404 })
}

const publicar = (sha: string, livros = LIVROS) => (github = { sha, texto: serializarBase({ versao: 1, livros }), status: 200 })

beforeEach(async () => {
  pedidos = []
  publicar('a1')
  vi.stubGlobal('fetch', responder)
  await esquecerAparelho()
  await apagarTudo()
  pedidos = []
})

describe('leitura da base', () => {
  it('pede o sha e depois o conteúdo pelo sha, preservando acentos', async () => {
    const base = await baixarBase(ACESSO)
    expect(base).toMatchObject({ sha: 'a1', etag: '"a1"' })
    expect(base!.livros[0]!.titulo).toBe('O Farol Imaginário')
    expect(pedidos.map((p) => p.url)).toEqual([
      'https://api.github.com/repos/pessoa-ficticia/biblioteca-dados/contents/livros.json',
      'https://api.github.com/repos/pessoa-ficticia/biblioteca-dados/git/blobs/a1',
    ])
    for (const p of pedidos) {
      expect(p.init.cache).toBe('no-store')
      expect(p.url).not.toContain(ACESSO.chave)
    }
  })

  it('não baixa de novo o que não mudou', async () => {
    expect(await baixarBase(ACESSO, { sha: 'a1', etag: '"a1"' })).toBeNull()
    expect(await baixarBase(ACESSO, { sha: 'a1' })).toBeNull()
    expect(pedidos).toHaveLength(2)
  })

  it('segue sem o cabeçalho extra se o navegador o barrar', async () => {
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if ('If-None-Match' in (init.headers as object)) throw new TypeError('CORS')
      return responder(url, init)
    })
    publicar('b2')
    expect((await baixarBase(ACESSO, { sha: 'a1', etag: '"a1"' }))!.sha).toBe('b2')
  })

  it.each([
    [401, 'chave'],
    [403, 'permissao'],
    [404, 'nao-encontrado'],
    [429, 'limite'],
    [500, 'servidor'],
  ])('explica a resposta %i', async (status, tipo) => {
    github!.status = status
    await expect(baixarBase(ACESSO)).rejects.toMatchObject({ tipo })
  })

  it('recusa base estragada ou de formato desconhecido', async () => {
    for (const texto of ['{', 'null', '{"versao":2,"livros":[]}', '{"versao":1}', '{"versao":1,"livros":[{"id":"1"}]}']) {
      github!.texto = texto
      await expect(baixarBase(ACESSO)).rejects.toMatchObject({ tipo: 'base' })
    }
  })

  it('reconhece o limite de pedidos na resposta 403', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 403, headers: { 'X-RateLimit-Remaining': '0' } }))
    await expect(baixarBase(ACESSO)).rejects.toMatchObject({ tipo: 'limite' })
  })

  it('conserta ou ignora campo com tipo errado sem perder o livro', async () => {
    const estranho = {
      id: '9', titulo: 'Ponte', isbn: 9780000000002, ano: '1999', paginas: 'muitas', autores: 'Ana Exemplo',
      revisar: 'conferir', assuntos: [null, 'Mar'], editora: null, fontes: { ano: 1, isbn: 'x' }, pesquisa: 'pendente', novo: { a: 1 },
    }
    github!.texto = JSON.stringify({ versao: 1, livros: [estranho] })
    expect((await baixarBase(ACESSO))!.livros).toEqual([
      {
        id: '9', titulo: 'Ponte', isbn: '9780000000002', ano: 1999, autores: ['Ana Exemplo'],
        revisar: ['conferir'], assuntos: ['Mar'], fontes: { isbn: 'x' }, status: 'nao-lido', novo: { a: 1 },
      },
    ])
  })

  it('só aceita usuário e caminho de capa com formato esperado', async () => {
    expect(donoValido('pessoa-1')).toBe(true)
    expect(donoValido('../outro')).toBe(false)
    expect(await baixarCapa(ACESSO, 'capas/../livros.json')).toBeNull()
    expect(pedidos).toHaveLength(0)
  })
})

describe('cópia no aparelho', () => {
  it('guarda a chave e os livros só depois de a chave funcionar', async () => {
    github!.status = 401
    await expect(conectar(ACESSO)).rejects.toMatchObject({ tipo: 'chave' })
    expect(await ler('geral', 'acesso')).toBeUndefined()
    github!.status = 200
    await conectar(ACESSO)
    expect(await ler('geral', 'acesso')).toEqual(ACESSO)
    expect((await ler('geral', 'copia'))!.livros).toHaveLength(4)
    expect(lerEstado()).toMatchObject({ fase: 'pronto', dono: 'pessoa-ficticia' })
  })

  it('abre sem internet com a cópia guardada', async () => {
    await conectar(ACESSO)
    github = null
    await iniciar()
    expect(lerEstado().indice).toHaveLength(4)
    expect(lerEstado().erro!.tipo).toBe('sem-internet')
  })

  it('mantém a consulta quando a chave vence ou a base nova está estragada', async () => {
    await conectar(ACESSO)
    github!.status = 401
    await sincronizar()
    expect(lerEstado().erro!.tipo).toBe('chave')
    github = { sha: 'c3', texto: '{', status: 200 }
    await sincronizar()
    expect(lerEstado().erro!.tipo).toBe('base')
    expect(lerEstado().indice).toHaveLength(4)
    expect((await ler('geral', 'copia'))!.sha).toBe('a1')
    publicar('d4', LIVROS.slice(0, 2))
    await sincronizar()
    expect(lerEstado().erro).toBeUndefined()
    expect(lerEstado().indice).toHaveLength(2)
  })

  it('esquecer apaga tudo e cancela a atualização em andamento', async () => {
    await conectar(ACESSO)
    await gravar('capas', 'capas/1.jpg', { imagem: new Blob(['x']), baixadaEm: 1 })
    publicar('e5')
    const atualizacao = sincronizar()
    await esquecerAparelho()
    await atualizacao
    expect(await ler('geral', 'acesso')).toBeUndefined()
    expect(await ler('geral', 'copia')).toBeUndefined()
    expect(await ler('capas', 'capas/1.jpg')).toBeUndefined()
    expect(lerEstado()).toMatchObject({ fase: 'sem-acesso', dono: '' })
    expect(lerEstado().indice).toHaveLength(0)
  })

  it('esquecer cancela uma troca de chave em andamento', async () => {
    await conectar(ACESSO)
    let soltar = () => {}
    const espera = new Promise<void>((r) => (soltar = r))
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      await espera
      return responder(url, init)
    })
    const troca = conectar({ ...ACESSO, chave: 'github_pat_nova' }).catch(() => 'cancelada')
    const apagar = esquecerAparelho()
    soltar()
    await apagar
    expect(await troca).toBe('cancelada')
    expect(await ler('geral', 'acesso')).toBeUndefined()
    expect(await ler('geral', 'copia')).toBeUndefined()
    expect(lerEstado().fase).toBe('sem-acesso')
  })

  it('trocar de usuário apaga as capas do anterior', async () => {
    await conectar(ACESSO)
    await gravar('capas', 'capas/1.jpg', { imagem: new Blob(['x']), baixadaEm: 1 })
    await conectar({ ...ACESSO, chave: 'github_pat_nova' })
    expect(await ler('capas', 'capas/1.jpg')).toBeDefined()
    await conectar({ ...ACESSO, dono: 'outra-pessoa' })
    expect(await ler('capas', 'capas/1.jpg')).toBeUndefined()
  })

  it('abre e se recupera mesmo com a cópia do aparelho ilegível', async () => {
    await conectar(ACESSO)
    await gravar('geral', 'copia', { livros: [{ id: '1' }] as never, sha: 'velho', conferidaEm: 1 })
    await iniciar()
    expect(lerEstado()).toMatchObject({ fase: 'pronto', erro: undefined })
    expect(lerEstado().indice).toHaveLength(4)
  })

  it('não regrava os livros se outra aba esqueceu o aparelho', async () => {
    await conectar(ACESSO)
    await apagarTudo()
    publicar('f6')
    await sincronizar()
    expect(await ler('geral', 'copia')).toBeUndefined()
    expect(lerEstado().fase).toBe('sem-acesso')
  })
})
