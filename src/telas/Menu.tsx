import { useMemo } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Barra } from '../componentes/Barra.tsx'
import { Icone, type NomeDoIcone } from '../componentes/Icone.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { pendencias } from '../dominio/conferencia.ts'
import { contarLivros } from '../dominio/rotulos.ts'
import { ENDERECO_DO_DIARIO, ENDERECOS } from '../rota.ts'

export function Menu() {
  const { porId, pessoal } = useAcervo()
  const aConferir = useMemo(() => pendencias(porId.values()).length, [porId])
  const itens: [para: string, icone: NomeDoIcone, nome: string, sobre: string][] = [
    [ENDERECOS.proxima, 'dado', 'O que ler agora', 'Sorteia um livro que você ainda não leu'],
    [ENDERECO_DO_DIARIO, 'diario', 'Diário de leitura', 'Leituras, meta do ano e trechos guardados'],
    [ENDERECOS.planos, 'lista', 'Planos de leitura', pessoal.planos.length ? contar(pessoal.planos.length, 'plano') : 'Suas listas de leitura, em ordem'],
    [ENDERECOS.desejos, 'marcador', 'Lista de desejos', pessoal.desejos.length ? contar(pessoal.desejos.length, 'livro') : 'O que você quer comprar'],
    [ENDERECOS.retrato, 'retrato', 'Retrato da biblioteca', 'Seus livros por século, autor e estante'],
    [ENDERECOS.lugares, 'casa', 'Lugares na casa', 'Onde cada livro está guardado'],
    [ENDERECOS.conferir, 'certo', 'Conferência rápida', aConferir ? `${contarLivros(aConferir)} com algo a conferir` : 'Nada a conferir'],
    ['#/configuracoes', 'ajustes', 'Configurações', 'Chave de acesso e atualização'],
  ]
  return (
    <>
      <Barra titulo="Menu" />
      <main>
        <Aviso />
        <nav aria-label="Menu">
          <ul className="menu">
            {itens.map(([para, icone, nome, sobre]) => (
              <li key={para}>
                <Ligacao para={para}>
                  <Icone nome={icone} />
                  <span>
                    <span className="menu-nome">{nome}</span>
                    <span className="nota">{sobre}</span>
                  </span>
                </Ligacao>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </>
  )
}

const contar = (n: number, nome: string) => `${n} ${nome}${n === 1 ? '' : 's'}`
