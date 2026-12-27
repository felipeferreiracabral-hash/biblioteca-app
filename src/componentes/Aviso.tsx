import { useAcervo } from '../dados/acervo.ts'
import { momento } from '../datas.ts'
import { usarVersaoNova, useVersaoNova } from '../versao.ts'
import { Icone } from './Icone.tsx'
import { Ligacao } from './Ligacao.tsx'

/** Explica por que os livros não foram atualizados. A consulta segue com a cópia do aparelho. */
export function Aviso({ pendencias = true, versao = true }: { pendencias?: boolean; versao?: boolean }) {
  return (
    <>
      {versao && <VersaoNova />}
      <Falha />
      {pendencias && <Pendencias />}
    </>
  )
}

function VersaoNova() {
  if (!useVersaoNova()) return null
  return (
    <div className="aviso-leve versao-nova" role="status">
      Há uma versão nova do aplicativo.
      <button type="button" className="botao" onClick={usarVersaoNova}>
        Atualizar
      </button>
    </div>
  )
}

/** Alterações que ainda não chegaram ao GitHub e a confirmação de um livro excluído, que não tem mais tela. */
function Pendencias() {
  const { fila, salva, sincronizando } = useAcervo()
  if (fila.length && !sincronizando)
    return (
      <p className="aviso-leve" role="status">
        {fila.length === 1 ? '1 alteração pendente de envio.' : `${fila.length} alterações pendentes de envio.`}{' '}
        <Ligacao para="#/configuracoes">Ver</Ligacao>
      </p>
    )
  if (salva?.tipo === 'remover')
    return (
      <p className="aviso-leve" role="status">
        “{salva.titulo}” foi excluído.
      </p>
    )
  return null
}

function Falha() {
  const { erro, conferidaEm } = useAcervo()
  if (!erro) return null
  const copia = conferidaEm ? ` Você está vendo a cópia de ${momento(conferidaEm)}.` : ''
  if (erro.tipo === 'sem-internet' && conferidaEm)
    return (
      <p className="aviso-leve" role="status">
        Sem conexão com o GitHub.{copia}
      </p>
    )
  return (
    <div className="aviso" role="status">
      <Icone nome="atencao" />
      <p>
        {erro.message}
        {copia}{' '}
        <Ligacao para="#/configuracoes">{erro.tipo === 'chave' ? 'Renovar a chave' : 'Ver configurações'}</Ligacao>
      </p>
    </div>
  )
}
