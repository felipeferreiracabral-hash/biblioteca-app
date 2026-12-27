import { useMemo, useState } from 'react'
import { useAcervo } from '../dados/acervo.ts'
import { consultar, CONSULTA_VAZIA } from '../dominio/filtros.ts'
import type { Livro } from '../dominio/livro.ts'
import { numero } from '../dominio/rotulos.ts'
import { Capa } from './Capa.tsx'
import { TextoDoLivro } from './LinhaDoLivro.tsx'

const LOTE = 40

interface Propriedades {
  marcados: ReadonlySet<string>
  aoMudar: (marcados: Set<string>) => void
  /** Deixa de fora os livros que não cabem na escolha. */
  serve: (l: Livro) => boolean
  detalhe?: (l: Livro) => string | undefined
}

/** Lista com busca para marcar vários livros. O que foi marcado continua marcado ao mudar a busca. */
export function EscolherLivros({ marcados, aoMudar, serve, detalhe }: Propriedades) {
  const { indice, estantes } = useAcervo()
  const [texto, setTexto] = useState('')
  const [estante, setEstante] = useState('')
  const [limite, setLimite] = useState(LOTE)
  const nomes = useMemo(() => {
    const usadas = new Set(indice.flatMap(({ livro }) => livro.estante ?? []))
    return [...estantes.filter((e) => usadas.has(e)), ...[...usadas].filter((e) => !estantes.includes(e)).sort()]
  }, [indice, estantes])
  const achados = useMemo(
    () => consultar(indice, { ...CONSULTA_VAZIA, texto, opcoes: estante ? { estante: [estante] } : {} }).filter(serve),
    [indice, texto, estante, serve],
  )
  const visiveis = achados.slice(0, limite)
  const alternar = (id: string) => {
    const novos = new Set(marcados)
    if (!novos.delete(id)) novos.add(id)
    aoMudar(novos)
  }
  const todos = achados.length > 0 && achados.every((l) => marcados.has(l.id))
  return (
    <div className="escolher">
      <input
        type="search"
        className="procura"
        aria-label="Buscar nos livros"
        placeholder="Título, autor ou editora"
        autoComplete="off"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          setLimite(LOTE)
        }}
      />
      {nomes.length > 0 && (
        <select
          className="procura"
          aria-label="Estante"
          value={estante}
          onChange={(e) => {
            setEstante(e.target.value)
            setLimite(LOTE)
          }}
        >
          <option value="">Todas as estantes</option>
          {nomes.map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
      )}
      {!achados.length && <p className="nota">Nenhum livro encontrado.</p>}
      {(texto.trim() || estante) && achados.length > 1 && (
        <button
          type="button"
          className="botao-texto"
          onClick={() => {
            const novos = new Set(marcados)
            for (const l of achados) if (todos) novos.delete(l.id)
            else novos.add(l.id)
            aoMudar(novos)
          }}
        >
          {todos ? 'Desmarcar' : 'Marcar'} os {numero(achados.length)} encontrados
        </button>
      )}
      <ul>
        {visiveis.map((l) => (
          <li key={l.id}>
            <label className="escolha">
              <input type="checkbox" checked={marcados.has(l.id)} onChange={() => alternar(l.id)} />
              <Capa livro={l} />
              <TextoDoLivro livro={l} detalhe={detalhe?.(l)} />
            </label>
          </li>
        ))}
      </ul>
      {limite < achados.length && (
        <button type="button" className="botao" onClick={() => setLimite(limite + LOTE)}>
          Mostrar mais
        </button>
      )}
    </div>
  )
}
