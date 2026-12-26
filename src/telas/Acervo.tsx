import { memo, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Capa } from '../componentes/Capa.tsx'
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
import type { Livro } from '../dominio/livro.ts'
import { contarLivros, STATUS } from '../dominio/rotulos.ts'
import { abrir, buscar, enderecoDoAcervo, enderecoDoLivro, enderecoDosFiltros, substituir, veioDoVoltar } from '../rota.ts'

const LOTE = 40
const CHAVE_DA_ROLAGEM = 'biblioteca-pessoal:rolagem'
/** Onde a pessoa estava em cada lista, para o voltar devolver ao mesmo ponto. */
interface Posicao {
  altura: number
  limite: number
}
const posicoes = new Map<string, Posicao>(lerPosicoes())

/** O celular pode descartar o aplicativo em segundo plano: a aba lembra as posições. */
function lerPosicoes(): [string, Posicao][] {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE_DA_ROLAGEM) ?? '[]') as [string, Posicao][]
  } catch {
    return []
  }
}

function guardarPosicoes() {
  try {
    sessionStorage.setItem(CHAVE_DA_ROLAGEM, JSON.stringify([...posicoes].slice(-20)))
  } catch {
    // Armazenamento bloqueado: as posições valem só enquanto o aplicativo estiver aberto.
  }
}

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

  return (
    <>
      <header className="abertura abertura-acervo">
        <h1>Biblioteca Pessoal</h1>
        <Ligacao para="#/configuracoes" className="botao-icone">
          <Icone nome="ajustes" />
          <span className="so-leitor">Configurações</span>
        </Ligacao>
      </header>
      <CampoDeBusca consulta={consulta} />
      <main>
        <Aviso />
        <div className="ferramentas">
          <button
            type="button"
            className="botao"
            onClick={() => abrir(enderecoDosFiltros(consulta))}
            aria-label={ativos.length ? `Filtros, ${ativos.length} ativos` : 'Filtros'}
          >
            <Icone nome="filtros" />
            Filtros
            {ativos.length > 0 && <span className="contador">{ativos.length}</span>}
          </button>
          <label className="ordenar">
            <span className="so-leitor">Ordenar por</span>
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
        </div>
        {ativos.length > 0 && (
          <ul className="ativos" aria-label="Filtros ativos">
            {ativos.map((f) => (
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
        <p className="total" role="status">
          {!conferidaEm ? (sincronizando ? 'Baixando os livros…' : 'Nenhum livro neste aparelho') : contarLivros(livros.length)}
        </p>
        {livros.length > 0 ? (
          <Lista key={adiada} endereco={adiada} livros={livros} />
        ) : (
          conferidaEm !== undefined && <SemResultado consulta={consulta} temFiltros={ativos.length > 0} vazia={!indice.length} />
        )}
      </main>
    </>
  )
}

export function esquecerPosicoes(): void {
  posicoes.clear()
  guardarPosicoes()
}

function CampoDeBusca({ consulta }: { consulta: Consulta }) {
  const campo = useRef<HTMLInputElement>(null)
  const mudar = (texto: string) => buscar(consulta, { ...consulta, texto })
  return (
    <form
      className="busca"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        // Fecha o teclado do celular para mostrar os resultados.
        campo.current?.blur()
      }}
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
    </form>
  )
}

function SemResultado({ consulta, temFiltros, vazia }: { consulta: Consulta; temFiltros: boolean; vazia: boolean }) {
  if (vazia) return <p className="vazio">A base ainda não tem livros.</p>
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
  const [inicial] = useState(() => (veioDoVoltar() ? posicoes.get(endereco) : undefined))
  const [limite, setLimite] = useState(inicial?.limite ?? LOTE)
  const fim = useRef<HTMLLIElement>(null)

  useLayoutEffect(() => {
    // Com chaves: navegadores novos devolvem uma promessa, que o React confundiria com a limpeza.
    window.scrollTo(0, inicial?.altura ?? 0)
  }, [inicial])

  // Antes da próxima tela aparecer: a rolagem dela não pode ser guardada como se fosse desta.
  useLayoutEffect(() => {
    const guardar = () => posicoes.set(endereco, { altura: window.scrollY, limite })
    addEventListener('scroll', guardar, { passive: true })
    return () => {
      removeEventListener('scroll', guardar)
      guardarPosicoes()
    }
  }, [endereco, limite])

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
