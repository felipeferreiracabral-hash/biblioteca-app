import { useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Barra } from '../componentes/Barra.tsx'
import { SituacaoDoEnvio, useRegistrar } from '../componentes/Envio.tsx'
import { DiarioDoLivro, PaginaAtual } from '../componentes/Leituras.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { LivroDePe } from '../componentes/LivroDePe.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { useCapa, type Foto } from '../dados/capas.ts'
import { dia } from '../datas.ts'
import { semEndereco } from '../dominio/conferencia.ts'
import { alternarOpcao, CONSULTA_VAZIA, type ChaveFaceta } from '../dominio/filtros.ts'
import { leituraAberta, mudarSituacao, type MudancaDoDiario } from '../dominio/diario.ts'
import { dataDeHoje } from '../dominio/formulario.ts'
import type { Livro, Status } from '../dominio/livro.ts'
import { faixaPara, paletaDoLivro, tintaSobre } from '../dominio/marcador.ts'
import { FORMATOS, maiuscula, nomeDaNota, nomeDoAno, nomeDoCampo, nomeDoIdioma, numero, STATUS } from '../dominio/rotulos.ts'
import { enderecoDeEdicao, enderecoDoAcervo, enderecoDoAutor, voltar } from '../rota.ts'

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
      <Barra
        titulo="Livro"
        acao={
          livro && (
            <Ligacao para={enderecoDeEdicao(id)} className="botao-barra">
              Editar
            </Ligacao>
          )
        }
      />
      <main className="conteudo">
        {livro ? (
          <Ficha livro={livro} foto={foto} elemento={elemento} />
        ) : (
          <>
            <Aviso />
            <p className="vazio">{conferidaEm ? 'Este livro não está mais na base.' : 'Os livros ainda não foram baixados.'}</p>
          </>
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
        <Ligacao key={v} para={chave === 'autor' ? enderecoDoAutor(v) : enderecoDoAcervo(alternarOpcao(CONSULTA_VAZIA, chave, v))}>
          {chave === 'idioma' || chave === 'original' ? nomeDoIdioma(v) : chave === 'genero' ? maiuscula(v) : v}
        </Ligacao>
      ))}
    </span>
  )
}

const NOTAS = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5]

function Ficha({ livro: l, foto, elemento }: { livro: Livro; foto: Foto | undefined; elemento: RefObject<HTMLDivElement | null> }) {
  const dados: [campo: keyof Livro, valor: ReactNode][] = [
    ['local', <Valores chave="local" valores={l.local ? [l.local] : []} />],
    ['estante', <Valores chave="estante" valores={l.estante ? [l.estante] : []} />],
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
    ['anoOriginal', l.anoOriginal && nomeDoAno(l.anoOriginal)],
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
  const { salva } = useAcervo()
  const [registrar, falha] = useRegistrar()
  const exclusao = useRef<HTMLDialogElement>(null)
  const [excluindo, setExcluindo] = useState(false)
  const alterar = (mudancas: Partial<Record<keyof Livro, unknown>>) =>
    registrar({ tipo: 'editar', livroId: l.id, titulo: l.titulo, mudancas })
  // Dois toques seguidos em "Lendo" não podem criar duas leituras.
  const anotando = useRef(false)
  const anotar = async (mudanca: MudancaDoDiario) => {
    if (anotando.current) return false
    anotando.current = true
    try {
      return await registrar({ tipo: 'editar', livroId: l.id, titulo: l.titulo, ...mudanca })
    } finally {
      anotando.current = false
    }
  }
  const naoEncontrados = l.pesquisa?.naoEncontrados ?? []

  return (
    <article className="ficha">
      <div className="ficha-topo">
        <LivroDePe livro={l} foto={foto} elemento={elemento} />
        <div className="ficha-nome">
          <h2>{l.titulo}</h2>
          {l.subtitulo && <p className="subtitulo">{l.subtitulo}</p>}
          {l.autores?.length ? <Valores chave="autor" valores={l.autores} /> : <p className="nota">Autor não informado</p>}
        </div>
      </div>

      <div className="leitura">
        <div className="situacao" role="group" aria-label="Situação de leitura">
          {(Object.entries(STATUS) as [Status, string][]).map(([valor, nome]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={l.status === valor}
              onClick={() => l.status !== valor && void anotar(mudarSituacao(l, valor, dataDeHoje(), crypto.randomUUID()))}
            >
              {nome}
            </button>
          ))}
        </div>
        {l.status === 'lendo' && <PaginaAtual key={leituraAberta(l)?.pagina} livro={l} anotar={anotar} />}
        <label className="nota-do-livro">
          <span>Minha nota</span>
          <select value={l.nota ?? ''} onChange={(e) => void alterar({ nota: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Sem nota</option>
            {l.nota !== undefined && !NOTAS.includes(l.nota) && <option value={l.nota}>{nomeDaNota(l.nota)}</option>}
            {NOTAS.map((n) => (
              <option key={n} value={n}>
                {nomeDaNota(n)}
              </option>
            ))}
          </select>
        </label>
        <SituacaoDoEnvio livroId={l.id} />
        {falha && (
          <p className="erro" role="alert">
            {falha}
          </p>
        )}
      </div>

      {l.resumo && <p className="resumo">{l.resumo}</p>}

      {/* A situação do envio deste livro já aparece junto dos botões. */}
      <Aviso pendencias={false} />

      {l.pesquisa?.estado === 'pendente' && salva?.livroId !== l.id && (
        <p className="aviso-leve">Pesquisa pendente. O Claude ainda vai completar os dados.</p>
      )}

      {!!l.revisar?.length && (
        <section className="conferir">
          <h3>Para conferir</h3>
          <ul>
            {l.revisar.map((duvida) => (
              <li key={duvida}>
                <span>{maiuscula(semEndereco(duvida))}</span>
                <button
                  type="button"
                  className="botao-texto"
                  aria-label={`Conferido: ${semEndereco(duvida)}`}
                  onClick={() =>
                    void registrar({ tipo: 'editar', livroId: l.id, titulo: l.titulo, mudancas: {}, conferidas: [duvida] })
                  }
                >
                  Conferido
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DiarioDoLivro livro={l} anotar={anotar} />

      <dl className="dados">
        {preenchidos.map(([campo, valor]) => (
          <div key={campo}>
            <dt>{nomeDoCampo(campo)}</dt>
            <dd>{valor}</dd>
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
      </dl>

      {naoEncontrados.length > 0 && (
        <p className="nota">A pesquisa não encontrou: {naoEncontrados.map(nomeDoCampo).join(', ')}.</p>
      )}

      {l.descricao && (
        <details className="descricao" open={!l.resumo}>
          <summary>Descrição da editora</summary>
          <p>{l.descricao}</p>
        </details>
      )}
      <div className="acoes">
        {l.pesquisa?.estado !== 'pendente' && (
          <button
            type="button"
            className="botao"
            onClick={() => void registrar({ tipo: 'editar', livroId: l.id, titulo: l.titulo, mudancas: {}, pesquisar: true })}
          >
            {l.pesquisa ? 'Pesquisar de novo' : 'Pedir pesquisa ao Claude'}
          </button>
        )}
        <button type="button" className="botao botao-perigo" onClick={() => exclusao.current?.showModal()}>
          Excluir livro
        </button>
      </div>

      <dialog ref={exclusao} aria-labelledby="titulo-excluir">
        <h2 id="titulo-excluir">Excluir este livro?</h2>
        <p>“{l.titulo}” sai da sua biblioteca. O histórico do GitHub guarda uma cópia.</p>
        <div className="dialogo-botoes">
          <button type="button" className="botao" onClick={() => exclusao.current?.close()}>
            Cancelar
          </button>
          <button
            type="button"
            className="botao botao-perigo"
            disabled={excluindo}
            onClick={async () => {
              setExcluindo(true)
              const guardou = await registrar({ tipo: 'remover', livroId: l.id, titulo: l.titulo })
              setExcluindo(false)
              exclusao.current?.close()
              if (guardou) voltar()
            }}
          >
            Excluir
          </button>
        </div>
      </dialog>
    </article>
  )
}
