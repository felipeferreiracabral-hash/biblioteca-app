import { useMemo } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Barra } from '../componentes/Barra.tsx'
import { AvancoNaCapa, TextoAnotado } from '../componentes/Leituras.tsx'
import { LinhaDoLivro } from '../componentes/LinhaDoLivro.tsx'
import { MetaDoAno } from '../componentes/Meta.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { dia } from '../datas.ts'
import { leituraAberta, leiturasPorAno, todasAsAnotacoes } from '../dominio/diario.ts'
import { contarLivros, nomeDaNota, numero } from '../dominio/rotulos.ts'
import { useRolagem } from '../rolagem.ts'
import { ENDERECO_DO_DIARIO, enderecoDoCartao, enderecoDoLivro, substituir } from '../rota.ts'

const ABAS = { leituras: 'Leituras', citacoes: 'Citações e notas' } as const
type Aba = keyof typeof ABAS
const enderecoDaAba = (aba: Aba) => (aba === 'leituras' ? ENDERECO_DO_DIARIO : `${ENDERECO_DO_DIARIO}?ver=${aba}`)

export function Diario({ aba }: { aba: Aba }) {
  return (
    <>
      <Barra titulo="Diário de leitura" manterRolagem />
      <main className="diario">
        <div className="situacao" role="group" aria-label="Mostrar">
          {(Object.entries(ABAS) as [Aba, string][]).map(([valor, nome]) => (
            <button key={valor} type="button" aria-pressed={aba === valor} onClick={() => substituir(enderecoDaAba(valor))}>
              {nome}
            </button>
          ))}
        </div>
        <Aviso />
        {aba === 'leituras' ? <Leituras key="leituras" /> : <Citacoes key="citacoes" />}
      </main>
    </>
  )
}

function Leituras() {
  const { porId } = useAcervo()
  useRolagem(enderecoDaAba('leituras'))
  const lendo = useMemo(() => [...porId.values()].filter((l) => l.status === 'lendo'), [porId])
  const anos = useMemo(() => leiturasPorAno(porId.values()), [porId])
  const semData = useMemo(() => [...porId.values()].filter((l) => l.status === 'lido' && !l.leituras?.some((x) => x.fim)).length, [porId])
  return (
    <>
      <MetaDoAno />
      {lendo.length > 0 && (
        <section>
          <h2>Lendo agora</h2>
          <ul className="lista">
            {lendo.map((l) => {
              const inicio = leituraAberta(l)?.inicio
              return (
                <LinhaDoLivro key={l.id} livro={l} detalhe={inicio && `Desde ${dia(inicio)}`}>
                  <AvancoNaCapa livro={l} />
                </LinhaDoLivro>
              )
            })}
          </ul>
        </section>
      )}
      {anos.map(({ ano, leituras, paginas }) => (
        <section key={ano}>
          <h2>
            {ano}
            <span className="quantidade">
              {contarLivros(leituras.length)}
              {paginas > 0 && `, ${numero(paginas)} páginas`}
            </span>
          </h2>
          <ul className="lista">
            {leituras.map(({ livro, leitura }) => (
              <LinhaDoLivro
                key={leitura.id}
                livro={livro}
                detalhe={[`Terminou em ${dia(leitura.fim!)}`, livro.nota && `nota ${nomeDaNota(livro.nota)}`].filter(Boolean).join(', ')}
              />
            ))}
          </ul>
        </section>
      ))}
      {!lendo.length && !anos.length && (
        <p className="vazio">Quando você começar um livro, toque em “Lendo” na tela dele. O dia fica registrado aqui.</p>
      )}
      {semData > 0 && (
        <p className="vazio nota">
          {semData === 1 ? '1 livro lido ainda está' : `${numero(semData)} livros lidos ainda estão`} sem data. Se lembrar quando leu, abra o livro e toque
          em “Registrar leitura”.
        </p>
      )}
    </>
  )
}

function Citacoes() {
  const { porId } = useAcervo()
  useRolagem(enderecoDaAba('citacoes'))
  const todas = useMemo(() => todasAsAnotacoes(porId.values()), [porId])
  if (!todas.length) return <p className="vazio">Nada anotado ainda. Abra um livro e toque em “Anotar” para guardar um trecho.</p>
  return (
    <ul className="anotacoes anotacoes-de-todos">
      {todas.map(({ livro, anotacao }) => (
        <li key={anotacao.id}>
          <TextoAnotado anotacao={anotacao} />
          <Ligacao para={enderecoDoLivro(livro.id)} className="origem">
            {[livro.titulo, livro.autores?.join(', '), anotacao.pagina && `página ${numero(anotacao.pagina)}`].filter(Boolean).join(', ')}
          </Ligacao>
          {anotacao.tipo === 'citacao' && anotacao.texto && (
            <Ligacao para={enderecoDoCartao(livro.id, anotacao.id)} className="origem compartilhar">
              Criar cartão
            </Ligacao>
          )}
        </li>
      ))}
    </ul>
  )
}
