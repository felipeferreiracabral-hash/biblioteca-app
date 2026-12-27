import { useState } from 'react'
import { useAcervo } from '../dados/acervo.ts'
import { lidosNoAno } from '../dominio/diario.ts'
import { dataDeHoje } from '../dominio/formulario.ts'
import { ritmoDaMeta, type Meta } from '../dominio/pessoal.ts'
import { contarLivros, numero } from '../dominio/rotulos.ts'
import { CampoDeTexto } from './Campos.tsx'
import { useRegistrar } from './Envio.tsx'

/** Meta deste ano e, se já houver, a do próximo. */
export function MetaDoAno() {
  const { pessoal, porId } = useAcervo()
  const [mudando, setMudando] = useState(false)
  const hoje = dataDeHoje()
  const ano = Number(hoje.slice(0, 4))
  const metas = pessoal.metas.filter((m) => Number(m.id) === ano || Number(m.id) === ano + 1).sort((a, b) => a.id.localeCompare(b.id))
  return (
    <section className="meta">
      {metas.map((m) => (
        <Andamento key={m.id} meta={m} lidos={lidosNoAno(porId.values(), m.id)} hoje={hoje} />
      ))}
      <button type="button" className="botao-texto" onClick={() => setMudando(true)}>
        {metas.length ? 'Mudar a meta' : 'Definir uma meta de leitura'}
      </button>
      {mudando && <EscolherMeta ano={ano} metas={metas} fimDeAno={hoje.slice(5, 7) >= '11'} aoFechar={() => setMudando(false)} />}
    </section>
  )
}

function Andamento({ meta, lidos, hoje }: { meta: Meta; lidos: number; hoje: string }) {
  const { faltam, dias } = ritmoDaMeta(meta, lidos, hoje)
  return (
    <div className="meta-ano">
      <h2>
        Meta de {meta.id}
        <span className="quantidade">
          {numero(lidos)} de {contarLivros(meta.livros)}
        </span>
      </h2>
      <span className="avanco" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (lidos / meta.livros) * 100)}%` }} />
      </span>
      {(!faltam || dias !== undefined) && (
        <p className="nota">
          {!faltam
            ? lidos > meta.livros
              ? `Meta cumprida, com ${contarLivros(lidos - meta.livros)} a mais.`
              : 'Meta cumprida.'
            : dias! < 1
              ? `Faltam ${contarLivros(faltam)}, mais de um por dia até o fim do ano.`
              : faltam === 1
                ? `Falta 1 livro, com ${dias === 1 ? '1 dia' : `${dias} dias`} até o fim do ano.`
                : `Faltam ${contarLivros(faltam)}: um a cada ${dias === 1 ? 'dia' : `${dias} dias`} até o fim do ano.`}
        </p>
      )}
    </div>
  )
}

function EscolherMeta({ ano, metas, fimDeAno, aoFechar }: { ano: number; metas: Meta[]; fimDeAno: boolean; aoFechar: () => void }) {
  const valorDe = (a: number) => String(metas.find((m) => m.id === String(a))?.livros ?? '')
  // Perto do fim do ano, a meta nova costuma ser a do ano que vem.
  const [escolhido, setEscolhido] = useState(fimDeAno ? ano + 1 : ano)
  const [livros, setLivros] = useState(() => valorDe(fimDeAno ? ano + 1 : ano))
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [registrar, falha] = useRegistrar()
  const gravar = async (meta: { livros: number } | null) => {
    setSalvando(true)
    const guardou = await registrar({ tipo: 'pessoal', livroId: `meta:${escolhido}`, titulo: `Meta de ${escolhido}`, pessoal: { metas: { [escolhido]: meta } } })
    setSalvando(false)
    if (guardou) aoFechar()
  }
  return (
    <dialog ref={(d) => void (d && !d.open && d.showModal())} aria-labelledby="titulo-meta" onClose={aoFechar}>
      <h2 id="titulo-meta">Meta de leitura</h2>
      <form
        className="formulario"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const n = /^\d{1,3}$/.test(livros.trim()) ? Number(livros) : 0
          if (!n) return setErro('Digite quantos livros, de 1 a 999.')
          void gravar({ livros: n })
        }}
      >
        <div className="situacao" role="group" aria-label="Ano">
          {[ano, ano + 1].map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={escolhido === a}
              onClick={() => {
                setEscolhido(a)
                setLivros(valorDe(a))
                setErro('')
              }}
            >
              {a}
            </button>
          ))}
        </div>
        <CampoDeTexto nome="livros" rotulo="Quantos livros quer terminar" inputMode="numeric" valor={livros} erro={erro} aoMudar={(v) => {
            setLivros(v)
            setErro('')
          }} />
        {falha && (
          <p className="erro" role="alert">
            {falha}
          </p>
        )}
        <button type="submit" className="botao-principal" disabled={salvando}>
          Salvar
        </button>
      </form>
      <div className="dialogo-botoes">
        <button type="button" className="botao" onClick={aoFechar}>
          Cancelar
        </button>
        {valorDe(escolhido) && (
          <button type="button" className="botao botao-perigo" disabled={salvando} onClick={() => void gravar(null)}>
            Apagar meta
          </button>
        )}
      </div>
    </dialog>
  )
}
