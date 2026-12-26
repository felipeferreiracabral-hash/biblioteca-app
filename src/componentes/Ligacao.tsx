import type { ReactNode } from 'react'
import { abrir } from '../rota.ts'

/** Ligação interna. Abre por dentro do aplicativo, para que o voltar saiba de onde veio. */
export function Ligacao({ para, className, children }: { para: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={para}
      className={className}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return
        e.preventDefault()
        abrir(para)
      }}
    >
      {children}
    </a>
  )
}
