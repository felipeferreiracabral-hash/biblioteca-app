import { useMemo, type CSSProperties } from 'react'
import { Barra } from '../componentes/Barra.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { LinhaDoLivro } from '../componentes/LinhaDoLivro.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { medidasDaLombada } from '../dominio/estante.ts'
import { alternarOpcao, CONSULTA_VAZIA } from '../dominio/filtros.ts'
import { paletaDoLivro } from '../dominio/marcador.ts'
import { retratar, type Contagem } from '../dominio/retrato.ts'
import { contarLivros, nomeDoAno, nomeDoIdioma, numero } from '../dominio/rotulos.ts'
import { useRolagem } from '../rolagem.ts'
import { enderecoDoAcervo, enderecoDoAutor, ENDERECOS } from '../rota.ts'

const MOSTRAR = 8

export function Retrato() {
  const { porId } = useAcervo()
  useRolagem(ENDERECOS.retrato)
  const r = useMemo(() => retratar([...porId.values()]), [porId])
  return (
    <>
      <Barra titulo="Retrato da biblioteca" manterRolagem />
      <main className="retrato">
        {!r.total ? (
          <p className="vazio">O retrato aparece quando a biblioteca tiver livros.</p>
        ) : (
          <>
            <p className="retrato-frase">
              {r.total === 1 ? 'Um livro' : `${numero(r.total)} livros`} em casa.{' '}
              {r.lidos
                ? `Você já leu ${numero(r.lidos)}${r.paginasLidas ? `, em ${r.lidosSemPaginas ? 'mais de ' : ''}${numero(r.paginasLidas)} páginas` : ''}.`
                : 'Todos ainda à espera da leitura.'}
            </p>

            {r.seculos.length > 0 && (
              <section>
                <h2>As obras no tempo</h2>
                <p className="nota">Cada traço é um livro, no século em que foi escrito. Os que você leu estão acesos.</p>
                <ul className="seculos">
                  {r.seculos.map((s) => (
                    <li key={s.seculo}>
                      <Ligacao para={enderecoDoAcervo({ ...CONSULTA_VAZIA, faixas: { anoOriginal: { de: s.de, ate: s.ate } }, ordem: 'obra-antiga' })}>
                        <span className="seculo-nome">
                          {s.nome}
                          <span className="quantidade">{contarLivros(s.livros.length)}</span>
                        </span>
                        <span className="tracos" aria-hidden="true">
                          {s.livros.map((l) => (
                            <span
                              key={l.id}
                              className={l.status === 'lido' ? 'aceso' : undefined}
                              style={{ '--capa': paletaDoLivro(l).fundo, height: `${medidasDaLombada(l).altura / 7}rem` } as CSSProperties}
                            />
                          ))}
                        </span>
                      </Ligacao>
                    </li>
                  ))}
                </ul>
                {r.semAno > 0 && (
                  <p className="nota">
                    {r.semAno === 1 ? '1 livro ficou' : `${numero(r.semAno)} livros ficaram`} de fora por ainda não ter o ano da obra.
                  </p>
                )}
              </section>
            )}

            <Ranking titulo="Autores mais presentes" itens={r.autores} para={enderecoDoAutor} />
            <Ranking
              titulo="Estantes"
              itens={r.estantes}
              para={(e) => enderecoDoAcervo(alternarOpcao(CONSULTA_VAZIA, 'estante', e))}
            />
            <Ranking
              titulo="Língua em que foram escritos"
              itens={r.idiomas}
              nomeDe={nomeDoIdioma}
              para={(i) => enderecoDoAcervo(alternarOpcao(CONSULTA_VAZIA, 'original', i))}
            />

            {(r.maisAntigo || r.maisLongo) && (
              <section>
                <h2>Nos extremos</h2>
                <ul className="lista">
                  {r.maisAntigo && <LinhaDoLivro livro={r.maisAntigo} detalhe={`O mais antigo, de ${nomeDoAno(r.maisAntigo.anoOriginal!)}`} />}
                  {r.maisLongo && <LinhaDoLivro livro={r.maisLongo} detalhe={`O mais longo, com ${numero(r.maisLongo.paginas!)} páginas`} />}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </>
  )
}

/** A barra mostra a quantidade de livros, e a parte clara, os lidos. */
function Ranking({ titulo, itens, para, nomeDe = (n) => n }: { titulo: string; itens: Contagem[]; para: (nome: string) => string; nomeDe?: (nome: string) => string }) {
  if (!itens.length) return null
  const maior = itens[0]!.total
  return (
    <section>
      <h2>{titulo}</h2>
      <ul className="ranking">
        {itens.slice(0, MOSTRAR).map((i) => (
          <li key={i.nome}>
            <Ligacao para={para(i.nome)}>
              <span className="ranking-nome">
                {nomeDe(i.nome)}
                <span className="quantidade">
                  {contarLivros(i.total)}
                  {i.lidos > 0 && `, ${numero(i.lidos)} ${i.lidos === 1 ? 'lido' : 'lidos'}`}
                </span>
              </span>
              <span className="ranking-barra" aria-hidden="true" style={{ width: `${(i.total / maior) * 100}%` }}>
                <span style={{ width: `${(i.lidos / i.total) * 100}%` }} />
              </span>
            </Ligacao>
          </li>
        ))}
      </ul>
    </section>
  )
}
