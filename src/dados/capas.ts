import { useEffect, useState, type RefObject } from 'react'
import { acessoAtual, sinalDaSessao, useAcervo } from './acervo.ts'
import { apagar, gravar, ler } from './banco.ts'
import { corPredominante } from '../dominio/marcador.ts'
import { baixarCapa } from './github.ts'

const VALIDADE = 7 * 24 * 60 * 60_000
const SIMULTANEAS = 3

export interface Foto {
  endereco: string
  /** Cor predominante, usada na lombada. */
  cor: string
}

const fotos = new Map<string, Foto>()
const inexistentes = new Set<string>()
const pedidos = new Map<string, Promise<Foto | undefined>>()

/** Muda quando uma capa é trocada, para as telas procurarem a nova. */
let geracao = 0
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
  const inicio = geracao
  try {
    const imagem = await naFila(() => baixarCapa(acesso, caminho, sinal))
    if (sinal.aborted) return undefined
    if (!imagem) {
      inexistentes.add(caminho)
      return undefined
    }
    // A pessoa pode ter trocado a foto durante o download: a dela é a que vale.
    if (inicio === geracao) await gravar('capas', caminho, { imagem, baixadaEm: Date.now() }).catch(() => undefined)
    return imagem
  } catch {
    // Sem internet ou chave vencida: fica a capa guardada ou o marcador.
    return undefined
  }
}

async function lerCor(imagem: Blob): Promise<string> {
  try {
    const reduzida = await createImageBitmap(imagem, { resizeWidth: 24, resizeHeight: 36 })
    const tela = document.createElement('canvas')
    tela.width = 24
    tela.height = 36
    const pincel = tela.getContext('2d')!
    pincel.drawImage(reduzida, 0, 0)
    reduzida.close()
    return corPredominante(pincel.getImageData(0, 0, 24, 36).data)
  } catch {
    // Imagem que o navegador não abre: a foto pode falhar, mas a lombada continua legível.
    return '#24357f'
  }
}

async function carregar(caminho: string): Promise<Foto | undefined> {
  const sinal = sinalDaSessao()
  const inicio = geracao
  const guardada = await ler('capas', caminho).catch(() => undefined)
  if (sinal.aborted) return undefined
  // A capa guardada aparece na hora. Se for antiga, a nova vale na próxima abertura.
  if (guardada && Date.now() - guardada.baixadaEm > VALIDADE) void baixar(caminho, sinal)
  const imagem = guardada?.imagem ?? (await baixar(caminho, sinal))
  if (sinal.aborted || !imagem) return undefined
  const cor = await lerCor(imagem)
  if (sinal.aborted || inicio !== geracao) return fotos.get(caminho)
  const foto = { endereco: URL.createObjectURL(imagem), cor }
  fotos.set(caminho, foto)
  return foto
}

function obter(caminho: string): Promise<Foto | undefined> {
  let pedido = pedidos.get(caminho)
  if (!pedido) {
    const novo = carregar(caminho).finally(() => pedidos.get(caminho) === novo && pedidos.delete(caminho))
    pedido = novo
    pedidos.set(caminho, novo)
  }
  return pedido
}

function largar(caminho: string) {
  const foto = fotos.get(caminho)
  if (foto) URL.revokeObjectURL(foto.endereco)
  fotos.delete(caminho)
  pedidos.delete(caminho)
  inexistentes.delete(caminho)
  geracao++
}

/** Mostra a foto nova na hora, antes de ela chegar ao GitHub. */
export async function trocarCapa(caminho: string, imagem: Blob): Promise<void> {
  await gravar('capas', caminho, { imagem, baixadaEm: Date.now() })
  largar(caminho)
}

/** Descarta a cópia do aparelho. A capa volta a ser a que estiver no GitHub. */
export async function desfazerCapa(caminho: string): Promise<void> {
  await apagar('capas', caminho).catch(() => undefined)
  largar(caminho)
}

export function esquecerCapas(): void {
  for (const { endereco } of fotos.values()) URL.revokeObjectURL(endereco)
  fotos.clear()
  inexistentes.clear()
}

/** Foto da capa guardada no aparelho, buscada só quando o elemento chega perto da tela. */
export function useCapa(caminho: string | undefined, elemento: RefObject<HTMLElement | null>): Foto | undefined {
  const { conferidaEm } = useAcervo()
  const [, avisar] = useState(0)
  useEffect(() => {
    const alvo = elemento.current
    if (!caminho || !alvo || fotos.has(caminho) || inexistentes.has(caminho)) return
    let montado = true
    const observador = new IntersectionObserver(
      (entradas) => {
        if (!entradas.some((e) => e.isIntersecting)) return
        observador.disconnect()
        void obter(caminho).then((foto) => montado && foto && avisar((n) => n + 1))
      },
      { rootMargin: '200px' },
    )
    observador.observe(alvo)
    return () => {
      montado = false
      observador.disconnect()
    }
  }, [caminho, elemento, conferidaEm, geracao])
  return caminho ? fotos.get(caminho) : undefined
}
