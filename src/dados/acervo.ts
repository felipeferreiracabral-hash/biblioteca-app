import { useSyncExternalStore } from 'react'
import { indexar, type LivroIndexado } from '../dominio/busca.ts'
import { ordenarPorTitulo } from '../dominio/filtros.ts'
import type { Livro } from '../dominio/livro.ts'
import { apagarCapas, apagarTudo, gravar, ler, type Acesso, type CopiaLocal } from './banco.ts'
import { esquecerCapas } from './capas.ts'
import { baixarBase, ErroDeAcesso, type BaseBaixada } from './github.ts'

export interface Estado {
  fase: 'abrindo' | 'sem-acesso' | 'pronto'
  dono: string
  /** Ordenado por título. */
  indice: LivroIndexado[]
  porId: Map<string, Livro>
  conferidaEm?: number
  sincronizando: boolean
  erro?: ErroDeAcesso
}

const INICIAL: Estado = { fase: 'abrindo', dono: '', indice: [], porId: new Map(), sincronizando: false }
const INTERVALO = 5 * 60_000

let estado = INICIAL
let acesso: Acesso | undefined
let copia: CopiaLocal | undefined
/** Cancela downloads em andamento ao esquecer o aparelho ou trocar a chave. */
let sessao = new AbortController()
let emAndamento: Promise<void> | undefined
let ultimaTentativa = 0
const ouvintes = new Set<() => void>()

function mudar(parte: Partial<Estado>) {
  estado = { ...estado, ...parte }
  for (const avisar of ouvintes) avisar()
}

const assinar = (avisar: () => void) => {
  ouvintes.add(avisar)
  return () => void ouvintes.delete(avisar)
}

export const lerEstado = () => estado
export const acessoAtual = () => acesso
export const sinalDaSessao = () => sessao.signal
export const useAcervo = () => useSyncExternalStore(assinar, lerEstado)

const camposDaCopia = (c: CopiaLocal): Partial<Estado> => ({
  indice: indexar(ordenarPorTitulo(c.livros)),
  porId: new Map(c.livros.map((l) => [l.id, l])),
  conferidaEm: c.conferidaEm,
})

const comoErro = (erro: unknown) =>
  erro instanceof ErroDeAcesso ? erro : new ErroDeAcesso('servidor', 'Algo deu errado ao atualizar os livros.')

/** Abre a cópia do aparelho primeiro e só depois procura novidades na internet. */
export async function iniciar(): Promise<void> {
  try {
    ;[acesso, copia] = await Promise.all([ler('geral', 'acesso'), ler('geral', 'copia')])
  } catch {
    // Navegação anônima ou armazenamento bloqueado: segue sem cópia local.
  }
  if (!acesso) {
    mudar({ fase: 'sem-acesso' })
    return
  }
  mudar({ fase: 'pronto', dono: acesso.dono, ...(copia ? camposDaCopia(copia) : {}) })
  await sincronizar()
}

export function sincronizar(): Promise<void> {
  emAndamento ??= executar().finally(() => (emAndamento = undefined))
  return emAndamento
}

async function executar(): Promise<void> {
  if (!acesso) return
  const { signal } = sessao
  ultimaTentativa = Date.now()
  mudar({ sincronizando: true })
  try {
    const nova = await baixarBase(acesso, copia, signal)
    if (signal.aborted) return
    // Outra aba pode ter esquecido o aparelho: não regrava os livros depois disso.
    if (!(await ler('geral', 'acesso').catch(() => acesso))) {
      zerar()
      return
    }
    if (signal.aborted) return
    await guardar(nova)
    if (signal.aborted) return
    mudar({ sincronizando: false, erro: undefined })
  } catch (erro) {
    if (!signal.aborted) mudar({ sincronizando: false, erro: comoErro(erro) })
  }
}

async function guardar(nova: BaseBaixada | null): Promise<void> {
  const conferidaEm = Date.now()
  if (nova) {
    copia = { ...nova, conferidaEm }
    mudar(camposDaCopia(copia))
  } else if (copia) {
    copia = { ...copia, conferidaEm }
    mudar({ conferidaEm })
  }
  // Sem espaço para gravar, a consulta continua com o que está na memória.
  if (copia) await gravar('geral', 'copia', copia).catch(() => undefined)
}

/** Testa a chave baixando os livros. Só guarda no aparelho se funcionar. */
export async function conectar(novo: Acesso): Promise<void> {
  const mesmoDono = acesso?.dono.toLowerCase() === novo.dono.toLowerCase()
  const nova = await baixarBase(novo, mesmoDono ? copia : undefined)
  sessao.abort()
  await emAndamento
  sessao = new AbortController()
  if (!mesmoDono) {
    esquecerCapas()
    await apagarCapas().catch(() => undefined)
  }
  acesso = novo
  await guardar(nova)
  await gravar('geral', 'acesso', novo).catch(() => {
    throw new ErroDeAcesso('servidor', 'O navegador não deixou guardar a chave. Saia da navegação anônima e tente de novo.')
  })
  void navigator.storage?.persist?.().catch(() => undefined)
  mudar({ fase: 'pronto', dono: novo.dono, sincronizando: false, erro: undefined })
}

function zerar() {
  sessao.abort()
  sessao = new AbortController()
  acesso = undefined
  copia = undefined
  esquecerCapas()
  estado = INICIAL
  mudar({ fase: 'sem-acesso' })
}

/** Apaga a chave, os livros e as capas deste aparelho. Nada muda no GitHub. */
export async function esquecerAparelho(): Promise<void> {
  sessao.abort()
  await emAndamento
  try {
    await apagarTudo()
  } catch (erro) {
    sessao = new AbortController()
    mudar({ sincronizando: false })
    throw erro
  }
  zerar()
}

/** Procura novidades ao voltar para o aplicativo e quando a internet volta. */
export function acompanharAparelho(): void {
  addEventListener('online', () => void sincronizar())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - ultimaTentativa > INTERVALO) void sincronizar()
  })
}
