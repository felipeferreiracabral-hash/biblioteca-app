import { useRef, type CSSProperties, type ReactNode } from 'react'
import { useCapa } from '../dados/capas.ts'
import type { Livro } from '../dominio/livro.ts'
import { desenhoDoLivro, paletaDoLivro, type Desenho, type Paleta } from '../dominio/marcador.ts'

/** Desenhos em um quadro de 100 por 150. O título ocupa a parte de cima. */
const DESENHAR: Record<Desenho, (p: Paleta) => ReactNode> = {
  mare: ({ tinta, detalhe }) => (
    <>
      <circle cx="70" cy="84" r="13" fill={tinta} />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M0 ${105 + i * 8}q12.5-9 25 0t25 0 25 0 25 0`}
          fill="none"
          stroke={i % 2 ? detalhe : tinta}
          strokeWidth="2.4"
        />
      ))}
    </>
  ),
  arcos: ({ fundo, tinta, detalhe }) =>
    [62, 49, 37, 25, 13].map((r, i) => (
      <circle key={r} cx="50" cy="138" r={r} fill={i % 2 ? fundo : i === 2 ? detalhe : tinta} />
    )),
  lua: ({ fundo, tinta, detalhe }) => (
    <>
      <circle cx="50" cy="104" r="31" fill={tinta} />
      <circle cx="63" cy="95" r="27" fill={fundo} />
      <circle cx="68" cy="91" r="5.5" fill={detalhe} />
    </>
  ),
  colunas: ({ tinta, detalhe }) =>
    [0, 1, 2, 3, 4].map((i) => (
      <path key={i} d={`M${10 + i * 17} 136V${114 - i * 9}a6 6 0 0 1 12 0V136Z`} fill={i === 3 ? detalhe : tinta} />
    )),
  diagonal: ({ tinta, detalhe }) => (
    <>
      <path d="M0 134 100 78V150H0Z" fill={tinta} />
      <path d="M0 150 100 106V150Z" fill={detalhe} />
      <circle cx="24" cy="96" r="8" fill={detalhe} />
    </>
  ),
  horizonte: ({ tinta, detalhe }) => (
    <>
      <path d="M18 108a32 32 0 0 1 64 0Z" fill={tinta} />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={18 + i * 7} y={113 + i * 7} width={64 - i * 14} height="2.6" fill={i % 2 ? tinta : detalhe} />
      ))}
    </>
  ),
}

/** Capa criada pelo aplicativo, até a pessoa colocar a foto. */
export function CapaDesenhada({ livro, comTitulo }: { livro: Livro; comTitulo: boolean }) {
  const paleta = paletaDoLivro(livro)
  const tamanho = livro.titulo.length > 60 ? 'capa-titulo capa-titulo-longo' : 'capa-titulo'
  return (
    <div className="capa-desenhada" aria-hidden="true" style={{ '--capa': paleta.fundo, '--capa-tinta': paleta.tinta } as CSSProperties}>
      <svg viewBox={comTitulo ? '0 0 100 150' : '0 38 100 112'} preserveAspectRatio="xMidYMax slice">
        {DESENHAR[desenhoDoLivro(livro)](paleta)}
      </svg>
      {comTitulo && <span className={tamanho}>{livro.titulo}</span>}
    </div>
  )
}

/** Foto original da capa ou, sem ela, uma capa desenhada. */
export function Capa({ livro, destaque = false }: { livro: Livro; destaque?: boolean }) {
  const elemento = useRef<HTMLDivElement>(null)
  const foto = useCapa(livro.capa, elemento)
  return (
    <div ref={elemento} className={destaque ? 'capa capa-destaque' : 'capa'}>
      {foto ? <img src={foto.endereco} alt="" /> : <CapaDesenhada livro={livro} comTitulo={destaque} />}
    </div>
  )
}
