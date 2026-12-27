import { useMemo, useState } from 'react'
import { Barra } from '../componentes/Barra.tsx'
import { useAcervo } from '../dados/acervo.ts'
import {
  alternarOpcao,
  CHAVES_DE_FAIXA,
  consultar,
  contarOpcoes,
  escreverConsulta,
  FACETAS,
  FAIXAS,
  filtrosAtivos,
  limparFiltros,
  mudarFaixa,
  OUTRAS,
  PRINCIPAIS,
  type ChaveFaceta,
  type ChaveFaixa,
  type Consulta,
  type Opcao,
} from '../dominio/filtros.ts'
import { contarLivros, numero } from '../dominio/rotulos.ts'
import { normalizar } from '../dominio/texto.ts'
import { enderecoDoAcervo, enderecoDosFiltros, substituir } from '../rota.ts'

const RESUMO = 6
const MAXIMO = 60

export function Filtros({ consulta }: { consulta: Consulta }) {
  const { indice } = useAcervo()
  const chave = escreverConsulta(consulta)
  // `chave` identifica a consulta, que é um objeto novo a cada letra.
  const total = useMemo(() => consultar(indice, consulta).length, [indice, chave])
  // `chave` identifica a consulta, que é um objeto novo a cada letra.
  const opcoes = useMemo(() => contarOpcoes(indice, consulta), [indice, chave])
  const mudar = (c: Consulta) => substituir(enderecoDosFiltros(c), true)
  const temFiltros = filtrosAtivos(consulta).length > 0
  const outrosAtivos =
    consulta.comDescricao || OUTRAS.some((k) => consulta.opcoes[k]) || CHAVES_DE_FAIXA.some((k) => consulta.faixas[k])
  // Fixo na abertura da tela: a seção não pode fechar sozinha ao desmarcar uma opção.
  const [abertos] = useState(outrosAtivos)
  // Refaz os campos de faixa ao limpar, porque eles guardam o texto digitado.
  const [limpezas, setLimpezas] = useState(0)

  const secao = (k: ChaveFaceta) => (
    <Secao
      key={k}
      chave={k}
      opcoes={opcoes[k]}
      marcados={consulta.opcoes[k] ?? []}
      semLivros={!total}
      aoAlternar={(v) => mudar(alternarOpcao(consulta, k, v))}
    />
  )

  return (
    <>
      <Barra
        titulo="Filtros"
        saida="Voltar sem aplicar"
        acao={
          temFiltros && (
            <button
              type="button"
              className="botao-barra"
              onClick={() => {
                mudar(limparFiltros(consulta))
                setLimpezas((n) => n + 1)
              }}
            >
              Limpar tudo
            </button>
          )
        }
      />
      <main className="conteudo filtros">
        {!total && <p className="nota">Nenhum livro corresponde a esta escolha. Desmarque um filtro ou volte e mude a busca.</p>}
        {PRINCIPAIS.map(secao)}
        <details open={abertos}>
          <summary>Mais filtros</summary>
          {CHAVES_DE_FAIXA.map((k) => (
            <CampoDeFaixa
              key={`${k}-${limpezas}`}
              chave={k}
              consulta={consulta}
              aoMudar={mudar}
            />
          ))}
          {OUTRAS.map(secao)}
          <fieldset>
            <legend>Busca</legend>
            <label className="opcao">
              <input
                type="checkbox"
                checked={consulta.comDescricao}
                onChange={(e) => mudar({ ...consulta, comDescricao: e.target.checked })}
              />
              <span>Buscar também nas descrições</span>
            </label>
          </fieldset>
        </details>
      </main>
      <footer className="rodape">
        <button type="button" className="botao-principal" onClick={() => substituir(enderecoDoAcervo(consulta))}>
          {total ? `Ver ${contarLivros(total)}` : 'Voltar à lista, sem resultados'}
        </button>
      </footer>
    </>
  )
}

interface PropsDaSecao {
  chave: ChaveFaceta
  opcoes: Opcao[]
  marcados: string[]
  semLivros: boolean
  aoAlternar: (valor: string) => void
}

function Secao({ chave, opcoes, marcados, semLivros, aoAlternar }: PropsDaSecao) {
  const [todas, setTodas] = useState(false)
  const [procura, setProcura] = useState('')
  const { nome } = FACETAS[chave]
  if (!opcoes.length) {
    if (semLivros) return null
    if (chave !== 'genero' && chave !== 'assunto') return null
    return (
      <fieldset>
        <legend>{nome}</legend>
        <p className="nota">Nenhum destes livros tem {nome.toLowerCase()} ainda. A pesquisa do Claude preenche esse dado.</p>
      </fieldset>
    )
  }
  const termo = normalizar(procura)
  const achadas = termo ? opcoes.filter((o) => normalizar(o.rotulo).includes(termo)) : opcoes
  const visiveis = todas
    ? achadas.filter((o, i) => i < MAXIMO || marcados.includes(o.valor))
    : opcoes.filter((o, i) => i < RESUMO || marcados.includes(o.valor))
  const escondidas = todas ? achadas.length - visiveis.length : 0
  return (
    <fieldset>
      <legend>{nome}</legend>
      {todas && opcoes.length > 12 && (
        <input
          type="search"
          className="procura"
          aria-label={`Procurar em ${nome}`}
          placeholder={`Procurar em ${nome.toLowerCase()}`}
          autoComplete="off"
          value={procura}
          onChange={(e) => setProcura(e.target.value)}
        />
      )}
      {visiveis.map((o) => (
        <label key={o.valor} className="opcao">
          <input type="checkbox" checked={marcados.includes(o.valor)} onChange={() => aoAlternar(o.valor)} />
          <span>{o.rotulo}</span>
          <span className="quantidade">
            {numero(o.quantidade)}
            <span className="so-leitor">{o.quantidade === 1 ? ' livro' : ' livros'}</span>
          </span>
        </label>
      ))}
      {todas && !achadas.length && <p className="nota">Nada encontrado com esse nome.</p>}
      {escondidas > 0 && <p className="nota">Há mais {numero(escondidas)}. Digite acima para encontrar.</p>}
      {opcoes.length > RESUMO && (
        <button
          type="button"
          className="botao-texto"
          aria-expanded={todas}
          onClick={() => {
            setTodas(!todas)
            setProcura('')
          }}
        >
          {todas ? 'Ver menos' : `Ver todos (${numero(opcoes.length)})`}
        </button>
      )}
    </fieldset>
  )
}

interface PropsDaFaixa {
  chave: ChaveFaixa
  consulta: Consulta
  aoMudar: (c: Consulta) => void
}

function CampoDeFaixa({ chave, consulta, aoMudar }: PropsDaFaixa) {
  const faixa = consulta.faixas[chave]
  const [de, setDe] = useState(faixa?.de?.toString() ?? '')
  const [ate, setAte] = useState(faixa?.ate?.toString() ?? '')
  const mudar = (novoDe: string, novoAte: string) => {
    setDe(novoDe)
    setAte(novoAte)
    aoMudar(
      mudarFaixa(consulta, chave, {
        ...(valor(novoDe) !== undefined ? { de: valor(novoDe)! } : {}),
        ...(valor(novoAte) !== undefined ? { ate: valor(novoAte)! } : {}),
      }),
    )
  }
  // Obra anterior a Cristo tem ano negativo.
  const digitos = (texto: string) => (chave === 'anoOriginal' && texto.startsWith('-') ? '-' : '') + texto.replace(/\D/g, '').slice(0, 5)
  const valor = (texto: string) => (/\d/.test(texto) ? Number(texto) : undefined)
  return (
    <fieldset>
      <legend>{FAIXAS[chave]}</legend>
      <div className="faixa">
        <label>
          De
          <input inputMode={chave === 'anoOriginal' ? 'text' : 'numeric'} autoComplete="off" value={de} onChange={(e) => mudar(digitos(e.target.value), ate)} />
        </label>
        <label>
          Até
          <input inputMode={chave === 'anoOriginal' ? 'text' : 'numeric'} autoComplete="off" value={ate} onChange={(e) => mudar(de, digitos(e.target.value))} />
        </label>
      </div>
      {de && ate && Number(de) > Number(ate) && (
        <p className="erro" role="status">
          O primeiro valor é maior que o segundo.
        </p>
      )}
    </fieldset>
  )
}
