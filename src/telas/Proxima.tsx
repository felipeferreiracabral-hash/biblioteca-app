import { useMemo, useState } from 'react'
import { Barra } from '../componentes/Barra.tsx'
import { Capa } from '../componentes/Capa.tsx'
import { useRegistrar } from '../componentes/Envio.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { mudarSituacao } from '../dominio/diario.ts'
import { dataDeHoje } from '../dominio/formulario.ts'
import { candidatos, sortear, TAMANHOS, type Tamanho } from '../dominio/proxima.ts'
import { contarLivros, numero } from '../dominio/rotulos.ts'
import { guardarRascunho, lerRascunho } from '../rascunho.ts'
import { enderecoDoLivro, substituir } from '../rota.ts'

interface Escolha {
  estante: string
  tamanho: Tamanho
  /** Livros já sorteados com esta escolha. O último é o que está na tela. */
  sairam: string[]
}
const CHAVE = 'proxima'

export function Proxima() {
  const { porId, estantes } = useAcervo()
  // Guardada para o voltar da tela do livro não perder o sorteio.
  const [escolha, setEscolha] = useState<Escolha>(() => lerRascunho<Escolha>(CHAVE) ?? { estante: '', tamanho: 'qualquer', sairam: [] })
  const [registrar, falha] = useRegistrar()
  const [salvando, setSalvando] = useState(false)
  const { estante, tamanho, sairam } = escolha
  const mudar = (parte: Partial<Escolha>) => {
    const nova = { ...escolha, ...parte }
    setEscolha(nova)
    guardarRascunho(CHAVE, nova)
  }
  const livros = useMemo(() => candidatos(porId.values(), estante, tamanho), [porId, estante, tamanho])
  const nomes = useMemo(() => {
    const usadas = new Set(candidatos(porId.values(), '', 'qualquer').flatMap((l) => l.estante ?? []))
    return [...estantes.filter((e) => usadas.has(e)), ...[...usadas].filter((e) => !estantes.includes(e)).sort()]
  }, [porId, estantes])
  const sorteado = livros.find((l) => l.id === sairam.at(-1))
  const sortearUm = () => {
    const l = sortear(livros, sairam, Math.random())
    if (!l) return
    // Depois de todos saírem, a volta recomeça.
    const restam = livros.some((x) => !sairam.includes(x.id))
    mudar({ sairam: restam ? [...sairam, l.id] : [l.id] })
    window.scrollTo(0, 0)
  }

  return (
    <>
      <Barra titulo="O que ler agora" />
      <main className="conteudo proxima editor">
        <div aria-live="polite">
        {sorteado && (
          <article className="sorteado" key={sorteado.id}>
            <Capa livro={sorteado} destaque />
            <h2>{sorteado.titulo}</h2>
            <p className="nota">
              {[sorteado.autores?.join(', '), sorteado.paginas && `${numero(sorteado.paginas)} páginas`].filter(Boolean).join(', ')}
            </p>
            {sorteado.resumo && <p className="resumo">{sorteado.resumo}</p>}
            <div className="acoes">
              <button
                type="button"
                className="botao"
                disabled={salvando}
                onClick={async () => {
                  setSalvando(true)
                  const mudanca = mudarSituacao(sorteado, 'lendo', dataDeHoje(), crypto.randomUUID())
                  const guardou = await registrar({ tipo: 'editar', livroId: sorteado.id, titulo: sorteado.titulo, ...mudanca })
                  setSalvando(false)
                  if (guardou) substituir(enderecoDoLivro(sorteado.id))
                }}
              >
                Começar a ler
              </button>
              <Ligacao para={enderecoDoLivro(sorteado.id)} className="botao">
                Ver o livro
              </Ligacao>
            </div>
            {falha && (
              <p className="erro" role="alert">
                {falha}
              </p>
            )}
          </article>
        )}
        </div>
        <div className="formulario">
          {!sorteado && <p>Escolha o que está com vontade de ler, e o aplicativo sorteia um dos seus não lidos.</p>}
          <div className="campo">
            <span className="rotulo" id="tamanho">
              Tamanho
            </span>
            <div className="situacao" role="group" aria-labelledby="tamanho">
              {(Object.entries(TAMANHOS) as [Tamanho, (typeof TAMANHOS)[Tamanho]][]).map(([valor, { nome }]) => (
                <button key={valor} type="button" aria-pressed={tamanho === valor} onClick={() => mudar({ tamanho: valor, sairam: [] })}>
                  {nome}
                </button>
              ))}
            </div>
            <p className="nota">Curto vai até 199 páginas. Longo começa em 400.</p>
          </div>
          {nomes.length > 0 && (
            <label>
              Estante
              <select value={estante} onChange={(e) => mudar({ estante: e.target.value, sairam: [] })}>
                <option value="">Todas</option>
                {nomes.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </main>
      <footer className="rodape">
        <button type="button" className="botao-principal" disabled={!livros.length} onClick={sortearUm}>
          {!livros.length ? 'Nenhum não lido assim' : sorteado ? 'Sortear outro' : `Sortear entre ${contarLivros(livros.length)}`}
        </button>
      </footer>
    </>
  )
}
