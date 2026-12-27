import { useEffect, useId, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { sugerir } from '../dominio/formulario.ts'
import { Icone } from './Icone.tsx'

interface Basico {
  nome: string
  rotulo: string
  erro?: string | undefined
  ajuda?: ReactNode
}

function Moldura({ id, rotulo, erro, ajuda, children }: Omit<Basico, 'nome'> & { id: string; children: ReactNode }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      {children}
      {erro && (
        <p className="erro" id={`${id}-erro`}>
          {erro}
        </p>
      )}
      {ajuda}
    </div>
  )
}

interface PropsDeTexto extends Basico {
  valor: string
  aoMudar: (valor: string) => void
  sugestoes?: string[]
  linhas?: number
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode']
  autoCapitalize?: string
}

export function CampoDeTexto({ nome, rotulo, erro, ajuda, valor, aoMudar, sugestoes, linhas, inputMode, autoCapitalize = 'sentences' }: PropsDeTexto) {
  const id = useId()
  const [focado, setFocado] = useState(false)
  const comuns = {
    id,
    name: nome,
    value: valor,
    autoComplete: 'off',
    autoCapitalize,
    'aria-invalid': erro ? true : undefined,
    'aria-describedby': erro ? `${id}-erro` : undefined,
    onFocus: () => setFocado(true),
    onBlur: () => setFocado(false),
  }
  return (
    <Moldura id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
      {linhas ? (
        <textarea {...comuns} rows={linhas} onChange={(e) => aoMudar(e.target.value)} />
      ) : (
        <input {...comuns} inputMode={inputMode} onChange={(e) => aoMudar(e.target.value)} />
      )}
      {focado && sugestoes && <Sugestoes de={rotulo} valores={sugerir(sugestoes, valor)} aoEscolher={aoMudar} />}
    </Moldura>
  )
}

function Sugestoes({ de, valores, aoEscolher }: { de: string; valores: string[]; aoEscolher: (valor: string) => void }) {
  const lista = useRef<HTMLUListElement>(null)
  const aberta = valores.length > 0
  // Sai de trás do botão Salvar, que fica fixo embaixo.
  useEffect(() => {
    if (aberta) lista.current?.scrollIntoView({ block: 'nearest' })
  }, [aberta])
  if (!aberta) return null
  return (
    <ul ref={lista} className="sugestoes" aria-label={`Sugestões de ${de}`}>
      {valores.map((v) => (
        <li key={v}>
          {/* Sem tirar o foco do campo, para o teclado não fechar e a lista não sumir antes do toque. */}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => aoEscolher(v)}>
            {v}
          </button>
        </li>
      ))}
    </ul>
  )
}

interface PropsDeEscolha extends Basico {
  valor: string
  aoMudar: (valor: string) => void
  opcoes: [valor: string, nome: string][]
  vazio: string
}

export function CampoDeEscolha({ nome, rotulo, erro, ajuda, valor, aoMudar, opcoes, vazio }: PropsDeEscolha) {
  const id = useId()
  return (
    <Moldura id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
      <select id={id} name={nome} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        <option value="">{vazio}</option>
        {valor && !opcoes.some(([v]) => v === valor) && <option value={valor}>{valor}</option>}
        {opcoes.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </Moldura>
  )
}

interface PropsDeLista extends Basico {
  valores: string[]
  aoMudar: (valores: string[]) => void
  /** Texto ainda não confirmado, para o rascunho não o perder. */
  aoDigitar?: (texto: string) => void
  sugestoes?: string[]
  /** Lista fechada: escolhe entre as opções, sem texto livre. */
  opcoes?: [valor: string, nome: string][]
  nomeDe?: (valor: string) => string
}

/** Vários valores: cada um vira uma etiqueta com botão de remover. */
export function CampoDeLista({ nome, rotulo, erro, ajuda, valores, aoMudar, aoDigitar, sugestoes = [], opcoes, nomeDe = (v) => v }: PropsDeLista) {
  const id = useId()
  const [digitado, setDigitado] = useState('')
  const [focado, setFocado] = useState(false)
  const acrescentar = (texto: string) => {
    const valor = texto.replace(/\s+/g, ' ').trim()
    setDigitado('')
    if (valor && !valores.includes(valor)) aoMudar([...valores, valor])
  }
  return (
    <Moldura id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
      {valores.length > 0 && (
        <ul className="ativos" aria-label={rotulo}>
          {valores.map((v) => (
            <li key={v}>
              <button type="button" onClick={() => aoMudar(valores.filter((o) => o !== v))} aria-label={`Remover ${nomeDe(v)}`}>
                <span>{nomeDe(v)}</span>
                <Icone nome="fechar" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {opcoes ? (
        <select id={id} name={nome} value="" onChange={(e) => acrescentar(e.target.value)}>
          <option value="">{valores.length ? 'Acrescentar outro' : 'Escolher'}</option>
          {opcoes
            .filter(([v]) => !valores.includes(v))
            .map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
        </select>
      ) : (
        <input
          id={id}
          name={nome}
          value={digitado}
          placeholder={valores.length ? 'Acrescentar outro' : ''}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          onChange={(e) => {
            setDigitado(e.target.value)
            aoDigitar?.(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing || !digitado.trim()) return
            e.preventDefault()
            acrescentar(digitado)
          }}
          onFocus={() => setFocado(true)}
          onBlur={() => {
            setFocado(false)
            acrescentar(digitado)
          }}
        />
      )}
      {focado && !opcoes && (
        <Sugestoes de={rotulo} valores={sugerir(sugestoes, digitado).filter((v) => !valores.includes(v))} aoEscolher={acrescentar} />
      )}
    </Moldura>
  )
}
