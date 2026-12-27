import { useMemo } from 'react'
import { useAcervo } from '../dados/acervo.ts'
import { citacaoDoDia } from '../dominio/diario.ts'
import { dataDeHoje } from '../dominio/formulario.ts'
import { enderecoDoLivro } from '../rota.ts'
import { TextoAnotado } from './Leituras.tsx'
import { Ligacao } from './Ligacao.tsx'

/** Um trecho que a pessoa guardou abre a tela inicial. Troca a cada dia. */
export function CitacaoDoDia() {
  const { porId } = useAcervo()
  const hoje = dataDeHoje()
  const escolhida = useMemo(() => citacaoDoDia(porId.values(), hoje), [porId, hoje])
  if (!escolhida) return null
  const { livro, anotacao } = escolhida
  return (
    <section className="citacao-do-dia" aria-label="Citação do dia">
      <TextoAnotado anotacao={anotacao} />
      <Ligacao para={enderecoDoLivro(livro.id)} className="origem">
        {[livro.titulo, livro.autores?.join(', ')].filter(Boolean).join(', ')}
      </Ligacao>
    </section>
  )
}
