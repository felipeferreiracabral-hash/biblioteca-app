import { useLayoutEffect, useState } from 'react'
import { veioDoVoltar } from './rota.ts'

const CHAVE = 'biblioteca-pessoal:rolagem'

/** Onde a pessoa estava em cada tela, para o voltar devolver ao mesmo ponto. */
interface Posicao {
  altura: number
  limite: number
}
const posicoes = new Map<string, Posicao>(lerPosicoes())
const lados = new Map<string, number>()

/** O celular pode descartar o aplicativo em segundo plano: a aba lembra as posições. */
function lerPosicoes(): [string, Posicao][] {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE) ?? '[]') as [string, Posicao][]
  } catch {
    return []
  }
}

function guardarPosicoes() {
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify([...posicoes].slice(-20)))
  } catch {
    // Armazenamento bloqueado: as posições valem só enquanto o aplicativo estiver aberto.
  }
}

export function esquecerPosicoes(): void {
  posicoes.clear()
  lados.clear()
  guardarPosicoes()
}

/** Quantos livros já estavam desenhados quando a pessoa saiu da tela. */
export const limiteInicial = (endereco: string) => (veioDoVoltar() ? posicoes.get(endereco)?.limite : undefined)

export function useRolagem(endereco: string, limite = 0): void {
  const [inicial] = useState(() => (veioDoVoltar() ? posicoes.get(endereco) : undefined))

  useLayoutEffect(() => {
    // Com chaves: navegadores novos devolvem uma promessa, que o React confundiria com a limpeza.
    window.scrollTo(0, inicial?.altura ?? 0)
  }, [inicial])

  // Antes da próxima tela aparecer: a rolagem dela não pode ser guardada como se fosse desta.
  useLayoutEffect(() => {
    const guardar = () => posicoes.set(endereco, { altura: window.scrollY, limite })
    addEventListener('scroll', guardar, { passive: true })
    return () => {
      removeEventListener('scroll', guardar)
      guardarPosicoes()
    }
  }, [endereco, limite])
}

/** Rolagem lateral de uma prateleira. */
export const lerLado = (chave: string) => (veioDoVoltar() ? (lados.get(chave) ?? 0) : 0)
export const guardarLado = (chave: string, valor: number) => void lados.set(chave, valor)
