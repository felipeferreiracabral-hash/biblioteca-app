import { useEffect, useRef, type ReactNode } from 'react'
import { voltar } from '../rota.ts'
import { Icone } from './Icone.tsx'

/** Barra do topo das telas internas. O foco vai para o título, para leitores de tela anunciarem a troca. */
export function Barra({
  titulo,
  acao,
  saida = 'Voltar',
  manterRolagem = false,
}: {
  titulo: string
  acao?: ReactNode
  saida?: string
  /** A tela cuida da rolagem com `useRolagem`. */
  manterRolagem?: boolean
}) {
  const cabecalho = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!manterRolagem) window.scrollTo(0, 0)
    cabecalho.current?.focus({ preventScroll: true })
  // Só na abertura da tela.
  }, [])
  return (
    <header className="barra">
      <button type="button" className="botao-icone" onClick={voltar} aria-label={saida}>
        <Icone nome="voltar" />
      </button>
      <h1 ref={cabecalho} tabIndex={-1}>
        {titulo}
      </h1>
      {acao}
    </header>
  )
}
