import { useEffect, useState, type RefObject } from 'react'
import { acessoAtual, sinalDaSessao, useAcervo } from './acervo.ts'
import { gravar, ler } from './banco.ts'
import { baixarCapa } from './github.ts'

const VALIDADE = 7 * 24 * 60 * 60_000
const SIMULTANEAS = 3

const enderecos = new Map<string, string>()
const inexistentes = new Set<string>()
const pedidos = new Map<string, Promise<string | undefined>>()

let ativas = 0
const fila: (() => void)[] = []

async function naFila<T>(tarefa: () => Promise<T>): Promise<T> {
  if (ativas >= SIMULTANEAS) await new Promise<void>((seguir) => fila.push(seguir))
  else ativas++
  try {
    return await tarefa()
  } finally {
    // Passa a vaga adiante, começando pela capa pedida por último: é a que está na tela.
    const proxima = fila.pop()
    if (proxima) proxima()
    else ativas--
  }
}

/** Baixa e guarda no aparelho. Devolve `undefined` se não conseguiu. */
async function baixar(caminho: string, sinal: AbortSignal): Promise<Blob | undefined> {
  const acesso = acessoAtual()
  if (!acesso) return undefined
  try {
    const imagem = await naFila(() => baixarCapa(acesso, caminho, sinal))
    if (sinal.aborted) return undefined
    if (!imagem) {
      inexistentes.add(caminho)
      return undefined
    }
    await gravar('capas', caminho, { imagem, baixadaEm: Date.now() }).catch(() => undefined)
    return imagem
  } catch {
    // Sem internet ou chave vencida: fica a capa guardada ou o marcador.
    return undefined
  }
}

async function carregar(caminho: string): Promise<string | undefined> {
  const sinal = sinalDaSessao()
  const guardada = await ler('capas', caminho).catch(() => undefined)
  if (sinal.aborted) return undefined
  // A capa guardada aparece na hora. Se for antiga, a nova vale na próxima abertura.
  if (guardada && Date.now() - guardada.baixadaEm > VALIDADE) void baixar(caminho, sinal)
  const imagem = guardada?.imagem ?? (await baixar(caminho, sinal))
  if (sinal.aborted || !imagem) return undefined
  const endereco = URL.createObjectURL(imagem)
  enderecos.set(caminho, endereco)
  return endereco
}

function obter(caminho: string): Promise<string | undefined> {
  let pedido = pedidos.get(caminho)
  if (!pedido) {
    pedido = carregar(caminho).finally(() => pedidos.delete(caminho))
    pedidos.set(caminho, pedido)
  }
  return pedido
}

export function esquecerCapas(): void {
  for (const endereco of enderecos.values()) URL.revokeObjectURL(endereco)
  enderecos.clear()
  inexistentes.clear()
}

/** Endereço local da capa, buscada só quando o elemento chega perto da tela. */
export function useCapa(caminho: string | undefined, elemento: RefObject<HTMLElement | null>): string | undefined {
  const { conferidaEm } = useAcervo()
  const [, avisar] = useState(0)
  useEffect(() => {
    const alvo = elemento.current
    if (!caminho || !alvo || enderecos.has(caminho) || inexistentes.has(caminho)) return
    let montado = true
    const observador = new IntersectionObserver(
      (entradas) => {
        if (!entradas.some((e) => e.isIntersecting)) return
        observador.disconnect()
        void obter(caminho).then((endereco) => montado && endereco && avisar((n) => n + 1))
      },
      { rootMargin: '200px' },
    )
    observador.observe(alvo)
    return () => {
      montado = false
      observador.disconnect()
    }
  }, [caminho, elemento, conferidaEm])
  return caminho ? enderecos.get(caminho) : undefined
}
