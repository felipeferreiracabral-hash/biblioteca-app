import { livroParaConsulta } from '../dominio/leitura.ts'
import type { Base, Livro } from '../dominio/livro.ts'
import type { Acesso } from './banco.ts'

const API = 'https://api.github.com'
export const REPOSITORIO = 'biblioteca-dados'

export type TipoDeErro = 'chave' | 'permissao' | 'nao-encontrado' | 'limite' | 'sem-internet' | 'servidor' | 'base'

/** Falha com motivo conhecido. A mensagem é mostrada à pessoa e nunca contém a chave. */
export class ErroDeAcesso extends Error {
  tipo: TipoDeErro
  constructor(tipo: TipoDeErro, mensagem: string) {
    super(mensagem)
    this.tipo = tipo
  }
}

export const donoValido = (dono: string) => /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(dono)

async function buscar(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (erro) {
    if (init.signal?.aborted) throw erro
    throw new ErroDeAcesso('sem-internet', 'Não foi possível falar com o GitHub. Confira a internet e tente de novo.')
  }
}

async function pedir(acesso: Acesso, caminho: string, tipo: string, sinal?: AbortSignal, etag?: string) {
  const url = `${API}/repos/${encodeURIComponent(acesso.dono)}/${REPOSITORIO}/${caminho}`
  const cabecalhos = { Accept: tipo, Authorization: `Bearer ${acesso.chave}` }
  const init: RequestInit = { cache: 'no-store', headers: cabecalhos, ...(sinal ? { signal: sinal } : {}) }
  let resposta: Response
  if (etag) {
    try {
      resposta = await buscar(url, { ...init, headers: { ...cabecalhos, 'If-None-Match': etag } })
    } catch (erro) {
      if (sinal?.aborted) throw erro
      // Se um navegador barrar o cabeçalho extra, o pedido simples ainda funciona.
      resposta = await buscar(url, init)
    }
  } else resposta = await buscar(url, init)
  if (resposta.ok || resposta.status === 304) return resposta
  throw erroDaResposta(resposta)
}

function erroDaResposta(r: Response): ErroDeAcesso {
  if (r.status === 401) return new ErroDeAcesso('chave', 'O GitHub não aceitou a chave de acesso. Ela pode ter vencido.')
  if (r.status === 429 || (r.status === 403 && (r.headers.get('X-RateLimit-Remaining') === '0' || r.headers.has('Retry-After'))))
    return new ErroDeAcesso('limite', 'O GitHub limitou os pedidos por enquanto. Tente de novo em uma hora.')
  if (r.status === 403)
    return new ErroDeAcesso('permissao', 'A chave não tem permissão para ler os livros. Confira a permissão Contents.')
  if (r.status === 404)
    return new ErroDeAcesso(
      'nao-encontrado',
      `Os livros não foram encontrados. Confira o usuário e se a chave dá acesso ao repositório ${REPOSITORIO}.`,
    )
  return new ErroDeAcesso('servidor', `O GitHub respondeu com erro (${r.status}). Tente de novo mais tarde.`)
}

function lerBase(texto: string): Livro[] {
  let base: Partial<Base> | null
  try {
    base = JSON.parse(texto) as Partial<Base> | null
  } catch {
    throw new ErroDeAcesso('base', 'O arquivo livros.json está com erro e não pôde ser lido.')
  }
  if (typeof base?.versao === 'number' && base.versao > 1)
    throw new ErroDeAcesso('base', 'A base usa um formato mais novo. Feche e abra o aplicativo para atualizá-lo.')
  if (base?.versao !== 1 || !Array.isArray(base.livros))
    throw new ErroDeAcesso('base', 'O arquivo livros.json não está no formato esperado.')
  const ruim = base.livros.findIndex((l) => !l || typeof l.id !== 'string' || typeof l.titulo !== 'string')
  if (ruim >= 0) throw new ErroDeAcesso('base', `O livro número ${ruim + 1} de livros.json está sem id ou título.`)
  return base.livros.map((l) => livroParaConsulta({ ...l }))
}

export interface BaseBaixada {
  livros: Livro[]
  sha: string
  etag?: string
}

/** Devolve `null` quando a cópia conhecida ainda é a atual. */
export async function baixarBase(
  acesso: Acesso,
  conhecida?: { sha: string; etag?: string },
  sinal?: AbortSignal,
): Promise<BaseBaixada | null> {
  const arquivo = await pedir(
    acesso,
    'contents/livros.json',
    'application/vnd.github.object+json',
    sinal,
    conhecida?.etag,
  )
  if (arquivo.status === 304) return null
  const { sha } = (await corpo(() => arquivo.json(), sinal)) as { sha?: string }
  if (!sha) throw new ErroDeAcesso('base', 'O GitHub não informou a versão de livros.json.')
  if (sha === conhecida?.sha) return null
  // O conteúdo vem pelo sha: assim os dois correspondem sempre, e não há o limite de 1 MB.
  const conteudo = await pedir(acesso, `git/blobs/${sha}`, 'application/vnd.github.raw+json', sinal)
  const etag = arquivo.headers.get('ETag')
  return { livros: lerBase(await corpo(() => conteudo.text(), sinal)), sha, ...(etag ? { etag } : {}) }
}

/** A conexão também pode cair no meio do download. */
async function corpo<T>(ler: () => Promise<T>, sinal?: AbortSignal): Promise<T> {
  try {
    return await ler()
  } catch (erro) {
    if (sinal?.aborted) throw erro
    throw new ErroDeAcesso('sem-internet', 'A conexão caiu durante o download. Tente de novo.')
  }
}

/** Devolve `null` se a imagem não existe no repositório. */
export async function baixarCapa(acesso: Acesso, caminho: string, sinal?: AbortSignal): Promise<Blob | null> {
  if (!/^capas\/[^/]+$/.test(caminho)) return null
  const endereco = caminho.split('/').map(encodeURIComponent).join('/')
  try {
    const r = await pedir(acesso, `contents/${endereco}`, 'application/vnd.github.raw+json', sinal)
    const dados = await corpo(() => r.arrayBuffer(), sinal)
    return new Blob([dados], { type: tipoDaImagem(caminho) })
  } catch (erro) {
    if (erro instanceof ErroDeAcesso && erro.tipo === 'nao-encontrado') return null
    throw erro
  }
}

const tipoDaImagem = (caminho: string) =>
  /\.png$/i.test(caminho) ? 'image/png' : /\.webp$/i.test(caminho) ? 'image/webp' : 'image/jpeg'
