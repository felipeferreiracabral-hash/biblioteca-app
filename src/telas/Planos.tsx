import { useMemo, useRef, useState } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Barra } from '../componentes/Barra.tsx'
import { CampoDeTexto } from '../componentes/Campos.tsx'
import { useRegistrar } from '../componentes/Envio.tsx'
import { EscolherLivros } from '../componentes/EscolherLivros.tsx'
import { Icone } from '../componentes/Icone.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { LinhaDoLivro } from '../componentes/LinhaDoLivro.tsx'
import { useAcervo } from '../dados/acervo.ts'
import type { Livro } from '../dominio/livro.ts'
import { acrescentarAoPlano, apagarPlano, idDoPasso, moverNoPlano, passosDoPlano, type MudancaPessoal, type Pessoal, type Plano } from '../dominio/pessoal.ts'
import { contarLivros, numero, STATUS } from '../dominio/rotulos.ts'
import { useRolagem } from '../rolagem.ts'
import { abrir, enderecoDoPlano, voltar } from '../rota.ts'

const livrosDoPlano = (pessoal: Pessoal, plano: string, porId: Map<string, Livro>) =>
  passosDoPlano(pessoal, plano).flatMap((x) => porId.get(x.livro) ?? [])

function Progresso({ livros }: { livros: Livro[] }) {
  if (!livros.length) return <span className="nota">Ainda sem livros</span>
  const lidos = livros.filter((l) => l.status === 'lido').length
  return (
    <span className="progresso">
      <span className="avanco" aria-hidden="true">
        <span style={{ width: `${(lidos / livros.length) * 100}%` }} />
      </span>
      <span className="nota">
        {lidos === livros.length ? 'Plano concluído' : `${numero(lidos)} de ${contarLivros(livros.length)} ${lidos === 1 ? 'lido' : 'lidos'}`}
      </span>
    </span>
  )
}

export function Planos() {
  const { pessoal, porId } = useAcervo()
  const [registrar, falha] = useRegistrar()
  const [criando, setCriando] = useState(false)
  return (
    <>
      <Barra titulo="Planos de leitura" />
      <main className="conteudo editor">
        <Aviso />
        {!pessoal.planos.length && (
          <p className="vazio">Um plano é uma lista de livros em ordem, como “Clássicos franceses” ou “Para as férias”. Crie o primeiro.</p>
        )}
        <ul className="planos">
          {pessoal.planos.map((p) => {
            const livros = livrosDoPlano(pessoal, p.id, porId)
            const proximo = livros.find((l) => l.status !== 'lido')
            return (
              <li key={p.id}>
                <Ligacao para={enderecoDoPlano(p.id)}>
                  <span className="plano-nome">{p.nome}</span>
                  <Progresso livros={livros} />
                  {proximo && <span className="nota">A seguir: {proximo.titulo}</span>}
                </Ligacao>
              </li>
            )
          })}
        </ul>
        {falha && (
          <p className="erro" role="alert">
            {falha}
          </p>
        )}
      </main>
      <footer className="rodape">
        <button type="button" className="botao-principal" onClick={() => setCriando(true)}>
          Criar plano
        </button>
      </footer>
      {criando && (
        <NomeDoPlano
          titulo="Novo plano"
          aoFechar={() => setCriando(false)}
          aoSalvar={async (nome) => {
            const id = crypto.randomUUID()
            const guardou = await registrar({
              tipo: 'pessoal',
              livroId: `plano:${id}`,
              titulo: nome,
              pessoal: { planos: { [id]: { nome, criadoEm: new Date().toISOString() } } },
            })
            if (guardou) abrir(enderecoDoPlano(id))
          }}
        />
      )}
    </>
  )
}

function NomeDoPlano({ titulo, inicial = '', aoSalvar, aoFechar }: { titulo: string; inicial?: string; aoSalvar: (nome: string) => Promise<void>; aoFechar: () => void }) {
  const [nome, setNome] = useState(inicial)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  return (
    <dialog ref={(d) => void (d && !d.open && d.showModal())} aria-labelledby="titulo-plano" onClose={aoFechar}>
      <h2 id="titulo-plano">{titulo}</h2>
      <form
        className="formulario"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          const limpo = nome.replace(/\s+/g, ' ').trim()
          if (!limpo) return setErro('Dê um nome ao plano.')
          setSalvando(true)
          await aoSalvar(limpo)
          setSalvando(false)
          aoFechar()
        }}
      >
        <CampoDeTexto nome="nome" rotulo="Nome" valor={nome} erro={erro} aoMudar={(v) => {
            setNome(v)
            setErro('')
          }} />
        <button type="submit" className="botao-principal" disabled={salvando}>
          Salvar
        </button>
        <button type="button" className="botao" onClick={aoFechar}>
          Cancelar
        </button>
      </form>
    </dialog>
  )
}

function SemPlano() {
  return (
    <>
      <Barra titulo="Plano" />
      <main className="conteudo">
        <p className="vazio">Este plano não existe mais.</p>
      </main>
    </>
  )
}

export function TelaPlano({ id }: { id: string }) {
  const { pessoal } = useAcervo()
  const plano = pessoal.planos.find((p) => p.id === id)
  return plano ? <DetalheDoPlano plano={plano} /> : <SemPlano />
}

function DetalheDoPlano({ plano }: { plano: Plano }) {
  const { pessoal, porId } = useAcervo()
  useRolagem(enderecoDoPlano(plano.id))
  const [registrar, falha] = useRegistrar()
  const [renomeando, setRenomeando] = useState(false)
  const [arrumando, setArrumando] = useState(false)
  const exclusao = useRef<HTMLDialogElement>(null)
  const livros = livrosDoPlano(pessoal, plano.id, porId)
  const mudar = (mudanca: MudancaPessoal | undefined, titulo = plano.nome) =>
    mudanca ? registrar({ tipo: 'pessoal', livroId: `plano:${plano.id}`, titulo, pessoal: mudanca }) : Promise.resolve(false)
  return (
    <>
      <Barra titulo="Plano" manterRolagem />
      <main className="plano">
        <Aviso />
        <div className="autor-topo">
          <h2>{plano.nome}</h2>
          <Progresso livros={livros} />
        </div>
        {falha && (
          <p className="erro vazio" role="alert">
            {falha}
          </p>
        )}
        {livros.length > 1 && (
          <div className="ferramentas">
            <span />
            <button type="button" className="botao-texto" aria-pressed={arrumando} onClick={() => setArrumando(!arrumando)}>
              {arrumando ? 'Pronto' : 'Mudar a ordem ou retirar'}
            </button>
          </div>
        )}
        <ol className="lista">
          {livros.map((l, i) => (
            <LinhaDoLivro
              key={l.id}
              livro={l}
              detalhe={l.status === 'nao-lido' ? undefined : STATUS[l.status]}
              acao={
                (arrumando || livros.length === 1) && (
                  <span className="acoes-da-linha">
                    {livros.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="botao-icone"
                          disabled={i === 0}
                          aria-label={`Subir ${l.titulo}`}
                          onClick={() => void mudar(moverAteVizinho(pessoal, plano.id, livros, i, -1))}
                        >
                          <Icone nome="subir" />
                        </button>
                        <button
                          type="button"
                          className="botao-icone"
                          disabled={i === livros.length - 1}
                          aria-label={`Descer ${l.titulo}`}
                          onClick={() => void mudar(moverAteVizinho(pessoal, plano.id, livros, i, 1))}
                        >
                          <Icone nome="descer" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="botao-icone"
                      aria-label={`Retirar ${l.titulo} do plano`}
                      onClick={() => void mudar({ passos: { [idDoPasso(plano.id, l.id)]: null } })}
                    >
                      <Icone nome="fechar" />
                    </button>
                  </span>
                )
              }
            />
          ))}
        </ol>
        <div className="acoes conteudo">
          <Ligacao para={`${enderecoDoPlano(plano.id)}/livros`} className="botao">
            Acrescentar livros
          </Ligacao>
          <button type="button" className="botao" onClick={() => setRenomeando(true)}>
            Mudar o nome
          </button>
          <button type="button" className="botao botao-perigo" onClick={() => exclusao.current?.showModal()}>
            Apagar plano
          </button>
        </div>
      </main>
      {renomeando && (
        <NomeDoPlano
          titulo="Mudar o nome"
          inicial={plano.nome}
          aoFechar={() => setRenomeando(false)}
          aoSalvar={async (nome) => void (await mudar({ planos: { [plano.id]: { nome } } }, nome))}
        />
      )}
      <dialog ref={exclusao} aria-labelledby="titulo-apagar-plano">
        <h2 id="titulo-apagar-plano">Apagar este plano?</h2>
        <p>Os livros continuam na biblioteca.</p>
        <div className="dialogo-botoes">
          <button type="button" className="botao" onClick={() => exclusao.current?.close()}>
            Cancelar
          </button>
          <button
            type="button"
            className="botao botao-perigo"
            onClick={async () => {
              if (await mudar(apagarPlano(pessoal, plano.id))) voltar()
              else exclusao.current?.close()
            }}
          >
            Apagar
          </button>
        </div>
      </dialog>
    </>
  )
}

/** Livro excluído da biblioteca continua no plano, mas não aparece: a troca é com o vizinho visível. */
function moverAteVizinho(pessoal: Pessoal, plano: string, livros: Livro[], i: number, sentido: -1 | 1): MudancaPessoal | undefined {
  const visiveis = new Set(livros.map((l) => l.id))
  return moverNoPlano({ ...pessoal, passos: pessoal.passos.filter((x) => visiveis.has(x.livro)) }, plano, livros[i]!.id, sentido)
}

export function LivrosDoPlano({ id }: { id: string }) {
  const { pessoal } = useAcervo()
  const plano = pessoal.planos.find((p) => p.id === id)
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set())
  const [registrar, falha] = useRegistrar()
  const [salvando, setSalvando] = useState(false)
  const serve = useMemo(() => {
    const noPlano = new Set(passosDoPlano(pessoal, id).map((x) => x.livro))
    return (l: Livro) => !noPlano.has(l.id)
  }, [pessoal, id])
  if (!plano) return <SemPlano />
  return (
    <>
      <Barra titulo="Acrescentar livros" />
      <main className="conteudo editor">
        <p className="nota">Para o plano {plano.nome}, na ordem em que você marcar.</p>
        <EscolherLivros marcados={marcados} aoMudar={setMarcados} serve={serve} detalhe={(l) => (l.status === 'nao-lido' ? undefined : STATUS[l.status])} />
      </main>
      <footer className="rodape">
        {falha && (
          <p className="erro" role="alert">
            {falha}
          </p>
        )}
        <button
          type="button"
          className="botao-principal"
          disabled={!marcados.size || salvando}
          onClick={async () => {
            setSalvando(true)
            const guardou = await registrar({ tipo: 'pessoal', livroId: `plano:${id}`, titulo: plano.nome, pessoal: acrescentarAoPlano(pessoal, id, [...marcados]) })
            setSalvando(false)
            if (guardou) voltar()
          }}
        >
          {marcados.size ? `Acrescentar ${contarLivros(marcados.size)}` : 'Marque os livros'}
        </button>
      </footer>
    </>
  )
}

