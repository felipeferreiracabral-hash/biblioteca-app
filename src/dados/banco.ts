import type { Livro } from '../dominio/livro.ts'
import type { Operacao } from '../dominio/operacoes.ts'
import type { PessoalBaixado, Vocabulario } from './github.ts'

/** Cópia local no aparelho. A chave de acesso fica aqui e em nenhum outro lugar. */
const NOME = 'biblioteca-pessoal'
const VERSAO = 2

export interface Acesso {
  dono: string
  chave: string
}

export interface CopiaLocal {
  livros: Livro[]
  sha: string
  etag?: string
  /** Última vez em que o GitHub confirmou que esta cópia é a atual. */
  conferidaEm: number
}

export interface CapaGuardada {
  imagem: Blob
  baixadaEm: number
}

interface Tabelas {
  geral: { acesso: Acesso; copia: CopiaLocal; vocabulario: Vocabulario; pessoal: PessoalBaixado }
  capas: Record<string, CapaGuardada>
  /** Alterações que o GitHub ainda não confirmou. Cada uma é um registro, para duas abas não se atropelarem. */
  fila: Record<string, Operacao>
}

let abertura: Promise<IDBDatabase> | undefined

function abrir(): Promise<IDBDatabase> {
  abertura ??= new Promise<IDBDatabase>((resolver, recusar) => {
    const pedido = indexedDB.open(NOME, VERSAO)
    pedido.onupgradeneeded = () => {
      for (const tabela of ['geral', 'capas', 'fila'])
        if (!pedido.result.objectStoreNames.contains(tabela)) pedido.result.createObjectStore(tabela)
    }
    pedido.onsuccess = () => {
      const banco = pedido.result
      const esquecer = () => (abertura = undefined)
      banco.onversionchange = () => {
        banco.close()
        esquecer()
      }
      banco.onclose = esquecer
      resolver(banco)
    }
    pedido.onerror = () => recusar(pedido.error)
  }).catch((erro: unknown) => {
    abertura = undefined
    throw erro
  })
  return abertura
}

async function transacao<T>(
  tabela: keyof Tabelas,
  modo: IDBTransactionMode,
  operar: (t: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const banco = await abrir()
  return new Promise((resolver, recusar) => {
    const t = banco.transaction(tabela, modo)
    const pedido = operar(t.objectStore(tabela))
    t.oncomplete = () => resolver(pedido.result)
    t.onerror = t.onabort = () => recusar(t.error ?? pedido.error)
  })
}

export const ler = <T extends keyof Tabelas, C extends keyof Tabelas[T] & string>(tabela: T, chave: C) =>
  transacao<Tabelas[T][C] | undefined>(tabela, 'readonly', (t) => t.get(chave))

export const gravar = <T extends keyof Tabelas, C extends keyof Tabelas[T] & string>(
  tabela: T,
  chave: C,
  valor: Tabelas[T][C],
) => transacao(tabela, 'readwrite', (t) => t.put(valor, chave))

export const apagar = <T extends keyof Tabelas>(tabela: T, chave: keyof Tabelas[T] & string) =>
  transacao(tabela, 'readwrite', (t) => t.delete(chave))

/** Atualiza uma alteração, se ela ainda estiver na fila. Outra aba pode ter apagado tudo. */
export async function atualizarNaFila(op: Operacao): Promise<void> {
  const banco = await abrir()
  await new Promise<void>((resolver, recusar) => {
    const t = banco.transaction('fila', 'readwrite')
    const tabela = t.objectStore('fila')
    const existe = tabela.getKey(op.id)
    existe.onsuccess = () => {
      if (existe.result !== undefined) tabela.put(op, op.id)
    }
    t.oncomplete = () => resolver()
    t.onerror = t.onabort = () => recusar(t.error)
  })
}

/** Na ordem das chaves, que na fila é a ordem de criação. */
export const lerFila = () => transacao<Operacao[]>('fila', 'readonly', (t) => t.getAll())

const limpar = (tabela: keyof Tabelas) => transacao(tabela, 'readwrite', (t) => t.clear())

export async function apagarTudo(): Promise<void> {
  await limpar('geral')
  await limpar('capas')
  await limpar('fila')
}

export const apagarCapas = () => limpar('capas')
