import { useRef } from 'react'
import { useCapa } from '../dados/capas.ts'

/** Foto de uma página do livro. Tocar abre a imagem inteira. */
export function FotoDaPagina({ caminho, pagina }: { caminho: string; pagina?: number | undefined }) {
  const elemento = useRef<HTMLDivElement>(null)
  const inteira = useRef<HTMLDialogElement>(null)
  const foto = useCapa(caminho, elemento)
  const nome = pagina ? `Foto da página ${pagina}` : 'Foto da página'
  return (
    <div ref={elemento} className="foto-da-pagina">
      {foto ? (
        <button type="button" onClick={() => inteira.current?.showModal()} aria-label={`${nome}: ver inteira`}>
          <img src={foto.endereco} alt="" />
        </button>
      ) : (
        <p className="nota">{navigator.onLine ? nome : `${nome}. Ela aparece quando houver internet.`}</p>
      )}
      {foto && (
        <dialog ref={inteira} className="foto-inteira" aria-label={nome}>
          <img src={foto.endereco} alt={nome} />
          <button type="button" className="botao" onClick={() => inteira.current?.close()}>
            Fechar
          </button>
        </dialog>
      )}
    </div>
  )
}
