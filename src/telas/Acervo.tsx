import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { CitacaoDoDia } from '../componentes/CitacaoDoDia.tsx'
import { Capa } from '../componentes/Capa.tsx'
import { Estante } from '../componentes/Estante.tsx'
import { Icone } from '../componentes/Icone.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { useAcervo } from '../dados/acervo.ts'
import {
  consultar,
  filtrosAtivos,
  limparFiltros,
  ordemEfetiva,
  ORDENS,
  type Consulta,
  type Ordem,
} from '../dominio/filtros.ts'
import { comStatus, consultaDaEstante, mostraEstante, statusUnico } from '../dominio/estante.ts'
import type { Livro, Status } from '../dominio/livro.ts'
import { contarLivros, STATUS } from '../dominio/rotulos.ts'
import { abrir, ENDERECO_DO_DIARIO, ENDERECO_DO_NOVO, ENDERECOS, buscar, enderecoDoAcervo, enderecoDoLivro, enderecoDosFiltros, substituir } from '../rota.ts'
import { limiteInicial, useRolagem } from '../rolagem.ts'

const LOTE = 40
const SITUACOES: [valor: Status | undefined, nome: string][] = [
  [undefined, 'Todos'],
  ['nao-lido', 'Não lidos'],
  ['lendo', 'Lendo'],
  ['lido', 'Lidos'],
]
export function Acervo({ consulta }: { consulta: Consulta }) {
  const { indice, conferidaEm, sincronizando } = useAcervo()
  const endereco = enderecoDoAcervo(consulta)
  // A digitação nunca espera a lista: o React adia o desenho dos resultados se precisar.
  const adiada = useDeferredValue(endereco)
  const livros = useMemo(
    () => consultar(indice, consulta),
  // `adiada` identifica a consulta, que é um objeto novo a cada letra.
    [indice, adiada],
  )
  const ativos = filtrosAtivos(consulta)
  const temBusca = consulta.texto.trim() !== ''
  const emEstante = mostraEstante(consulta)
  const situacao = statusUnico(consulta)
  // A situação escolhida já aparece marcada nos botões.
  const etiquetas = situacao ? ativos.filter((f) => f.id !== `status:${situacao}`) : ativos

  return (
    <>
      <header className="menu-acervo">
        <div className="abertura abertura-acervo">
          <h1>Biblioteca Pessoal</h1>
          <div className="atalhos">
            <Ligacao para={ENDERECO_DO_DIARIO} className="botao-icone">
              <Icone nome="diario" />
              <span className="so-leitor">Diário de leitura</span>
            </Ligacao>
            <Ligacao para={ENDERECOS.menu} className="botao-icone">
              <Icone nome="menu" />
              <span className="so-leitor">Menu</span>
            </Ligacao>
          </div>
        </div>
        <div className="situacao" role="group" aria-label="Situação de leitura">
          {SITUACOES.map(([valor, nome]) => (
            <button
              key={nome}
              type="button"
              aria-pressed={valor ? situacao === valor : !consulta.opcoes.status?.length}
              onClick={() => abrir(enderecoDoAcervo(comStatus(consulta, valor)))}
            >
              {nome}
            </button>
          ))}
        </div>
      </header>
      <main className="acervo">
        <Aviso />
        {emEstante && !situacao && <CitacaoDoDia />}
        {etiquetas.length > 0 && (
          <ul className="ativos" aria-label="Filtros ativos">
            {etiquetas.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => abrir(enderecoDoAcervo(f.sem))} aria-label={`Remover filtro ${f.nome}`}>
                  <span>{f.nome}</span>
                  <Icone nome="fechar" />
                </button>
              </li>
            ))}
            <li>
              <button type="button" className="limpar" onClick={() => abrir(enderecoDoAcervo(limparFiltros(consulta)))}>
                Limpar tudo
              </button>
            </li>
          </ul>
        )}
        <div className="ferramentas">
          <p className="total" role="status">
            {!conferidaEm ? (sincronizando ? 'Baixando os livros…' : 'Nenhum livro neste aparelho') : contarLivros(livros.length)}
          </p>
          {livros.length > 0 &&
            (emEstante ? (
              <button
                type="button"
                className="botao-texto"
                onClick={() => abrir(enderecoDoAcervo({ ...consulta, ordem: 'titulo' }))}
              >
                Ver em lista
              </button>
            ) : (
              <button type="button" className="botao-texto" onClick={() => abrir(enderecoDoAcervo(consultaDaEstante(consulta)))}>
                Ver na estante
              </button>
            ))}
        </div>
        {!emEstante && (
          <label className="ordenar">
            <span>Ordem</span>
            <select
              value={ordemEfetiva(consulta)}
              onChange={(e) => substituir(enderecoDoAcervo({ ...consulta, ordem: e.target.value as Ordem }))}
            >
              {Object.entries(ORDENS).map(([valor, nome]) => (
                <option key={valor} value={valor} disabled={valor === 'relevancia' && !temBusca}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
        )}
        {livros.length > 0 ? (
          emEstante ? (
            <Estante key={adiada} endereco={adiada} livros={livros} destacarLeitura={!situacao} />
          ) : (
            <Lista key={adiada} endereco={adiada} livros={livros} />
          )
        ) : (
          conferidaEm !== undefined && <SemResultado consulta={consulta} temFiltros={ativos.length > 0} vazia={!indice.length} />
        )}
      </main>
      <CampoDeBusca consulta={consulta} filtros={ativos.length} />
    </>
  )
}

/** Fica embaixo, ao alcance do polegar, e sobe enquanto a pessoa digita, para o teclado não cobrir. */
function CampoDeBusca({ consulta, filtros }: { consulta: Consulta; filtros: number }) {
  const campo = useRef<HTMLInputElement>(null)
  const [digitando, setDigitando] = useState(false)
  const mudar = (texto: string) => buscar(consulta, { ...consulta, texto })
  return (
    <form
      className={digitando || consulta.texto ? 'busca busca-no-topo' : 'busca'}
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        // Fecha o teclado do celular para mostrar os resultados.
        campo.current?.blur()
      }}
      // Tocar nos botões da barra não tira o foco do campo: ela mudaria de lugar no meio do toque.
      onMouseDown={(e) => e.target !== campo.current && document.activeElement === campo.current && e.preventDefault()}
    >
      <label>
        <Icone nome="busca" />
        <span className="so-leitor">Buscar nos livros</span>
        <input
          ref={campo}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Título, autor, editora ou ISBN"
          value={consulta.texto}
          onFocus={() => setDigitando(true)}
          onBlur={() => setDigitando(false)}
          onChange={(e) => mudar(e.target.value)}
        />
      </label>
      {consulta.texto && (
        <button
          type="button"
          className="botao-icone"
          aria-label="Apagar a busca"
          onClick={() => {
            mudar('')
            campo.current?.focus()
          }}
        >
          <Icone nome="fechar" />
        </button>
      )}
      <button
        type="button"
        className="botao-icone"
        onClick={() => abrir(enderecoDosFiltros(consulta))}
        aria-label={filtros ? `Filtros, ${filtros} ativos` : 'Filtros'}
      >
        <Icone nome="filtros" />
        {filtros > 0 && <span className="contador">{filtros}</span>}
      </button>
      {!digitando && !consulta.texto && (
        <Ligacao para={ENDERECO_DO_NOVO} className="botao-icone botao-novo">
          <Icone nome="mais" />
          <span className="so-leitor">Cadastrar livro</span>
        </Ligacao>
      )}
    </form>
  )
}

function SemResultado({ consulta, temFiltros, vazia }: { consulta: Consulta; temFiltros: boolean; vazia: boolean }) {
  if (vazia) return <p className="vazio">A base ainda não tem livros. Toque no botão de mais, embaixo, para cadastrar o primeiro.</p>
  const temBusca = consulta.texto.trim() !== ''
  return (
    <div className="vazio">
      <p>
        {temBusca
          ? `Nenhum livro corresponde a “${consulta.texto.trim()}”${temFiltros ? ' com estes filtros' : ''}.`
          : 'Nenhum livro corresponde a estes filtros.'}
      </p>
      {temBusca && !consulta.comDescricao && (
        <button type="button" className="botao" onClick={() => abrir(enderecoDoAcervo({ ...consulta, comDescricao: true }))}>
          Buscar também nas descrições
        </button>
      )}
      {temFiltros && (
        <button type="button" className="botao" onClick={() => abrir(enderecoDoAcervo(limparFiltros(consulta)))}>
          Limpar os filtros
        </button>
      )}
    </div>
  )
}

/** Desenha em lotes conforme a rolagem, para abrir rápido com milhares de livros. */
function Lista({ endereco, livros }: { endereco: string; livros: Livro[] }) {
  const [limite, setLimite] = useState(() => limiteInicial(endereco) ?? LOTE)
  const fim = useRef<HTMLLIElement>(null)
  useRolagem(endereco, limite)

  useEffect(() => {
    if (!fim.current) return
    const observador = new IntersectionObserver(
      (entradas) => entradas.some((e) => e.isIntersecting) && setLimite((n) => n + LOTE),
      { rootMargin: '1200px' },
    )
    observador.observe(fim.current)
    return () => observador.disconnect()
  }, [limite, livros])

  return (
    <ul className="lista">
      {livros.slice(0, limite).map((l) => (
        <Item key={l.id} livro={l} />
      ))}
      {limite < livros.length && <li ref={fim} className="fim" aria-hidden="true" />}
    </ul>
  )
}

const Item = memo(function Item({ livro }: { livro: Livro }) {
  const edicao = [livro.editora, livro.ano].filter(Boolean).join(', ')
  return (
    <li>
      <Ligacao para={enderecoDoLivro(livro.id)} className="item">
        <Capa livro={livro} />
        <span className="item-texto">
          <span className="item-titulo">{livro.titulo}</span>
          <span className="item-autor">{livro.autores?.join(', ') || 'Autor não informado'}</span>
          {edicao && <span className="item-edicao">{edicao}</span>}
        </span>
        {livro.status !== 'nao-lido' && STATUS[livro.status] && (
          <span className={`selo selo-${livro.status}`}>{STATUS[livro.status]}</span>
        )}
      </Ligacao>
    </li>
  )
})
