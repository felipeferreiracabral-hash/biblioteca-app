import type { ReactNode } from 'react'
import type { Livro } from '../dominio/livro.ts'
import { enderecoDoLivro } from '../rota.ts'
import { Capa } from './Capa.tsx'
import { Ligacao } from './Ligacao.tsx'

export function TextoDoLivro({ livro, detalhe, children }: { livro: Livro; detalhe?: ReactNode; children?: ReactNode }) {
  return (
    <span className="item-texto">
      <span className="item-titulo">{livro.titulo}</span>
      <span className="item-autor">{livro.autores?.join(', ') || 'Autor não informado'}</span>
      {detalhe && <span className="item-detalhe">{detalhe}</span>}
      {children}
    </span>
  )
}

/** Livro em uma lista. `children` fica sob o texto, dentro da ligação, e `acao`, ao lado dela. */
export function LinhaDoLivro({ livro, detalhe, acao, children }: { livro: Livro; detalhe?: ReactNode; acao?: ReactNode; children?: ReactNode }) {
  return (
    <li className={acao ? 'com-acao' : undefined}>
      <Ligacao para={enderecoDoLivro(livro.id)} className="item">
        <Capa livro={livro} />
        <TextoDoLivro livro={livro} detalhe={detalhe}>
          {children}
        </TextoDoLivro>
      </Ligacao>
      {acao}
    </li>
  )
}
