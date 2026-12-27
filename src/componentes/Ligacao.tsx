import type { CSSProperties, ReactNode } from 'react'
import { abrir } from '../rota.ts'

interface Propriedades {
  para: string
  className?: string
  style?: CSSProperties
  children: ReactNode
}

/** Ligação interna. Abre por dentro do aplicativo, para que o voltar saiba de onde veio. */
export function Ligacao({ para, className, style, children }: Propriedades) {
  return (
    <a
      href={para}
      className={className}
      style={style}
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
