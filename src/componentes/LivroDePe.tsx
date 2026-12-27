import type { CSSProperties, RefObject } from 'react'
import type { Foto } from '../dados/capas.ts'
import { medidasDaLombada, tituloDaLombada } from '../dominio/estante.ts'
import type { Livro } from '../dominio/livro.ts'
import { paletaDoLivro, tintaSobre } from '../dominio/marcador.ts'
import { CapaDesenhada } from './Capa.tsx'

/** O livro em volume: a foto original na frente e a lombada do lado, na cor da foto. */
export function LivroDePe({ livro, foto, elemento }: { livro: Livro; foto: Foto | undefined; elemento: RefObject<HTMLDivElement | null> }) {
  const paleta = paletaDoLivro(livro)
  const estilo = {
    '--capa': foto?.cor ?? paleta.fundo,
    '--capa-tinta': foto ? tintaSobre(foto.cor) : paleta.tinta,
    '--espessura': `${medidasDaLombada(livro).largura}rem`,
  } as CSSProperties
  return (
    <div ref={elemento} className="livro-de-pe" style={estilo}>
      <div className="volume">
        <div className="lombada" aria-hidden="true">
          <span>{tituloDaLombada(livro.titulo)}</span>
        </div>
        {foto ? (
          <img className="frente" src={foto.endereco} alt={`Capa de ${livro.titulo}`} />
        ) : (
          <div className="frente">
            <CapaDesenhada livro={livro} comTitulo />
          </div>
        )}
      </div>
    </div>
  )
}
