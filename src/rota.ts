import { useSyncExternalStore } from 'react'
import { escreverConsulta, type Consulta } from './dominio/filtros.ts'

export interface Rota {
  caminho: string
  parametros: URLSearchParams
}

interface EstadoDaEntrada {
  /** Aberta por dentro do aplicativo: dá para voltar sem sair dele. */
  interna?: boolean
  /** Criada ao começar uma busca. Reaproveitada para não encher o histórico. */
  busca?: boolean
}

const interpretar = (hash: string): Rota => {
  const [caminho = '', consulta = ''] = hash.replace(/^#/, '').split(/\?(.*)/s)
  return { caminho: caminho || '/', parametros: new URLSearchParams(consulta) }
}

let atual = interpretar(typeof location === 'undefined' ? '' : location.hash)
let voltou = false
let pendente: { hash: string; relogio: ReturnType<typeof setTimeout> } | undefined
const ouvintes = new Set<() => void>()

const estadoDaEntrada = () => (history.state ?? {}) as EstadoDaEntrada

function publicar(hash: string, porVoltar: boolean) {
  atual = interpretar(hash)
  voltou = porVoltar
  for (const avisar of ouvintes) avisar()
}

function gravarPendente() {
  if (!pendente) return
  clearTimeout(pendente.relogio)
  history.replaceState(history.state, '', pendente.hash)
  pendente = undefined
}

export function ouvirNavegador(): void {
  history.scrollRestoration = 'manual'
  addEventListener('popstate', () => {
    clearTimeout(pendente?.relogio)
    pendente = undefined
    publicar(location.hash, true)
  })
  addEventListener('pagehide', gravarPendente)
}

export function abrir(hash: string, estado: EstadoDaEntrada = {}): void {
  gravarPendente()
  history.pushState({ interna: true, ...estado } satisfies EstadoDaEntrada, '', hash)
  publicar(hash, false)
}

/** `adiar` junta mudanças seguidas: navegadores limitam gravações no histórico. */
export function substituir(hash: string, adiar = false): void {
  clearTimeout(pendente?.relogio)
  pendente = { hash, relogio: setTimeout(gravarPendente, 300) }
  if (!adiar) gravarPendente()
  publicar(hash, false)
}

export function voltar(): void {
  gravarPendente()
  if (estadoDaEntrada().interna) history.back()
  else substituir('#/')
}

/** Verdadeiro se a tela atual foi aberta pelo botão voltar. */
export const veioDoVoltar = () => voltou

export const enderecoDoAcervo = (c: Consulta) => {
  const p = escreverConsulta(c)
  return p ? `#/?${p}` : '#/'
}
export const enderecoDosFiltros = (c: Consulta) => {
  const p = escreverConsulta(c)
  return p ? `#/filtros?${p}` : '#/filtros'
}
export const ENDERECO_DO_NOVO = '#/novo'
export const enderecoDeEdicao = (id: string) => `#/livro/${encodeURIComponent(id)}/editar`
export const ENDERECO_DO_DIARIO = '#/diario'
export const enderecoDaAnotacao = (livroId: string, id?: string) =>
  `#/livro/${encodeURIComponent(livroId)}/anotacao${id ? `/${encodeURIComponent(id)}` : ''}`
export const enderecoDoCartao = (livroId: string, id: string) => `${enderecoDaAnotacao(livroId, id)}/cartao`
export const ENDERECOS = {
  menu: '#/menu',
  retrato: '#/retrato',
  proxima: '#/proxima',
  planos: '#/planos',
  desejos: '#/desejos',
  conferir: '#/conferir',
  lugares: '#/lugares',
} as const
export const enderecoDoAutor = (nome: string) => `#/autor/${encodeURIComponent(nome)}`
export const enderecoDoPlano = (id: string) => `#/planos/${encodeURIComponent(id)}`
export const enderecoDoNovoComDesejo = (id: string) => `#/novo?desejo=${encodeURIComponent(id)}`
export const enderecoDoLivro = (id: string) => `#/livro/${encodeURIComponent(id)}`

/** Cada letra atualiza o endereço, mas só o começo da busca cria um passo para o voltar. */
export function buscar(antes: Consulta, depois: Consulta): void {
  const hash = enderecoDoAcervo(depois)
  if (!antes.texto && depois.texto && !estadoDaEntrada().busca) abrir(hash, { busca: true })
  else substituir(hash, true)
}

export const useRota = () =>
  useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar)
      return () => void ouvintes.delete(avisar)
    },
    () => atual,
  )
