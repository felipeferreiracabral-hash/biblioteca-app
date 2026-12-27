import { useRef, useState } from 'react'
import { Barra } from '../componentes/Barra.tsx'
import { ComoCriarChave, FormAcesso } from '../componentes/FormAcesso.tsx'
import { esquecerAparelho, sincronizar, useAcervo } from '../dados/acervo.ts'
import { momento } from '../datas.ts'
import { contarLivros } from '../dominio/rotulos.ts'
import { substituir } from '../rota.ts'
import { esquecerPosicoes } from '../rolagem.ts'

export function Configuracoes() {
  const { dono, indice, conferidaEm, sincronizando, erro } = useAcervo()
  const [trocada, setTrocada] = useState(false)
  const [falha, setFalha] = useState('')
  const confirmacao = useRef<HTMLDialogElement>(null)

  async function esquecer() {
    confirmacao.current?.close()
    try {
      await esquecerAparelho()
      esquecerPosicoes()
      substituir('#/')
    } catch {
      setFalha('Não foi possível apagar os dados. Feche o aplicativo, abra de novo e repita.')
    }
  }

  return (
    <>
      <Barra titulo="Configurações" />
      <main className="conteudo ajustes">
        <section>
          <h2>Atualização</h2>
          <dl className="dados">
            <div>
              <dt>Neste aparelho</dt>
              <dd>{contarLivros(indice.length)}</dd>
            </div>
            <div>
              <dt>Última atualização</dt>
              <dd>{conferidaEm ? momento(conferidaEm) : 'Nunca'}</dd>
            </div>
          </dl>
          <p role="status" className={erro && !sincronizando ? 'erro' : 'nota'}>
            {sincronizando ? 'Atualizando…' : erro ? erro.message : 'Os livros estão atualizados.'}
          </p>
          <button type="button" className="botao" onClick={() => void sincronizar()} disabled={sincronizando}>
            Atualizar agora
          </button>
        </section>

        <section>
          <h2>Chave de acesso</h2>
          {erro?.tipo === 'chave' && (
            <p>
              Para renovar, abra{' '}
              <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener noreferrer">
                suas chaves no GitHub
              </a>
              , toque na chave da biblioteca e em Regenerate token. Copie a nova chave e cole abaixo. Enquanto isso, a
              consulta continua funcionando.
            </p>
          )}
          <p>
            Conectado como <strong>{dono}</strong>. A chave guardada não é mostrada.
          </p>
          <FormAcesso botao="Trocar a chave" aoConectar={() => setTrocada(true)} />
          {trocada && !erro && (
            <p role="status" className="certo">
              Chave trocada.
            </p>
          )}
          <ComoCriarChave />
        </section>

        <section>
          <h2>Esquecer este aparelho</h2>
          <p>Apaga daqui a chave, os livros e as capas. Nada muda no GitHub.</p>
          {falha && (
            <p className="erro" role="alert">
              {falha}
            </p>
          )}
          <button type="button" className="botao botao-perigo" onClick={() => confirmacao.current?.showModal()}>
            Esquecer este aparelho
          </button>
        </section>

        <dialog ref={confirmacao} aria-labelledby="titulo-esquecer">
          <h2 id="titulo-esquecer">Esquecer este aparelho?</h2>
          <p>Para voltar a consultar os livros aqui, você vai precisar da chave de acesso.</p>
          <div className="dialogo-botoes">
            <button type="button" className="botao" onClick={() => confirmacao.current?.close()}>
              Cancelar
            </button>
            <button type="button" className="botao botao-perigo" onClick={() => void esquecer()}>
              Esquecer
            </button>
          </div>
        </dialog>
      </main>
    </>
  )
}
