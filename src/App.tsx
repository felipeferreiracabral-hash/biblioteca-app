import { useMemo, type ComponentType } from 'react'
import { useAcervo } from './dados/acervo.ts'
import { lerConsulta } from './dominio/filtros.ts'
import { useRota } from './rota.ts'
import { Acervo } from './telas/Acervo.tsx'
import { Anotar } from './telas/Anotar.tsx'
import { Autor } from './telas/Autor.tsx'
import { Cartao } from './telas/Cartao.tsx'
import { Conectar } from './telas/Conectar.tsx'
import { Conferir } from './telas/Conferir.tsx'
import { Configuracoes } from './telas/Configuracoes.tsx'
import { Desejos, NovoDesejo } from './telas/Desejos.tsx'
import { Diario } from './telas/Diario.tsx'
import { EditarLivro, NovoLivro } from './telas/EditarLivro.tsx'
import { Filtros } from './telas/Filtros.tsx'
import { Guardar, Lugares } from './telas/Lugares.tsx'
import { Menu } from './telas/Menu.tsx'
import { LivrosDoPlano, Planos, TelaPlano } from './telas/Planos.tsx'
import { Proxima } from './telas/Proxima.tsx'
import { Retrato } from './telas/Retrato.tsx'
import { TelaLivro } from './telas/TelaLivro.tsx'

const FIXAS: Partial<Record<string, ComponentType>> = {
  '/menu': Menu,
  '/retrato': Retrato,
  '/proxima': Proxima,
  '/planos': Planos,
  '/desejos': Desejos,
  '/conferir': Conferir,
  '/lugares': Lugares,
  '/lugares/guardar': Guardar,
  '/configuracoes': Configuracoes,
}

export function App() {
  const { fase } = useAcervo()
  const { caminho, parametros } = useRota()
  const consulta = useMemo(() => lerConsulta(parametros), [parametros])
  if (fase === 'abrindo') return null
  if (fase === 'sem-acesso') return <Conectar />
  const [, doCartao, citacao] = /^\/livro\/([^/]+)\/anotacao\/([^/]+)\/cartao$/.exec(caminho) ?? []
  if (doCartao && citacao) return <Cartao key={caminho} livroId={decodificar(doCartao)} id={decodificar(citacao)} />
  const [, daAnotacao, anotacao] = /^\/livro\/([^/]+)\/anotacao(?:\/([^/]+))?$/.exec(caminho) ?? []
  if (daAnotacao) return <Anotar key={caminho} livroId={decodificar(daAnotacao)} id={anotacao && decodificar(anotacao)} />
  const [, livro, editar] = /^\/livro\/([^/]+)(\/editar)?$/.exec(caminho) ?? []
  if (livro && editar) return <EditarLivro key={livro} id={decodificar(livro)} />
  if (livro) return <TelaLivro key={livro} id={decodificar(livro)} />
  if (caminho === '/novo') return <NovoLivro key={parametros.get('desejo')} desejoId={parametros.get('desejo')} />
  const [, autor] = /^\/autor\/([^/]+)$/.exec(caminho) ?? []
  if (autor) return <Autor key={autor} nome={decodificar(autor)} />
  const [, plano, livrosDoPlano] = /^\/planos\/([^/]+)(\/livros)?$/.exec(caminho) ?? []
  if (plano && livrosDoPlano) return <LivrosDoPlano key={plano} id={decodificar(plano)} />
  if (plano) return <TelaPlano key={plano} id={decodificar(plano)} />
  const Fixa = FIXAS[caminho]
  if (Fixa) return <Fixa />
  if (caminho === '/desejos/novo') return <NovoDesejo escanear={parametros.has('escanear')} />
  if (caminho === '/diario') return <Diario aba={parametros.get('ver') === 'citacoes' ? 'citacoes' : 'leituras'} />
  if (caminho === '/filtros') return <Filtros consulta={consulta} />
  return <Acervo consulta={consulta} />
}

function decodificar(texto: string): string {
  try {
    return decodeURIComponent(texto)
  } catch {
    return texto
  }
}
