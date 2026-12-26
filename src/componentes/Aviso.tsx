import { useAcervo } from '../dados/acervo.ts'
import { momento } from '../datas.ts'
import { Icone } from './Icone.tsx'
import { Ligacao } from './Ligacao.tsx'

/** Explica por que os livros não foram atualizados. A consulta segue com a cópia do aparelho. */
export function Aviso() {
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
