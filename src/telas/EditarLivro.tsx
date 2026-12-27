import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Barra } from '../componentes/Barra.tsx'
import { CampoDeEscolha, CampoDeLista, CampoDeTexto } from '../componentes/Campos.tsx'
import { Capa } from '../componentes/Capa.tsx'
import { Icone } from '../componentes/Icone.tsx'
import { Leitor } from '../componentes/Leitor.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { obterVocabulario, registrar, useAcervo } from '../dados/acervo.ts'
import { buscarPorIsbn, type Achado } from '../dados/catalogos.ts'
import { prepararFoto } from '../dados/foto.ts'
import type { Vocabulario } from '../dados/github.ts'
import {
  CAMPOS,
  dataDeHoje,
  diferencas,
  errosDe,
  fontesUsadas,
  livroNovo,
  paraFormulario,
  parecido,
  preencher,
  semDadosDeOutroLivro,
  valoresUsados,
  type Campo,
  type CampoDeLista as ListaDoFormulario,
  type Formulario,
} from '../dominio/formulario.ts'
import { normalizarIsbn } from '../dominio/isbn.ts'
import type { Livro } from '../dominio/livro.ts'
import type { Desejo } from '../dominio/pessoal.ts'
import { FORMATOS, maiuscula, nomeDoCampo, nomeDoIdioma } from '../dominio/rotulos.ts'
import { guardarRascunho, lerRascunho } from '../rascunho.ts'
import { enderecoDoLivro, substituir, voltar } from '../rota.ts'

const PRINCIPAIS: Campo[] = ['isbn', 'titulo', 'editora', 'paginas']
const IDIOMAS = ['pt', 'en', 'es', 'fr', 'it', 'de', 'la', 'grc', 'ja', 'ru']
const PESSOAS: (keyof Livro)[] = ['autores', 'tradutores', 'organizadores', 'ilustradores']

const caminhoDaCapa = (id: string) => `capas/${id.replace(/[^\w-]/g, '-')}.jpg`

/** Ao comprar um livro da lista de desejos, o cadastro já vem com os dados dele, e salvar o tira da lista. */
export function NovoLivro({ desejoId }: { desejoId: string | null }) {
  const { pessoal } = useAcervo()
  const [desejo] = useState(() => pessoal.desejos.find((d) => d.id === desejoId))
  return <Editor desejo={desejo} />
}

export function EditarLivro({ id }: { id: string }) {
  const { porId } = useAcervo()
  // O formulário parte do livro como ele estava ao abrir. Uma atualização no meio não apaga o que foi digitado.
  const [livro] = useState(() => porId.get(id))
  if (livro) return <Editor livro={livro} />
  return (
    <>
      <Barra titulo="Editar livro" />
      <main className="conteudo">
        <p className="vazio">Este livro não está mais na base.</p>
      </main>
    </>
  )
}

const escolher = (f: Formulario, campos: Campo[]) => Object.fromEntries(campos.map((c) => [c, f[c]])) as Partial<Formulario>

function Editor({ livro, desejo }: { livro?: Livro; desejo?: Desejo | undefined }) {
  const { porId } = useAcervo()
  const chave = livro?.id ?? (desejo ? `novo:${desejo.id}` : 'novo')
  const [antes] = useState(() => paraFormulario(livro))
  const [rascunho, setRascunho] = useState(() => lerRascunho(chave))
  const [form, setForm] = useState<Formulario>(() => {
    const { foto: _, achado: __, ...campos } = rascunho ?? {}
    const { titulo, autores, editora = '', isbn = '' } = desejo ?? {}
    return { ...antes, ...(titulo ? { titulo, autores: autores ?? [], editora, isbn } : {}), ...campos }
  })
  const [lendo, setLendo] = useState(false)
  const [busca, setBusca] = useState<{ buscando: boolean; mensagem: string; isbn: string; encontrado?: string | undefined }>()
  const pedido = useRef<AbortController>(undefined)
  /** Formulário mais recente, para a resposta da busca não desfazer o que foi digitado enquanto ela não vinha. */
  const atual = useRef(form)
  const achado = useRef<Achado | undefined>(rascunho?.achado)
  const temFoto = useRef(false)
  /** Texto ainda não confirmado em um campo de lista. */
  const digitando = useRef<{ campo?: ListaDoFormulario; texto: string }>({ texto: '' })
  const [foto, setFoto] = useState<{ imagem: Blob; endereco: string }>()
  const [semCapa, setSemCapa] = useState(false)
  const [preparando, setPreparando] = useState(false)
  const [erros, setErros] = useState<Partial<Record<Campo, string>>>({})
  const [falha, setFalha] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [detalhes, setDetalhes] = useState(
    () => livro !== undefined || desejo?.autores !== undefined || Object.keys(rascunho ?? {}).some((c) => c !== 'foto' && c !== 'achado' && !PRINCIPAIS.includes(c as Campo)),
  )
  const [vocabulario, setVocabulario] = useState<Vocabulario>()
  const formulario = useRef<HTMLFormElement>(null)

  useEffect(() => {
    let montado = true
    void obterVocabulario().then((v) => montado && setVocabulario(v))
    return () => void (montado = false)
  }, [])
  useEffect(() => () => pedido.current?.abort(), [])
  useEffect(() => () => void (foto && URL.revokeObjectURL(foto.endereco)), [foto])

  const livros = useMemo(() => [...porId.values()], [porId])
  const usados = useMemo(
    () => ({
      editoras: valoresUsados(livros, ['editora']),
      pessoas: valoresUsados(livros, PESSOAS),
      locais: valoresUsados(livros, ['local']),
      series: valoresUsados(livros, ['serie']),
      categorias: valoresUsados(livros, ['categorias']),
      etiquetas: valoresUsados(livros, ['etiquetas']),
      idiomas: [...new Set([...IDIOMAS, ...valoresUsados(livros, ['idiomas', 'idiomaOriginal'])])],
      generos: valoresUsados(livros, ['genero']),
      estantes: valoresUsados(livros, ['estante']),
      assuntos: valoresUsados(livros, ['assuntos']),
    }),
    [livros],
  )
  const repetido = useMemo(() => parecido(livros, form, livro?.id), [livros, form, livro])

  /** A foto é grande para o rascunho: ele só lembra que havia uma, para avisar. Lê tudo das referências, que não envelhecem. */
  function lembrar() {
    const novo = { ...atual.current }
    const { campo, texto } = digitando.current
    if (campo && texto.trim()) novo[campo] = [...novo[campo], texto]
    const mudados = CAMPOS.filter((c) => JSON.stringify(novo[c]) !== JSON.stringify(antes[c]))
    guardarRascunho(chave, {
      ...escolher(novo, mudados),
      ...(temFoto.current ? { foto: true } : {}),
      ...(achado.current && mudados.length ? { achado: achado.current } : {}),
    })
  }

  function mudar(campo: Campo, valor: string | string[]) {
    if (campo === digitando.current.campo) digitando.current = { texto: '' }
    const certo = semDadosDeOutroLivro({ ...atual.current, [campo]: valor }, achado.current)
    atual.current = certo.form
    achado.current = certo.achado
    setForm(certo.form)
    lembrar()
    if (erros[campo]) setErros({ ...erros, [campo]: undefined })
  }

  async function buscarDados(isbn: string) {
    pedido.current?.abort()
    const controle = new AbortController()
    pedido.current = controle
    setBusca({ buscando: true, mensagem: 'Procurando os dados do livro…', isbn })
    const resultado = await buscarPorIsbn(isbn, controle.signal)
    if (controle.signal.aborted) return
    // A pessoa mudou o ISBN durante a busca: estes dados são de outro livro.
    if (normalizarIsbn(atual.current.isbn) !== isbn) return setBusca(undefined)
    const novos = resultado.situacao === 'achou' ? resultado.achado : undefined
    let preenchidos: Partial<Formulario> = {}
    // Sem resposta, o que uma busca anterior do mesmo livro trouxe continua valendo.
    if (novos) {
      const preenchido = preencher(atual.current, novos.campos, achado.current?.campos, usados)
      preenchidos = preenchido.preenchidos
      atual.current = preenchido.form
      achado.current = { ...novos, campos: preenchidos }
      setForm(preenchido.form)
      setErros({})
      setDetalhes(true)
      lembrar()
    }
    setBusca({
      buscando: false,
      isbn,
      encontrado: novos?.isbn,
      mensagem: novos
        ? `Dados encontrados. Confira com o livro antes de salvar.${novos.autoresIncertos && preenchidos.autores ? ' A lista de autores pode incluir quem traduziu ou organizou: retire quem não escreveu.' : ''}`
        : resultado.situacao === 'nada'
          ? 'Os catálogos não têm este livro. Digite o título, e o Claude procura o resto depois.'
          : 'Não foi possível consultar os catálogos agora. Tente de novo, ou digite o título e salve.',
    })
  }

  function receberCodigo(isbn: string) {
    setLendo(false)
    mudar('isbn', isbn)
    void buscarDados(isbn)
  }

  async function receberFoto(arquivo: File | undefined) {
    if (!arquivo) return
    setPreparando(true)
    setFalha('')
    try {
      const imagem = await prepararFoto(arquivo)
      setFoto({ imagem, endereco: URL.createObjectURL(imagem) })
      setSemCapa(false)
      temFoto.current = true
      lembrar()
    } catch {
      setFalha('Não foi possível abrir esta foto. Tente tirar outra ou escolher uma imagem JPEG.')
    } finally {
      setPreparando(false)
    }
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    if (salvando || preparando) return
    const encontrados = errosDe(antes, form)
    setErros(encontrados)
    const primeiro = CAMPOS_NA_TELA.find((c) => encontrados[c])
    if (primeiro) {
      if (!PRINCIPAIS.includes(primeiro)) setDetalhes(true)
      // Depois de o React abrir "Mais dados", se foi preciso.
      setTimeout(() => formulario.current?.querySelector<HTMLElement>(`[name="${primeiro}"]`)?.focus())
      return
    }
    setSalvando(true)
    setFalha('')
    try {
      if (livro) await salvarEdicao(livro)
      else await salvarNovo()
    } catch (e) {
      setFalha(e instanceof Error ? e.message : 'Não foi possível salvar.')
      setSalvando(false)
    }
  }

  async function salvarNovo() {
    const id = crypto.randomUUID()
    const novo = comClassificacao(livroNovo(form, id, dataDeHoje())) as Livro
    if (foto) novo.capa = caminhoDaCapa(id)
    const fontes = achado.current && fontesUsadas(form, achado.current)
    if (fontes) novo.fontes = fontes
    // Sem correção da pessoa, fica a dúvida, que também permite à pesquisa do Claude corrigir a lista.
    if (fontes?.autores && achado.current?.autoresIncertos) novo.revisar = ['confirmar o autor: a lista do catálogo pode incluir quem traduziu ou organizou']
    await registrar({ tipo: 'adicionar', livroId: id, titulo: novo.titulo, livro: novo, ...(foto ? { foto: foto.imagem } : {}) })
    // O livro já está guardado. Se isto falhar, a lista avisa que ele já está na biblioteca.
    if (desejo)
      await registrar({ tipo: 'pessoal', livroId: `desejo:${desejo.id}`, titulo: desejo.titulo, pessoal: { desejos: { [desejo.id]: null } } }).catch(() => undefined)
    guardarRascunho(chave, {})
    substituir(enderecoDoLivro(id))
  }

  async function salvarEdicao(original: Livro) {
    const mudancas = comClassificacao(diferencas(antes, form)) as Partial<Record<keyof Livro, unknown>>
    if (foto) mudancas.capa = caminhoDaCapa(original.id)
    else if (semCapa) mudancas.capa = null
    if (Object.keys(mudancas).length)
      await registrar({
        tipo: 'editar',
        livroId: original.id,
        titulo: typeof mudancas.titulo === 'string' ? mudancas.titulo : original.titulo,
        mudancas,
        ...(foto ? { foto: foto.imagem } : {}),
      })
    guardarRascunho(chave, {})
    voltar()
  }

  /** A CDD acompanha o primeiro assunto do vocabulário. */
  function comClassificacao(campos: Record<string, unknown> | Livro) {
    const { assuntos } = campos as { assuntos?: string[] | null }
    if (assuntos === undefined || !vocabulario) return campos
    const cdd = assuntos?.[0] ? vocabulario.assuntos[assuntos[0]] : undefined
    return cdd ? { ...campos, cdd } : livro?.cdd ? { ...campos, cdd: null } : campos
  }

  const campo = (nome: Campo) => ({ nome, rotulo: nomeDoCampo(nome), erro: erros[nome] })
  const texto = (nome: Exclude<Campo, ListaDoFormulario>) => ({
    ...campo(nome),
    valor: form[nome],
    aoMudar: (v: string) => mudar(nome, v),
  })
  const lista = (nome: ListaDoFormulario) => ({
    ...campo(nome),
    valores: form[nome],
    aoMudar: (v: string[]) => mudar(nome, v),
    aoDigitar: (v: string) => {
      digitando.current = { campo: nome, texto: v }
      lembrar()
    },
  })
  const avisoDeRepetido = (motivo: 'isbn' | 'titulo') =>
    repetido?.motivo === motivo && (
      <p className="nota" role="status">
        {motivo === 'isbn' ? 'Você já tem um livro com este ISBN: ' : 'Você já tem um livro parecido: '}
        <Ligacao para={enderecoDoLivro(repetido.livro.id)}>{repetido.livro.titulo}</Ligacao>
        {repetido.livro.editora ? `, ${repetido.livro.editora}` : ''}. Pode salvar mesmo assim, se for outra edição ou outro
        exemplar.
      </p>
    )
  const isbnPronto = livro ? null : normalizarIsbn(form.isbn)
  const temCapa = !semCapa && livro?.capa

  return (
    <>
      <Barra titulo={livro ? 'Editar livro' : 'Novo livro'} />
      <main className="conteudo editor">
        {/* Atualizar no meio do cadastro perderia a foto escolhida. */}
        <Aviso versao={false} />
        {rascunho && (
          <div className="conferir" role="status">
            <p>
              {Object.keys(rascunho).some((c) => c !== 'foto' && c !== 'achado') && 'Recuperamos o que você tinha digitado. '}
              {rascunho.foto && 'A foto não foi guardada: escolha de novo.'}
            </p>
            <button
              type="button"
              className="botao-texto"
              onClick={() => {
                pedido.current?.abort()
                atual.current = antes
                setForm(antes)
                achado.current = undefined
                setBusca(undefined)
                setErros({})
                setRascunho(undefined)
                guardarRascunho(chave, {})
              }}
            >
              Começar do zero
            </button>
          </div>
        )}
        <form id="livro" ref={formulario} className="formulario" onSubmit={(e) => void salvar(e)} noValidate>
          {!livro && (
            <button type="button" className="botao botao-leitor" onClick={() => setLendo(true)}>
              <Icone nome="codigo" />
              Escanear código de barras
            </button>
          )}
          <CampoDeTexto
            {...texto('isbn')}
            inputMode="text"
            autoCapitalize="characters"
            ajuda={
              <>
                {avisoDeRepetido('isbn')}
                {!livro && (
                  <p className="nota" role="status">
                    {busca && (busca.buscando || busca.isbn === isbnPronto) ? busca.mensagem : ''}
                  </p>
                )}
                {isbnPronto && !busca?.buscando && busca?.encontrado !== isbnPronto && (
                  <button type="button" className="botao-texto" onClick={() => void buscarDados(isbnPronto)}>
                    {busca?.isbn === isbnPronto ? 'Procurar de novo' : 'Procurar os dados deste ISBN'}
                  </button>
                )}
              </>
            }
          />
          <CampoDeTexto {...texto('titulo')} ajuda={avisoDeRepetido('titulo')} />
          <CampoDeTexto {...texto('editora')} sugestoes={usados.editoras} autoCapitalize="words" />
          <CampoDeTexto {...texto('paginas')} inputMode="numeric" />

          <fieldset className="foto">
            <legend>Foto da capa</legend>
            {foto ? (
              <img src={foto.endereco} alt="Foto escolhida para a capa" />
            ) : (
              temCapa && <Capa livro={livro} destaque />
            )}
            <div className="foto-botoes">
              <label className="botao">
                {preparando ? 'Preparando…' : 'Tirar foto'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="so-leitor"
                  onChange={(e) => {
                    void receberFoto(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              <label className="botao">
                Escolher da galeria
                <input
                  type="file"
                  accept="image/*"
                  className="so-leitor"
                  onChange={(e) => {
                    void receberFoto(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              {(foto || temCapa) && (
                <button type="button" className="botao-texto" onClick={() => {
                  if (!foto) return setSemCapa(true)
                  setFoto(undefined)
                  temFoto.current = false
                  lembrar()
                }}>
                  Retirar a foto
                </button>
              )}
            </div>
          </fieldset>

          <details open={detalhes} onToggle={(e) => setDetalhes(e.currentTarget.open)}>
            <summary>Mais dados</summary>
            <div className="formulario">
              <CampoDeLista {...lista('autores')} sugestoes={usados.pessoas} />
              <CampoDeTexto {...texto('subtitulo')} />
              <CampoDeTexto {...texto('ano')} inputMode="numeric" />
              <CampoDeLista
                {...lista('idiomas')}
                opcoes={usados.idiomas.map((i) => [i, nomeDoIdioma(i)])}
                nomeDe={nomeDoIdioma}
              />
              <CampoDeEscolha {...texto('formato')} opcoes={Object.entries(FORMATOS)} vazio="Não informado" />
              <CampoDeEscolha
                {...texto('estante')}
                opcoes={(vocabulario?.estantes?.length ? vocabulario.estantes : usados.estantes).map((e) => [e, e])}
                vazio="Não informado"
              />
              <CampoDeTexto {...texto('local')} sugestoes={usados.locais} />
              <CampoDeEscolha
                {...texto('genero')}
                opcoes={(vocabulario?.generos ?? usados.generos).map((g) => [g, maiuscula(g)])}
                vazio="Não informado"
              />
              <CampoDeLista
                {...lista('assuntos')}
                opcoes={(vocabulario ? Object.keys(vocabulario.assuntos) : usados.assuntos).map((a) => [a, a])}
              />
              <CampoDeLista {...lista('tradutores')} sugestoes={usados.pessoas} />
              <CampoDeLista {...lista('organizadores')} sugestoes={usados.pessoas} />
              <CampoDeLista {...lista('ilustradores')} sugestoes={usados.pessoas} />
              <CampoDeTexto {...texto('serie')} sugestoes={usados.series} />
              <CampoDeTexto {...texto('volume')} />
              <CampoDeTexto {...texto('tituloOriginal')} />
              <CampoDeEscolha
                {...texto('idiomaOriginal')}
                opcoes={usados.idiomas.map((i) => [i, nomeDoIdioma(i)])}
                vazio="Não informado"
              />
              <CampoDeTexto {...texto('anoOriginal')} />
              <CampoDeLista {...lista('etiquetas')} sugestoes={usados.etiquetas} />
              <CampoDeLista {...lista('categorias')} sugestoes={usados.categorias} />
              <CampoDeTexto {...texto('exemplares')} inputMode="numeric" />
              <CampoDeTexto {...texto('resumo')} linhas={4} />
              <CampoDeTexto {...texto('descricao')} linhas={6} />
            </div>
          </details>
        </form>
        {lendo && <Leitor aoLer={receberCodigo} aoFechar={() => setLendo(false)} />}
      </main>
      <footer className="rodape">
        {falha && (
          <p className="erro" role="alert">
            {falha}
          </p>
        )}
        <button type="submit" form="livro" className="botao-principal" disabled={salvando || preparando}>
          {preparando ? 'Preparando a foto…' : salvando ? 'Salvando…' : 'Salvar'}
        </button>
      </footer>
    </>
  )
}

const CAMPOS_NA_TELA: Campo[] = [...PRINCIPAIS, ...CAMPOS.filter((c) => !PRINCIPAIS.includes(c))]
