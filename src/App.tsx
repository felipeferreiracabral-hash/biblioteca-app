import { useMemo } from 'react'
import { useAcervo } from './dados/acervo.ts'
import { lerConsulta } from './dominio/filtros.ts'
import { useRota } from './rota.ts'
import { Acervo } from './telas/Acervo.tsx'
import { Conectar } from './telas/Conectar.tsx'
import { Configuracoes } from './telas/Configuracoes.tsx'
import { EditarLivro, NovoLivro } from './telas/EditarLivro.tsx'
import { Filtros } from './telas/Filtros.tsx'
import { TelaLivro } from './telas/TelaLivro.tsx'

export function App() {
  const { fase } = useAcervo()
  const { caminho, parametros } = useRota()
  const consulta = useMemo(() => lerConsulta(parametros), [parametros])
  if (fase === 'abrindo') return null
  if (fase === 'sem-acesso') return <Conectar />
  const [, livro, editar] = /^\/livro\/([^/]+)(\/editar)?$/.exec(caminho) ?? []
  if (livro && editar) return <EditarLivro key={livro} id={decodificar(livro)} />
  if (livro) return <TelaLivro key={livro} id={decodificar(livro)} />
  if (caminho === '/novo') return <NovoLivro />
  if (caminho === '/filtros') return <Filtros consulta={consulta} />
  if (caminho === '/configuracoes') return <Configuracoes />
  return <Acervo consulta={consulta} />
}

function decodificar(texto: string): string {
  try {
    return decodeURIComponent(texto)
  } catch {
    return texto
  }
}
