import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import { useAcervo } from '../dados/acervo.ts'
import { useCapa } from '../dados/capas.ts'
import { medidasDaLombada, montarPrateleiras, tituloDaLombada, type Prateleira } from '../dominio/estante.ts'
import { alternarOpcao, CONSULTA_VAZIA } from '../dominio/filtros.ts'
import type { Livro } from '../dominio/livro.ts'
import { paletaDoLivro, tintaSobre } from '../dominio/marcador.ts'
import { contarLivros } from '../dominio/rotulos.ts'
import { guardarLado, lerLado, useRolagem } from '../rolagem.ts'
import { enderecoDoAcervo, enderecoDoLivro } from '../rota.ts'
import { Capa } from './Capa.tsx'
import { AvancoNaCapa } from './Leituras.tsx'
import { Ligacao } from './Ligacao.tsx'

const descrever = (l: Livro) => (l.autores?.length ? `${l.titulo}, de ${l.autores.join(', ')}` : l.titulo)

interface Propriedades {
  endereco: string
  livros: Livro[]
  destacarLeitura: boolean
}

export function Estante({ endereco, livros, destacarLeitura }: Propriedades) {
  useRolagem(endereco)
  const { estantes } = useAcervo()
  const prateleiras = useMemo(() => montarPrateleiras(livros, estantes), [livros, estantes])
  const lendo = useMemo(() => (destacarLeitura ? livros.filter((l) => l.status === 'lendo') : []), [livros, destacarLeitura])
  return (
    <>
      {lendo.length > 0 && (
        <section className="lendo-agora">
          <h2>Lendo agora</h2>
          <Trilho chave={`${endereco} lendo`} className="trilho">
            {lendo.map((l) => (
              <li key={l.id}>
                <Ligacao para={enderecoDoLivro(l.id)}>
                  <Capa livro={l} destaque />
                  <AvancoNaCapa livro={l} />
                  <span className="so-leitor">{descrever(l)}</span>
                </Ligacao>
              </li>
            ))}
          </Trilho>
        </section>
      )}
      {prateleiras.map((p) => (
        <Fileira key={p.nome} prateleira={p} endereco={endereco} />
      ))}
    </>
  )
}

function Fileira({ prateleira: { nome, estante, livros }, endereco }: { prateleira: Prateleira; endereco: string }) {
  return (
    <section className="prateleira">
      <h2>
        {estante ? (
          <Ligacao para={enderecoDoAcervo(alternarOpcao(CONSULTA_VAZIA, 'estante', estante))}>{nome}</Ligacao>
        ) : (
          <span>{nome}</span>
        )}
        <span className="quantidade">{contarLivros(livros.length)}</span>
      </h2>
      <Trilho chave={`${endereco} ${nome}`} className="trilho lombadas">
        {livros.map((l) => (
          <Lombada key={l.id} livro={l} />
        ))}
      </Trilho>
    </section>
  )
}

function Trilho({ chave, className, children }: { chave: string; className: string; children: React.ReactNode }) {
  const lista = useRef<HTMLUListElement>(null)
  useLayoutEffect(() => {
    const lado = lerLado(chave)
    if (lado && lista.current) lista.current.scrollLeft = lado
  }, [chave])
  return (
    <ul ref={lista} className={className} onScroll={(e) => guardarLado(chave, e.currentTarget.scrollLeft)}>
      {children}
    </ul>
  )
}

const Lombada = memo(function Lombada({ livro }: { livro: Livro }) {
  const elemento = useRef<HTMLLIElement>(null)
  const foto = useCapa(livro.capa, elemento)
  const paleta = paletaDoLivro(livro)
  const { largura, altura } = medidasDaLombada(livro)
  const estilo = {
    '--capa': foto?.cor ?? paleta.fundo,
    '--capa-tinta': foto ? tintaSobre(foto.cor) : paleta.tinta,
    width: `${largura}rem`,
    height: `${altura}rem`,
  } as CSSProperties
  return (
    <li ref={elemento}>
      <Ligacao para={enderecoDoLivro(livro.id)} className="lombada" style={estilo}>
        <span aria-hidden="true">{tituloDaLombada(livro.titulo)}</span>
        <span className="so-leitor">{descrever(livro)}</span>
      </Ligacao>
    </li>
  )
})
