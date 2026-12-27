import { useEffect, useRef, useState } from 'react'
import { Barra } from '../componentes/Barra.tsx'
import { CampoDeTexto } from '../componentes/Campos.tsx'
import { FotoDaPagina } from '../componentes/FotoDaPagina.tsx'
import { useRegistrar } from '../componentes/Envio.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { prepararFoto } from '../dados/foto.ts'
import { lerPagina } from '../dominio/diario.ts'
import type { Anotacao, Livro } from '../dominio/livro.ts'
import { guardarRascunho, lerRascunho } from '../rascunho.ts'
import { voltar } from '../rota.ts'

type Campos = { tipo: Anotacao['tipo']; texto: string; pagina: string }

export function Anotar({ livroId, id }: { livroId: string; id: string | undefined }) {
  const { porId } = useAcervo()
  // Parte do que havia ao abrir. Uma atualização no meio não apaga o que foi digitado.
  const [livro] = useState(() => porId.get(livroId))
  const anotacao = id ? livro?.anotacoes?.find((a) => a.id === id) : undefined
  if (livro && (!id || anotacao)) return <Editor livro={livro} anotacao={anotacao} />
  return (
    <>
      <Barra titulo="Anotação" />
      <main className="conteudo">
        <p className="vazio">{livro ? 'Esta anotação não existe mais.' : 'Este livro não está mais na base.'}</p>
      </main>
    </>
  )
}

function Editor({ livro, anotacao }: { livro: Livro; anotacao: Anotacao | undefined }) {
  const chave = `anotacao:${livro.id}:${anotacao?.id ?? 'nova'}`
  const [antes] = useState<Campos>(() => ({
    tipo: anotacao?.tipo ?? 'citacao',
    texto: anotacao?.texto ?? '',
    pagina: anotacao?.pagina ? String(anotacao.pagina) : '',
  }))
  const [campos, setCampos] = useState<Campos>(() => ({ ...antes, ...lerRascunho<Partial<Campos>>(chave) }))
  const [erros, setErros] = useState<{ texto?: string; pagina?: string; foto?: string }>({})
  const [salvando, setSalvando] = useState(false)
  const [foto, setFoto] = useState<{ imagem: Blob; endereco: string }>()
  const [semFoto, setSemFoto] = useState(false)
  const [preparando, setPreparando] = useState(false)
  const guardada = semFoto ? undefined : anotacao?.foto
  useEffect(() => () => void (foto && URL.revokeObjectURL(foto.endereco)), [foto])
  const [registrar, falha] = useRegistrar()
  const exclusao = useRef<HTMLDialogElement>(null)
  const saiu = useRef(false)
  // O celular pode fechar o aplicativo no meio de um texto longo.
  useEffect(() => {
    if (!saiu.current) guardarRascunho(chave, campos.texto !== antes.texto || campos.pagina !== antes.pagina ? campos : {})
  }, [chave, campos, antes])
  const mudar = (parte: Partial<Campos>) => setCampos((c) => ({ ...c, ...parte }))
  const citacao = campos.tipo === 'citacao'

  async function receberFoto(arquivo: File | undefined) {
    if (!arquivo) return
    setPreparando(true)
    try {
      // Maior que a capa, para as letras da página continuarem legíveis.
      const imagem = await prepararFoto(arquivo, 1600)
      setFoto({ imagem, endereco: URL.createObjectURL(imagem) })
      setErros({})
    } catch {
      setErros({ foto: 'Não foi possível abrir esta foto. Tente tirar outra ou escolher uma imagem JPEG.' })
    } finally {
      setPreparando(false)
    }
  }

  const gravar = async (mudanca: (Omit<Anotacao, 'id' | 'pagina' | 'foto'> & { pagina: number | null; foto?: string | null }) | null) => {
    setSalvando(true)
    const guardou = await registrar({
      tipo: 'editar',
      livroId: livro.id,
      titulo: livro.titulo,
      mudancas: {},
      anotacoes: { [anotacao?.id ?? crypto.randomUUID()]: mudanca },
      ...(mudanca && foto ? { foto: foto.imagem } : {}),
    })
    setSalvando(false)
    if (!guardou) return exclusao.current?.close()
    saiu.current = true
    guardarRascunho(chave, {})
    voltar()
  }

  return (
    <>
      <Barra titulo={anotacao ? 'Editar anotação' : 'Anotar'} />
      <main className="conteudo editor">
        <form
          id="anotar"
          className="formulario"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            const texto = campos.texto.trim()
            const lida = lerPagina(campos.pagina, livro.paginas)
            const achados: typeof erros = {
              ...(texto || foto || guardada ? {} : { texto: citacao ? 'Escreva o trecho do livro.' : 'Escreva a anotação.' }),
              ...('erro' in lida ? { pagina: lida.erro } : {}),
            }
            setErros(achados)
            if (achados.texto || 'erro' in lida || preparando) return
            void gravar({
              tipo: campos.tipo,
              texto,
              pagina: lida.pagina,
              criadaEm: anotacao?.criadaEm ?? new Date().toISOString(),
              // Nome novo a cada foto: os outros aparelhos não ficam com a anterior guardada.
              ...(foto ? { foto: `fotos/${crypto.randomUUID()}.jpg` } : semFoto ? { foto: null } : {}),
            })
          }}
        >
          <p className="nota">{livro.titulo}</p>
          <div className="situacao" role="group" aria-label="Tipo">
            <button type="button" aria-pressed={citacao} onClick={() => mudar({ tipo: 'citacao' })}>
              Citação
            </button>
            <button type="button" aria-pressed={!citacao} onClick={() => mudar({ tipo: 'anotacao' })}>
              Anotação
            </button>
          </div>
          <CampoDeTexto
            nome="texto"
            rotulo={citacao ? 'Trecho do livro' : 'O que você pensou'}
            linhas={8}
            valor={campos.texto}
            erro={erros.texto}
            aoMudar={(texto) => mudar({ texto })}
          />
          <CampoDeTexto
            nome="pagina"
            rotulo="Página (se quiser)"
            inputMode="numeric"
            valor={campos.pagina}
            erro={erros.pagina}
            aoMudar={(pagina) => mudar({ pagina })}
          />
          <fieldset className="foto">
            <legend>Foto da página (se quiser)</legend>
            {foto ? <img src={foto.endereco} alt="Foto escolhida" /> : guardada && <FotoDaPagina caminho={guardada} pagina={anotacao?.pagina} />}
            <div className="foto-botoes">
              {(['Tirar foto', 'Escolher da galeria'] as const).map((nome) => (
                <label key={nome} className="botao">
                  {preparando ? 'Preparando…' : nome}
                  <input
                    type="file"
                    accept="image/*"
                    {...(nome === 'Tirar foto' ? { capture: 'environment' as const } : {})}
                    className="so-leitor"
                    onChange={(e) => {
                      void receberFoto(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
              ))}
              {(foto || guardada) && (
                <button type="button" className="botao-texto" onClick={() => (foto ? setFoto(undefined) : setSemFoto(true))}>
                  Retirar a foto
                </button>
              )}
            </div>
            {erros.foto && (
              <p className="erro" role="alert">
                {erros.foto}
              </p>
            )}
          </fieldset>
          {falha && (
            <p className="erro" role="alert">
              {falha}
            </p>
          )}
        </form>
        {anotacao && (
          <button type="button" className="botao botao-perigo" onClick={() => exclusao.current?.showModal()}>
            Apagar
          </button>
        )}
      </main>
      <footer className="rodape">
        <button type="submit" form="anotar" className="botao-principal" disabled={salvando || preparando}>
          Salvar
        </button>
      </footer>
      <dialog ref={exclusao} aria-labelledby="titulo-apagar">
        <h2 id="titulo-apagar">{citacao ? 'Apagar esta citação?' : 'Apagar esta anotação?'}</h2>
        <p>O histórico do GitHub guarda uma cópia.</p>
        <div className="dialogo-botoes">
          <button type="button" className="botao" onClick={() => exclusao.current?.close()}>
            Cancelar
          </button>
          <button type="button" className="botao botao-perigo" disabled={salvando} onClick={() => void gravar(null)}>
            Apagar
          </button>
        </div>
      </dialog>
    </>
  )
}
