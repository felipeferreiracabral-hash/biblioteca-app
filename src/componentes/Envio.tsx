import { useState } from 'react'
import { registrar, useAcervo } from '../dados/acervo.ts'
import { pedePesquisa, type NovaOperacao } from '../dominio/operacoes.ts'
import { Ligacao } from './Ligacao.tsx'

/** Diz se a alteração do livro já chegou ao GitHub. "Salvo" só aparece depois da confirmação. */
export function SituacaoDoEnvio({ livroId }: { livroId: string }) {
  const { fila, salva, sincronizando } = useAcervo()
  const minhas = fila.filter((op) => op.livroId === livroId)
  const parada = minhas.find((op) => op.erro)
  return (
    <p className={parada ? 'envio erro' : 'envio'} role="status">
      {parada ? (
        <>
          Alteração não enviada. {parada.erro} <Ligacao para="#/configuracoes">Resolver</Ligacao>
        </>
      ) : minhas.length ? (
        sincronizando ? 'Enviando ao GitHub…' : 'Pendente de envio. O aplicativo tenta de novo sozinho.'
      ) : salva?.livroId === livroId ? (
        pedePesquisa(salva) ? 'Salvo. O Claude vai completar os dados.' : 'Salvo.'
      ) : (
        ''
      )}
    </p>
  )
}

/** Registra uma alteração e guarda o motivo, se nem o aparelho puder guardá-la. */
export function useRegistrar(): [registrar: (op: NovaOperacao) => Promise<boolean>, falha: string] {
  const [falha, setFalha] = useState('')
  return [
    async (op) => {
      setFalha('')
      try {
        await registrar(op)
        return true
      } catch (e) {
        setFalha(e instanceof Error ? e.message : 'Não foi possível salvar.')
        return false
      }
    },
    falha,
  ]
}
