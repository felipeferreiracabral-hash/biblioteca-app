import { useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Barra } from '../componentes/Barra.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { LivroDePe } from '../componentes/LivroDePe.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { useCapa, type Foto } from '../dados/capas.ts'
import { dia } from '../datas.ts'
import { alternarOpcao, CONSULTA_VAZIA, type ChaveFaceta } from '../dominio/filtros.ts'
import type { Livro } from '../dominio/livro.ts'
import { faixaPara, paletaDoLivro, tintaSobre } from '../dominio/marcador.ts'
import { FORMATOS, nomeDaNota, nomeDoCampo, nomeDoIdioma, numero, STATUS } from '../dominio/rotulos.ts'
import { enderecoDoAcervo } from '../rota.ts'

export function TelaLivro({ id }: { id: string }) {
  const { porId, conferidaEm } = useAcervo()
  const livro = porId.get(id)
  const elemento = useRef<HTMLDivElement>(null)
  const foto = useCapa(livro?.capa, elemento)
  const faixa = livro && faixaPara(foto?.cor ?? paletaDoLivro(livro).fundo)
  return (
    <div
      className={faixa ? 'tela-livro' : undefined}
      style={faixa ? ({ '--faixa': faixa, '--sobre-faixa': tintaSobre(faixa) } as CSSProperties) : undefined}
    >
      <Barra titulo="Livro" />
      <main className="conteudo">
        <Aviso />
        {livro ? (
          <Ficha livro={livro} foto={foto} elemento={elemento} />
        ) : (
          <p className="vazio">{conferidaEm ? 'Este livro não está mais na base.' : 'Os livros ainda não foram baixados.'}</p>
        )}
      </main>
    </div>
  )
}

/** Cada valor leva aos outros livros com o mesmo dado. */
function Valores({ chave, valores }: { chave: ChaveFaceta; valores?: string[] | undefined }) {
  if (!valores?.length) return null
  return (
    <span className="valores">
      {valores.map((v) => (
        <Ligacao key={v} para={enderecoDoAcervo(alternarOpcao(CONSULTA_VAZIA, chave, v))}>
          {chave === 'idioma' || chave === 'original' ? nomeDoIdioma(v) : v}
        </Ligacao>
      ))}
    </span>
  )
}

function Fonte({ endereco }: { endereco: string }) {
  let url: URL | undefined
  try {
    url = new URL(endereco)
  } catch {
    // A fonte pode ser um texto, como "ficha catalográfica na foto".
  }
  if (url?.protocol !== 'https:' && url?.protocol !== 'http:') return <span className="fonte">Fonte: {endereco}</span>
  return (
    <a className="fonte" href={url.href} target="_blank" rel="noopener noreferrer">
      Fonte: {url.hostname.replace(/^www\./, '')}
    </a>
  )
}

function Ficha({ livro: l, foto, elemento }: { livro: Livro; foto: Foto | undefined; elemento: RefObject<HTMLDivElement | null> }) {
  const dados: [campo: keyof Livro, valor: ReactNode][] = [
    ['editora', <Valores chave="editora" valores={l.editora ? [l.editora] : []} />],
    ['ano', l.ano],
    ['paginas', l.paginas && numero(l.paginas)],
    ['isbn', l.isbn],
    ['formato', l.formato && (FORMATOS[l.formato] ?? l.formato)],
    ['idiomas', <Valores chave="idioma" valores={l.idiomas} />],
    ['tradutores', <Valores chave="tradutor" valores={l.tradutores} />],
    ['organizadores', l.organizadores?.join(', ')],
    ['ilustradores', l.ilustradores?.join(', ')],
    ['serie', l.serie],
    ['volume', l.volume],
    ['tituloOriginal', l.tituloOriginal],
    ['idiomaOriginal', <Valores chave="original" valores={l.idiomaOriginal ? [l.idiomaOriginal] : []} />],
    ['anoOriginal', l.anoOriginal],
    ['genero', <Valores chave="genero" valores={l.genero ? [l.genero] : []} />],
    ['assuntos', <Valores chave="assunto" valores={l.assuntos} />],
    ['cdd', l.cdd],
    ['categorias', l.categorias?.join(', ')],
    ['etiquetas', <Valores chave="etiqueta" valores={l.etiquetas} />],
  ]
  const preenchidos = dados.filter(([campo]) => {
    const valor = l[campo]
    return valor !== undefined && valor !== '' && !(Array.isArray(valor) && !valor.length)
  })
  // Fontes de campos que aparecem fora da lista, como título e capa.
  const outrasFontes = Object.entries(l.fontes ?? {}).filter(([campo]) => !preenchidos.some(([c]) => c === campo))
  const naoEncontrados = l.pesquisa?.naoEncontrados ?? []

  return (
    <article className="ficha">
      <div className="ficha-topo">
        <LivroDePe livro={l} foto={foto} elemento={elemento} />
        <div className="ficha-nome">
          <h2>{l.titulo}</h2>
          {l.subtitulo && <p className="subtitulo">{l.subtitulo}</p>}
          {l.autores?.length ? <Valores chave="autor" valores={l.autores} /> : <p className="nota">Autor não informado</p>}
          <p className="leitura">
            <span className={`selo selo-${l.status}`}>{STATUS[l.status] ?? l.status}</span>
            {l.nota !== undefined && <span>Nota {nomeDaNota(l.nota)}</span>}
          </p>
        </div>
      </div>

      {l.pesquisa?.estado === 'pendente' && (
        <p className="aviso-leve">Pesquisa pendente. O Claude ainda vai completar os dados.</p>
      )}

      {!!l.revisar?.length && (
        <section className="conferir">
          <h3>Para conferir</h3>
          <ul>
            {l.revisar.map((duvida) => (
              <li key={duvida}>{duvida}</li>
            ))}
          </ul>
        </section>
      )}

      <dl className="dados">
        {preenchidos.map(([campo, valor]) => (
          <div key={campo}>
            <dt>{nomeDoCampo(campo)}</dt>
            <dd>
              {valor}
              {l.fontes?.[campo] && <Fonte endereco={l.fontes[campo]} />}
            </dd>
          </div>
        ))}
        {l.exemplares !== undefined && l.exemplares > 1 && (
          <div>
            <dt>Exemplares</dt>
            <dd>{l.exemplares}</dd>
          </div>
        )}
        {l.adicionadoEm && (
          <div>
            <dt>Incluído em</dt>
            <dd>{dia(l.adicionadoEm)}</dd>
          </div>
        )}
        {outrasFontes.map(([campo, endereco]) => (
          <div key={campo}>
            <dt>{nomeDoCampo(campo)}</dt>
            <dd>
              <Fonte endereco={endereco} />
            </dd>
          </div>
        ))}
      </dl>

      {naoEncontrados.length > 0 && (
        <p className="nota">A pesquisa não encontrou: {naoEncontrados.map(nomeDoCampo).join(', ')}.</p>
      )}

      {l.descricao && (
        <section className="descricao">
          <h3>Descrição</h3>
          <p>{l.descricao}</p>
        </section>
      )}
    </article>
  )
}
