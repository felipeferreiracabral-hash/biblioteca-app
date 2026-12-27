import { useEffect, useRef, useState } from 'react'
import { desenharCartao } from '../cartao.ts'
import { Barra } from '../componentes/Barra.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { useCapa } from '../dados/capas.ts'
import type { Anotacao, Livro } from '../dominio/livro.ts'
import { paletaDoLivro } from '../dominio/marcador.ts'

export function Cartao({ livroId, id }: { livroId: string; id: string }) {
  const { porId } = useAcervo()
  const livro = porId.get(livroId)
  const citacao = livro?.anotacoes?.find((a) => a.id === id && a.texto)
  return (
    <>
      <Barra titulo="Cartão" />
      <main className="conteudo cartao">
        {livro && citacao ? <Previa livro={livro} citacao={citacao} /> : <p className="vazio">Esta citação não existe mais.</p>}
      </main>
    </>
  )
}

function Previa({ livro, citacao }: { livro: Livro; citacao: Anotacao }) {
  const elemento = useRef<HTMLDivElement>(null)
  const foto = useCapa(livro.capa, elemento)
  const [imagem, setImagem] = useState<{ arquivo: File; endereco: string }>()
  const [falha, setFalha] = useState('')
  const { texto } = citacao
  const { titulo } = livro
  const autores = livro.autores?.join(', ') ?? ''
  const cor = foto?.cor ?? paletaDoLivro(livro).fundo
  const capa = foto?.endereco

  useEffect(() => {
    let montado = true
    let endereco: string | undefined
    desenharCartao({ texto, titulo, autores, cor, capa }).then(
      (b) => {
        if (!montado) return
        endereco = URL.createObjectURL(b)
        setImagem({ arquivo: new File([b], 'citacao.png', { type: 'image/png' }), endereco })
      },
      () => montado && setFalha('Não foi possível criar a imagem neste aparelho.'),
    )
    return () => {
      montado = false
      if (endereco) URL.revokeObjectURL(endereco)
    }
  }, [texto, titulo, autores, cor, capa])

  const podeEnviar = imagem && typeof navigator.canShare === 'function' && navigator.canShare({ files: [imagem.arquivo] })
  return (
    <>
      <div ref={elemento} className="cartao-previa">
        {imagem && <img src={imagem.endereco} alt={`Citação de ${titulo}: ${texto}`} />}
      </div>
      {falha && (
        <p className="erro" role="alert">
          {falha}
        </p>
      )}
      {imagem && (
        <div className="acoes">
          {podeEnviar && (
            <button
              type="button"
              className="botao-principal"
              onClick={() => {
                setFalha('')
                navigator.share({ files: [imagem.arquivo] }).catch((e: unknown) => {
                  // Fechar a janela de compartilhar também rejeita, e não é erro.
                  if (!(e instanceof DOMException && e.name === 'AbortError')) setFalha('Não foi possível compartilhar. Baixe a imagem e envie por lá.')
                })
              }}
            >
              Compartilhar
            </button>
          )}
          <a className={podeEnviar ? 'botao' : 'botao-principal'} href={imagem.endereco} download="citacao.png">
            Baixar imagem
          </a>
        </div>
      )}
    </>
  )
}
