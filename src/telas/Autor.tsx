import { useMemo } from 'react'
import { Barra } from '../componentes/Barra.tsx'
import { TextoAnotado } from '../componentes/Leituras.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { LinhaDoLivro } from '../componentes/LinhaDoLivro.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { todasAsAnotacoes } from '../dominio/diario.ts'
import { obrasDe } from '../dominio/retrato.ts'
import { contarLivros, nomeDoAno, numero, STATUS } from '../dominio/rotulos.ts'
import { useRolagem } from '../rolagem.ts'
import { enderecoDoAutor, enderecoDoLivro } from '../rota.ts'

export function Autor({ nome }: { nome: string }) {
  const { porId } = useAcervo()
  useRolagem(enderecoDoAutor(nome))
  const obras = useMemo(() => obrasDe(porId.values(), nome), [porId, nome])
  const citacoes = useMemo(() => todasAsAnotacoes(obras).filter((a) => a.anotacao.tipo === 'citacao' && a.anotacao.texto), [obras])
  const lidos = obras.filter((l) => l.status === 'lido').length
  const tradutores = [...new Set(obras.flatMap((l) => l.tradutores ?? []))]
  return (
    <>
      <Barra titulo="Autor" manterRolagem />
      <main className="autor">
        <div className="autor-topo">
          <h2>{nome}</h2>
          <p className="nota">
            {contarLivros(obras.length)}
            {lidos > 0 && `, ${numero(lidos)} ${lidos === 1 ? 'lido' : 'lidos'}`}
          </p>
        </div>
        {!obras.length && <p className="vazio">Nenhum livro da biblioteca tem este nome como autor.</p>}
        <ul className="lista">
          {obras.map((l) => (
            <LinhaDoLivro
              key={l.id}
              livro={l}
              detalhe={[l.anoOriginal ? `Escrito em ${nomeDoAno(l.anoOriginal)}` : 'Ano da obra não informado', l.status !== 'nao-lido' && STATUS[l.status].toLowerCase()]
                .filter(Boolean)
                .join(', ')}
            />
          ))}
        </ul>
        {tradutores.length > 0 && <p className="autor-tradutores nota">Em traduções de {tradutores.join(', ')}.</p>}
        {citacoes.length > 0 && (
          <section>
            <h3>Trechos que você guardou</h3>
            <ul className="anotacoes">
              {citacoes.map(({ livro, anotacao }) => (
                <li key={anotacao.id}>
                  <TextoAnotado anotacao={anotacao} />
                  <Ligacao para={enderecoDoLivro(livro.id)} className="origem">
                    {[livro.titulo, anotacao.pagina && `página ${numero(anotacao.pagina)}`].filter(Boolean).join(', ')}
                  </Ligacao>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  )
}
