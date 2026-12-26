import type { Livro } from '../dominio/livro.ts'

/** Cópia local no aparelho. A chave de acesso fica aqui e em nenhum outro lugar. */
const NOME = 'biblioteca-pessoal'
const VERSAO = 1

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
  geral: { acesso: Acesso; copia: CopiaLocal }
  capas: Record<string, CapaGuardada>
}

let abertura: Promise<IDBDatabase> | undefined

function abrir(): Promise<IDBDatabase> {
  abertura ??= new Promise<IDBDatabase>((resolver, recusar) => {
    const pedido = indexedDB.open(NOME, VERSAO)
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore('geral')
      pedido.result.createObjectStore('capas')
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

const limpar = (tabela: keyof Tabelas) => transacao(tabela, 'readwrite', (t) => t.clear())

export async function apagarTudo(): Promise<void> {
  await limpar('geral')
  await limpar('capas')
}

export const apagarCapas = () => limpar('capas')
