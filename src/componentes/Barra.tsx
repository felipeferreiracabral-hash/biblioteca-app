import { useEffect, useRef, type ReactNode } from 'react'
import { voltar } from '../rota.ts'
import { Icone } from './Icone.tsx'

/** Barra do topo das telas internas. O foco vai para o título, para leitores de tela anunciarem a troca. */
export function Barra({ titulo, acao, saida = 'Voltar' }: { titulo: string; acao?: ReactNode; saida?: string }) {
  const cabecalho = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    cabecalho.current?.focus({ preventScroll: true })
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
