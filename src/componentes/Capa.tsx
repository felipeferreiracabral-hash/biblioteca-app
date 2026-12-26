import { useRef } from 'react'
import { useCapa } from '../dados/capas.ts'
import type { Livro } from '../dominio/livro.ts'
import { corDaCapa, iniciais } from '../dominio/marcador.ts'

/** Foto da capa ou, sem ela, uma encadernação desenhada com as iniciais do título. */
export function Capa({ livro, grande = false }: { livro: Livro; grande?: boolean }) {
  const elemento = useRef<HTMLDivElement>(null)
  const endereco = useCapa(livro.capa, elemento)
  return (
    <div ref={elemento} className={grande ? 'capa capa-grande' : 'capa'} data-cor={corDaCapa(livro)}>
      {endereco ? (
        <img src={endereco} alt={grande ? `Capa de ${livro.titulo}` : ''} />
      ) : (
        <span aria-hidden="true">{iniciais(livro.titulo)}</span>
      )}
    </div>
  )
}
