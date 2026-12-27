import { useEffect, useMemo, useRef, useState } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Barra } from '../componentes/Barra.tsx'
import { CampoDeTexto } from '../componentes/Campos.tsx'
import { useRegistrar } from '../componentes/Envio.tsx'
import { Icone } from '../componentes/Icone.tsx'
import { Leitor } from '../componentes/Leitor.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { LinhaDoLivro } from '../componentes/LinhaDoLivro.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { buscarPorIsbn } from '../dados/catalogos.ts'
import { paraFormulario, parecido } from '../dominio/formulario.ts'
import { normalizarIsbn } from '../dominio/isbn.ts'
import type { Livro } from '../dominio/livro.ts'
import type { Desejo } from '../dominio/pessoal.ts'
import { guardarRascunho, lerRascunho } from '../rascunho.ts'
import { enderecoDoNovoComDesejo, ENDERECOS, substituir, voltar } from '../rota.ts'

const comprado = (livros: Livro[], d: Desejo) =>
  parecido(livros, { ...paraFormulario(), titulo: d.titulo, autores: d.autores ?? [], isbn: d.isbn ?? '' })?.livro

export function Desejos() {
  const { pessoal, porId } = useAcervo()
  const [registrar, falha] = useRegistrar()
  const lista = useMemo(() => {
    const livros = [...porId.values()]
    return [...pessoal.desejos].sort((a, b) => (b.criadoEm ?? '').localeCompare(a.criadoEm ?? '')).map((d) => ({ d, ja: comprado(livros, d) }))
  }, [pessoal, porId])
  return (
    <>
      <Barra titulo="Lista de desejos" />
      <main className="conteudo editor">
        <Aviso />
        <Ligacao para={`${ENDERECOS.desejos}/novo?escanear=1`} className="botao">
          <Icone nome="codigo" />
          Escanear na livraria
        </Ligacao>
        {!lista.length && <p className="vazio">Escaneie o código de barras de um livro. O aplicativo diz se você já o tem e, se não tiver, guarda aqui.</p>}
        {falha && (
          <p className="erro" role="alert">
            {falha}
          </p>
        )}
        <ul className="desejos">
          {lista.map(({ d, ja }) => (
            <li key={d.id}>
              <h2>{d.titulo}</h2>
              {(d.autores || d.editora) && <p className="nota">{[d.autores?.join(', '), d.editora].filter(Boolean).join(', ')}</p>}
              {ja && <p>Já está na sua biblioteca.</p>}
              <div className="desejo-botoes">
                {!ja && (
                  <Ligacao para={enderecoDoNovoComDesejo(d.id)} className="botao-texto">
                    Comprei
                  </Ligacao>
                )}
                <button
                  type="button"
                  className="botao-texto"
                  aria-label={`Tirar ${d.titulo} da lista`}
                  onClick={() => void registrar({ tipo: 'pessoal', livroId: `desejo:${d.id}`, titulo: d.titulo, pessoal: { desejos: { [d.id]: null } } })}
                >
                  Tirar da lista
                </button>
              </div>
            </li>
          ))}
        </ul>
      </main>
      <footer className="rodape">
        <Ligacao para={`${ENDERECOS.desejos}/novo`} className="botao-principal">
          Acrescentar livro
        </Ligacao>
      </footer>
    </>
  )
}

const VAZIO = { isbn: '', titulo: '', autor: '', editora: '' }
const CHAVE = 'desejo'

export function NovoDesejo({ escanear }: { escanear: boolean }) {
  const { porId, pessoal } = useAcervo()
  const [form, setForm] = useState(() => ({ ...VAZIO, ...lerRascunho<Partial<typeof VAZIO>>(CHAVE) }))
  const [lendo, setLendo] = useState(escanear && !form.titulo && !form.isbn)
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [registrar, falha] = useRegistrar()
  const pedido = useRef<AbortController>(undefined)
  const livros = useMemo(() => [...porId.values()], [porId])
  const autores = form.autor.split(',').map((a) => a.trim()).filter(Boolean)
  const jaTem = parecido(livros, { ...paraFormulario(), titulo: form.titulo, autores, isbn: form.isbn })
  const isbn = normalizarIsbn(form.isbn)
  const jaQuer = isbn && pessoal.desejos.some((d) => d.isbn === isbn)
  useEffect(() => () => pedido.current?.abort(), [])
  useEffect(() => guardarRascunho(CHAVE, Object.values(form).some(Boolean) ? form : {}), [form])
  const mudar = (parte: Partial<typeof VAZIO>) => setForm((f) => ({ ...f, ...parte }))

  async function procurar(codigo: string) {
    pedido.current?.abort()
    const controle = new AbortController()
    pedido.current = controle
    setLendo(false)
    setErro('')
    // O código é de outro livro: o que estava escrito não vale mais.
    setForm({ ...VAZIO, isbn: codigo })
    if (livros.some((l) => l.isbn === codigo)) return setBusca('')
    setBusca('Procurando os dados do livro…')
    const r = await buscarPorIsbn(codigo, controle.signal)
    if (controle.signal.aborted) return
    if (r.situacao !== 'achou')
      return setBusca(r.situacao === 'nada' ? 'Os catálogos não têm este livro. Digite o título.' : 'Não foi possível consultar os catálogos agora. Digite o título.')
    setBusca('')
    const { titulo = '', autores: nomes = [], editora = '' } = r.achado.campos
    // O que a pessoa digitou durante a busca fica.
    setForm((f) => ({ isbn: codigo, titulo: f.titulo || titulo, autor: f.autor || nomes.join(', '), editora: f.editora || editora }))
  }

  return (
    <>
      <Barra titulo="Quero este livro" />
      <main className="conteudo editor">
        <form
          id="desejo"
          className="formulario"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault()
            const titulo = form.titulo.replace(/\s+/g, ' ').trim()
            if (!titulo) return setErro('Digite o título.')
            const id = crypto.randomUUID()
            setSalvando(true)
            const guardou = await registrar({
              tipo: 'pessoal',
              livroId: `desejo:${id}`,
              titulo,
              pessoal: {
                desejos: {
                  [id]: {
                    titulo,
                    ...(autores.length ? { autores } : {}),
                    ...(form.editora.trim() ? { editora: form.editora.trim() } : {}),
                    ...(isbn ? { isbn } : {}),
                    criadoEm: new Date().toISOString(),
                  },
                },
              },
            })
            setSalvando(false)
            if (!guardou) return
            guardarRascunho(CHAVE, {})
            if (escanear) substituir(ENDERECOS.desejos)
            else voltar()
          }}
        >
          <button type="button" className="botao botao-leitor" onClick={() => setLendo(true)}>
            <Icone nome="codigo" />
            Escanear código de barras
          </button>
          {jaTem && (
            <section className="ja-tenho" role="status">
              <h2>{jaTem.motivo === 'isbn' ? 'Você já tem este livro' : 'Você já tem um livro parecido'}</h2>
              <ul className="lista">
                <LinhaDoLivro livro={jaTem.livro} detalhe={[jaTem.livro.editora, jaTem.livro.ano, jaTem.livro.local].filter(Boolean).join(', ')} />
              </ul>
            </section>
          )}
          {jaQuer && <p role="status">Este livro já está na sua lista de desejos.</p>}
          {busca && (
            <p className="nota" role="status">
              {busca}
            </p>
          )}
          <CampoDeTexto nome="titulo" rotulo="Título" valor={form.titulo} erro={erro} aoMudar={(titulo) => {
            mudar({ titulo })
            setErro('')
          }} />
          <CampoDeTexto nome="autor" rotulo="Autor" autoCapitalize="words" valor={form.autor} aoMudar={(autor) => mudar({ autor })} />
          <CampoDeTexto nome="editora" rotulo="Editora" autoCapitalize="words" valor={form.editora} aoMudar={(editora) => mudar({ editora })} />
          <CampoDeTexto
            nome="isbn"
            rotulo="ISBN"
            valor={form.isbn}
            aoMudar={(v) => mudar({ isbn: v })}
            ajuda={form.isbn.trim() && !isbn ? <p className="nota">Este ISBN não confere e não será guardado.</p> : undefined}
          />
          {falha && (
            <p className="erro" role="alert">
              {falha}
            </p>
          )}
        </form>
        {lendo && <Leitor aoLer={(codigo) => void procurar(codigo)} aoFechar={() => setLendo(false)} />}
      </main>
      <footer className="rodape">
        <button type="submit" form="desejo" className="botao-principal" disabled={salvando}>
          Guardar na lista
        </button>
      </footer>
    </>
  )
}
