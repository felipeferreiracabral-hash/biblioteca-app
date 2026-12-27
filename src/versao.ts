import { useSyncExternalStore } from 'react'

/**
 * O navegador baixa a versão nova sozinho, mas só a usa quando todas as janelas do aplicativo são
 * fechadas, o que no celular pode levar dias. Por isso a pessoa recebe um botão para trocar na hora.
 */
let nova: ServiceWorker | null = null
const ouvintes = new Set<() => void>()

function conferir(registro: ServiceWorkerRegistration): void {
  // Sem controlador é a primeira instalação, e não uma troca de versão.
  const esperando = navigator.serviceWorker.controller ? registro.waiting : null
  if (esperando === nova) return
  nova = esperando
  ouvintes.forEach((avisar) => avisar())
}

export async function acompanharVersao(): Promise<void> {
  try {
    const registro = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
    const acompanhar = () => registro.installing?.addEventListener('statechange', () => conferir(registro))
    registro.addEventListener('updatefound', acompanhar)
    acompanhar()
    conferir(registro)
    // Quem deixa o aplicativo aberto em segundo plano também fica sabendo.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void registro.update().catch(() => undefined)
    })
  } catch {
    // Sem service worker, o aplicativo funciona, mas só com internet.
  }
}

/** Troca a versão e recarrega. Só acontece por toque, para não interromper o uso. */
export function usarVersaoNova(): void {
  const recarregar = () => location.reload()
  // Outra janela pode ter feito a troca antes: basta recarregar.
  if (!nova || nova.state !== 'installed') return recarregar()
  navigator.serviceWorker.addEventListener('controllerchange', recarregar, { once: true })
  nova.postMessage({ type: 'SKIP_WAITING' })
}

export const useVersaoNova = (): boolean =>
  useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar)
      return () => ouvintes.delete(avisar)
    },
    () => nova !== null,
  )
