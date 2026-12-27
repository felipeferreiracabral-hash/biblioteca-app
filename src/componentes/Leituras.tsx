import { useEffect, useId, useRef, useState } from 'react'
import { entreAspas } from '../cartao.ts'
import { dia } from '../datas.ts'
import {
  diasDeLeitura,
  erroDasDatas,
  leituraAberta,
  leiturasDoLivro,
  lerPagina,
  mudarPagina,
  porcentagem,
  type MudancaDoDiario,
} from '../dominio/diario.ts'
import { dataDeHoje } from '../dominio/formulario.ts'
import type { Anotacao, Leitura, Livro } from '../dominio/livro.ts'
import { numero } from '../dominio/rotulos.ts'
import { enderecoDaAnotacao, enderecoDoCartao } from '../rota.ts'
import { FotoDaPagina } from './FotoDaPagina.tsx'
import { Ligacao } from './Ligacao.tsx'

type Anotar = (mudanca: MudancaDoDiario) => Promise<boolean>

/** Só aparece quando dá para calcular: precisa da página atual e do total. */
function Avanco({ livro }: { livro: Livro }) {
  const pagina = leituraAberta(livro)?.pagina
  if (!pagina || !livro.paginas) return null
  const parte = porcentagem(pagina, livro.paginas)
  return (
    <span className="avanco" aria-hidden="true">
      <span style={{ width: `${parte}%` }} />
    </span>
  )
}

export function AvancoNaCapa({ livro }: { livro: Livro }) {
  const pagina = leituraAberta(livro)?.pagina
  if (!pagina) return null
  return (
    <span className="avanco-na-capa">
      <Avanco livro={livro} />
      <span>{livro.paginas ? `${porcentagem(pagina, livro.paginas)}% lido` : `Página ${numero(pagina)}`}</span>
    </span>
  )
}

export function PaginaAtual({ livro, anotar }: { livro: Livro; anotar: Anotar }) {
  const id = useId()
  const atual = leituraAberta(livro)?.pagina
  const [digitado, setDigitado] = useState(atual ? String(atual) : '')
  const [erro, setErro] = useState('')
  const mudou = digitado.trim() !== (atual ? String(atual) : '')
  return (
    <form
      className="pagina-atual"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const lida = lerPagina(digitado, livro.paginas)
        if ('erro' in lida) return setErro(lida.erro)
        setErro('')
        if (mudou) void anotar(mudarPagina(livro, lida.pagina, crypto.randomUUID()))
      }}
    >
      <div className="pagina-linha">
        <label htmlFor={id}>Parei na página</label>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          value={digitado}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? `${id}-erro` : undefined}
          onChange={(e) => setDigitado(e.target.value)}
        />
        {livro.paginas && <span className="nota">de {numero(livro.paginas)}</span>}
        {mudou && (
          <button type="submit" className="botao">
            Salvar
          </button>
        )}
      </div>
      <Avanco livro={livro} />
      {erro && (
        <p className="erro" id={`${id}-erro`} role="alert">
          {erro}
        </p>
      )}
    </form>
  )
}

function descreverLeitura(leitura: Leitura): string {
  const { inicio, fim } = leitura
  if (!fim) return inicio ? `Começou em ${dia(inicio)}` : 'Leitura em andamento'
  if (!inicio) return `Terminou em ${dia(fim)}`
  return inicio === fim ? `Leu em ${dia(fim)}` : `De ${dia(inicio)} a ${dia(fim)}`
}

const contarDias = (dias: number) => (dias === 1 ? '1 dia' : `${numero(dias)} dias`)

export function DiarioDoLivro({ livro, anotar }: { livro: Livro; anotar: Anotar }) {
  const [aberta, setAberta] = useState<Leitura | 'nova'>()
  const leituras = leiturasDoLivro(livro)
  const anotacoes = livro.anotacoes ?? []
  return (
    <section className="diario-do-livro">
      <h3>Diário de leitura</h3>
      {leituras.length > 0 && (
        <ul className="leituras">
          {leituras.map((l) => {
            const dias = diasDeLeitura(l)
            return (
              <li key={l.id}>
                <span>
                  {descreverLeitura(l)}
                  {dias !== undefined && dias > 1 && <span className="nota">, {contarDias(dias)}</span>}
                </span>
                <button type="button" className="botao-texto" onClick={() => setAberta(l)} aria-label={`Corrigir datas: ${descreverLeitura(l)}`}>
                  Corrigir
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {anotacoes.length > 0 && (
        <ul className="anotacoes">
          {anotacoes.map((a) => (
            <li key={a.id}>
              <TextoAnotado anotacao={a} />
              <p className="anotacao-pe">
                <span className="nota">{a.pagina ? `Página ${numero(a.pagina)}` : ''}</span>
                {a.tipo === 'citacao' && a.texto && (
                  <Ligacao para={enderecoDoCartao(livro.id, a.id)} className="botao-barra">
                    Criar cartão
                    <span className="so-leitor"> da citação: {a.texto.slice(0, 40)}</span>
                  </Ligacao>
                )}
                <Ligacao para={enderecoDaAnotacao(livro.id, a.id)} className="botao-barra">
                  Editar
                  <span className="so-leitor"> {a.tipo === 'citacao' ? 'citação' : 'anotação'}: {a.texto.slice(0, 40)}</span>
                </Ligacao>
              </p>
            </li>
          ))}
        </ul>
      )}
      {!leituras.length && !anotacoes.length && (
        <p className="nota">
          {livro.status === 'lido'
            ? 'Registre quando você leu este livro e guarde os trechos de que gostou.'
            : 'Guarde aqui os trechos de que gostar e o que pensou deles.'}
        </p>
      )}
      <div className="acoes">
        <Ligacao para={enderecoDaAnotacao(livro.id)} className="botao">
          Anotar
        </Ligacao>
        <button type="button" className="botao" onClick={() => setAberta('nova')}>
          {leituras.length ? 'Registrar outra leitura' : 'Registrar leitura'}
        </button>
      </div>
      {aberta && <DatasDaLeitura livro={livro} leitura={aberta === 'nova' ? undefined : aberta} anotar={anotar} aoFechar={() => setAberta(undefined)} />}
    </section>
  )
}

/** Citação em destaque, entre aspas. Anotação em texto comum. */
export function TextoAnotado({ anotacao: { tipo, texto, foto, pagina } }: { anotacao: Anotacao }) {
  return (
    <>
      {texto && (tipo === 'anotacao' ? <p className="anotacao">{texto}</p> : <blockquote className="citacao">{entreAspas(texto)}</blockquote>)}
      {foto && <FotoDaPagina caminho={foto} pagina={pagina} />}
    </>
  )
}

function DatasDaLeitura({ livro, leitura, anotar, aoFechar }: { livro: Livro; leitura: Leitura | undefined; anotar: Anotar; aoFechar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [inicio, setInicio] = useState(leitura?.inicio ?? '')
  const [fim, setFim] = useState(leitura?.fim ?? '')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const hoje = dataDeHoje()
  // Livro que já estava em "Lendo" antes do diário não tem leitura em curso: dá para informar só o começo.
  const emCurso = leitura ? !leitura.fim : livro.status === 'lendo' && !leituraAberta(livro)
  useEffect(() => dialogo.current?.showModal(), [])

  const gravar = async (mudanca: MudancaDoDiario) => {
    setSalvando(true)
    const guardou = await anotar(mudanca)
    setSalvando(false)
    if (guardou) aoFechar()
    else setErro('O aparelho não deixou guardar. Tente de novo.')
  }
  return (
    <dialog ref={dialogo} aria-labelledby={id} onClose={aoFechar}>
      <h2 id={id}>{leitura ? 'Corrigir datas' : 'Registrar leitura'}</h2>
      <form
        className="formulario"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const problema = erroDasDatas(inicio, fim, hoje, emCurso)
          setErro(problema)
          if (problema) return
          // Informar o término da leitura em curso é o mesmo que terminar o livro.
          const terminou = fim && ((leitura && emCurso && livro.status === 'lendo') || (!leitura && livro.status === 'nao-lido'))
          void gravar({
            mudancas: terminou ? { status: 'lido' } : {},
            leituras: { [leitura?.id ?? crypto.randomUUID()]: { inicio: inicio || null, fim: fim || null } },
          })
        }}
      >
        <label>
          Comecei em
          <input type="date" max={hoje} value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </label>
        <label>
          Terminei em
          <input type="date" max={hoje} value={fim} onChange={(e) => setFim(e.target.value)} />
        </label>
        <p className="nota">{emCurso ? 'Deixe o término em branco enquanto estiver lendo.' : 'Se não lembrar do começo, deixe em branco.'}</p>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button type="submit" className="botao-principal" disabled={salvando}>
          Salvar
        </button>
      </form>
      <div className="dialogo-botoes">
        <button type="button" className="botao" onClick={() => dialogo.current?.close()}>
          Cancelar
        </button>
        {leitura && (
          <button type="button" className="botao botao-perigo" disabled={salvando} onClick={() => void gravar({ mudancas: {}, leituras: { [leitura.id]: null } })}>
            Apagar leitura
          </button>
        )}
      </div>
    </dialog>
  )
}
