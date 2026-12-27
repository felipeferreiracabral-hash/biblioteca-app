import { useMemo, useState } from 'react'
import { Barra } from '../componentes/Barra.tsx'
import { CampoDeEscolha, CampoDeTexto } from '../componentes/Campos.tsx'
import { Capa } from '../componentes/Capa.tsx'
import { useRegistrar } from '../componentes/Envio.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { pendencias, semEndereco, type CampoSugerido, type Duvida, type Pendencia } from '../dominio/conferencia.ts'
import { diferencas, errosDe, paraFormulario, type Campo } from '../dominio/formulario.ts'
import type { Livro } from '../dominio/livro.ts'
import { contarLivros, maiuscula, nomeDoCampo, nomeDoIdioma } from '../dominio/rotulos.ts'
import { enderecoDeEdicao, enderecoDoLivro } from '../rota.ts'

export function Conferir() {
  const { porId, conferidaEm } = useAcervo()
  const [pulados, setPulados] = useState<string[]>([])
  // Resolver uma dúvida pode mudar a ordem: o livro da tela continua até a pessoa terminar com ele.
  const [atual, setAtual] = useState<string>()
  const lista = useMemo(() => pendencias(porId.values()), [porId])
  const p = lista.find((x) => x.livro.id === atual) ?? lista.find((x) => !pulados.includes(x.livro.id))
  const pular = () => {
    if (!p) return
    setPulados([...pulados, p.livro.id])
    setAtual(undefined)
    window.scrollTo(0, 0)
  }
  return (
    <>
      <Barra titulo="Conferência rápida" />
      <main className="conteudo editor">
        {p ? (
          <Cartao key={p.livro.id} pendencia={p} aoMexer={() => setAtual(p.livro.id)} />
        ) : (
          <div className="vazio">
            <p>
              {!conferidaEm ? 'Os livros ainda não foram baixados.' : lista.length ? 'Você chegou ao fim. O que foi pulado continua à espera.' : 'Tudo conferido. Nenhum livro com dúvida ou dado faltando.'}
            </p>
            {lista.length > 0 && (
              <button type="button" className="botao" onClick={() => setPulados([])}>
                Ver os pulados
              </button>
            )}
          </div>
        )}
      </main>
      {p && (
        <footer className="rodape">
          <button type="button" className="botao" onClick={pular}>
            Pular este livro
          </button>
          <p className="nota">{lista.length === 1 ? 'Falta 1 livro' : `Faltam ${contarLivros(lista.length)}`}</p>
        </footer>
      )}
    </>
  )
}

const mostrar = (campo: CampoSugerido, valor: unknown): string =>
  Array.isArray(valor) ? valor.map((v) => (campo === 'idiomas' ? nomeDoIdioma(String(v)) : String(v))).join(', ') : String(valor)

function Cartao({ pendencia: { livro, duvidas, faltam }, aoMexer }: { pendencia: Pendencia; aoMexer: () => void }) {
  const [registrar, falha] = useRegistrar()
  const [ocupado, setOcupado] = useState(false)
  const gravar = async (mudancas: Partial<Record<keyof Livro, unknown>>, conferidas: string[] = []) => {
    if (ocupado) return
    setOcupado(true)
    aoMexer()
    const titulo = typeof mudancas.titulo === 'string' ? mudancas.titulo : livro.titulo
    await registrar({ tipo: 'editar', livroId: livro.id, titulo, mudancas, ...(conferidas.length ? { conferidas } : {}) })
    setOcupado(false)
  }
  return (
    <article className="cartao-de-conferir">
      <div className="conferir-topo">
        <Capa livro={livro} />
        <div>
          <h2>{livro.titulo}</h2>
          <p className="nota">{[livro.autores?.join(', '), livro.editora].filter(Boolean).join(', ') || 'Autor não informado'}</p>
          <Ligacao para={enderecoDoLivro(livro.id)} className="origem">
            Ver o livro
          </Ligacao>
        </div>
      </div>
      {duvidas.map((d) => (
        <Pergunta key={d.texto} livro={livro} duvida={d} ocupado={ocupado} gravar={gravar} />
      ))}
      {faltam.length > 0 && <Faltantes key={faltam.join()} livro={livro} faltam={faltam} ocupado={ocupado} gravar={gravar} />}
      {falha && (
        <p className="erro" role="alert">
          {falha}
        </p>
      )}
    </article>
  )
}

type Gravar = (mudancas: Partial<Record<keyof Livro, unknown>>, conferidas?: string[]) => Promise<void>

function Pergunta({ livro, duvida: { texto, sugestao }, ocupado, gravar }: { livro: Livro; duvida: Duvida; ocupado: boolean; gravar: Gravar }) {
  if (!sugestao)
    return (
      <section className="pergunta">
        <p>{maiuscula(semEndereco(texto))}.</p>
        <div className="acoes">
          <button type="button" className="botao" disabled={ocupado} onClick={() => void gravar({}, [texto])}>
            Está certo assim
          </button>
          <Ligacao para={enderecoDeEdicao(livro.id)} className="botao">
            Corrigir
          </Ligacao>
        </div>
      </section>
    )
  const { campo, valor } = sugestao
  const antes = livro[campo]
  const vazio = antes === undefined || (Array.isArray(antes) && !antes.length)
  return (
    <section className="pergunta">
      <h3>{nomeDoCampo(campo)}</h3>
      <p>
        {vazio ? 'Está vazio.' : `Está como ${mostrar(campo, antes)}.`} A pesquisa sugere <strong>{mostrar(campo, valor)}</strong>. Confira no seu exemplar.
      </p>
      <div className="acoes">
        <button type="button" className="botao botao-claro" disabled={ocupado} onClick={() => void gravar({ [campo]: valor }, [texto])}>
          {campo === 'titulo' || campo === 'editora' || campo === 'tradutores' ? 'Usar a sugestão' : `É ${mostrar(campo, valor)}`}
        </button>
        <button type="button" className="botao" disabled={ocupado} onClick={() => void gravar({}, [texto])}>
          {vazio ? 'Deixar vazio' : 'Manter como está'}
        </button>
      </div>
    </section>
  )
}

/** Só o que se lê de relance no livro. O resto fica para a edição completa. */
function Faltantes({ livro, faltam, ocupado, gravar }: { livro: Livro; faltam: string[]; ocupado: boolean; gravar: Gravar }) {
  const [antes] = useState(() => paraFormulario(livro))
  const [form, setForm] = useState(antes)
  const [autor, setAutor] = useState('')
  const [erros, setErros] = useState<Partial<Record<Campo, string>>>({})
  return (
    <form
      className="formulario pergunta"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const autores = autor.split(',').map((a) => a.trim()).filter(Boolean)
        const novo = autores.length ? { ...form, autores } : form
        const achados = errosDe(antes, novo)
        setErros(achados)
        const mudancas = diferencas(antes, novo)
        if (!Object.keys(achados).length && Object.keys(mudancas).length) void gravar(mudancas)
      }}
    >
      <h3>O que falta</h3>
      {faltam.includes('autores') && <CampoDeTexto nome="autores" rotulo="Autor" autoCapitalize="words" valor={autor} aoMudar={setAutor} />}
      {(['editora', 'ano', 'paginas'] as const).map(
        (c) =>
          faltam.includes(c) && (
            <CampoDeTexto
              key={c}
              nome={c}
              rotulo={c === 'ano' ? 'Ano da edição' : nomeDoCampo(c)}
              inputMode={c === 'editora' ? 'text' : 'numeric'}
              valor={form[c]}
              erro={erros[c]}
              aoMudar={(v) => setForm({ ...form, [c]: v })}
            />
          ),
      )}
      {faltam.includes('idiomas') && (
        <CampoDeEscolha
          nome="idiomas"
          rotulo="Idioma"
          vazio="Não informado"
          opcoes={['pt', 'en', 'es', 'fr', 'it', 'la'].map((i) => [i, nomeDoIdioma(i)])}
          valor={form.idiomas[0] ?? ''}
          aoMudar={(v) => setForm({ ...form, idiomas: v ? [v] : [] })}
        />
      )}
      <p className="nota">Preencha só o que estiver no livro. O ano costuma estar no verso da folha de rosto.</p>
      <button type="submit" className="botao botao-claro" disabled={ocupado}>
        Salvar
      </button>
    </form>
  )
}
