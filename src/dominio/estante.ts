import { alternarOpcao, CONSULTA_VAZIA, type Consulta } from './filtros.ts'
import type { Livro, Status } from './livro.ts'
import { sorteio } from './marcador.ts'
import { maiuscula } from './rotulos.ts'
import { normalizar } from './texto.ts'

export interface Prateleira {
  nome: string
  livros: Livro[]
  /** Gênero da prateleira, quando ela corresponde a um filtro. */
  genero?: string
}

const PARENTESCOS = new Set(['junior', 'jr', 'filho', 'neto', 'sobrinho'])

/** Nome para ordenar como em uma biblioteca: pelo último sobrenome. */
function sobrenome(livro: Livro): string {
  const partes = normalizar(livro.autores?.[0] ?? '').split(' ').filter(Boolean)
  while (partes.length > 1 && PARENTESCOS.has(partes.at(-1)!)) partes.pop()
  return partes.length ? [partes.at(-1), ...partes.slice(0, -1)].join(' ') : ''
}

/**
 * Prateleiras por gênero, da maior para a menor. O livro que a pesquisa ainda não
 * classificou fica pela letra do sobrenome de quem escreveu, para nenhum sumir.
 */
export function montarPrateleiras(livros: Livro[]): Prateleira[] {
  const generos = new Map<string, Livro[]>()
  const letras = new Map<string, { chave: string; livro: Livro }[]>()
  for (const livro of livros) {
    if (livro.genero) {
      const grupo = generos.get(livro.genero)
      if (grupo) grupo.push(livro)
      else generos.set(livro.genero, [livro])
      continue
    }
    const chave = sobrenome(livro)
    const inicial = chave.charAt(0).toUpperCase()
    const letra = /\p{L}/u.test(inicial) ? inicial : ''
    const grupo = letras.get(letra)
    if (grupo) grupo.push({ chave, livro })
    else letras.set(letra, [{ chave, livro }])
  }
  return [
    ...[...generos]
      .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b, 'pt-BR'))
      .map(([genero, grupo]) => ({ nome: maiuscula(genero), genero, livros: grupo })),
    ...[...letras]
      .sort(([a], [b]) => (a ? (b ? a.localeCompare(b, 'pt-BR') : -1) : b ? 1 : 0))
      .map(([letra, grupo]) => ({
        nome: letra ? `Autores com ${letra}` : 'Sem autor informado',
        livros: grupo.sort((a, b) => a.chave.localeCompare(b.chave)).map((g) => g.livro),
      })),
  ]
}

/** Medidas da lombada em rem. A largura acompanha as páginas e nunca fica menor que o alvo de toque. */
export function medidasDaLombada(livro: Livro): { largura: number; altura: number } {
  const paginas = Math.min(Math.max(livro.paginas ?? 200, 0), 900)
  return { largura: 2.75 + paginas / 400, altura: 11.5 + (sorteio(livro.id) % 6) * 0.45 }
}

/** Título para a lombada: sem o que vem depois dos dois-pontos e cortado entre palavras. */
export function tituloDaLombada(titulo: string, limite = 42): string {
  const curto = titulo.split(/:\s/)[0]!.trim() || titulo
  if (curto.length <= limite) return curto
  const corte = curto.slice(0, limite)
  return corte.slice(0, corte.lastIndexOf(' ') > 0 ? corte.lastIndexOf(' ') : limite).replace(/[\s,;.–-]+$/, '') + '…'
}

/** Única situação de leitura escolhida, ou `undefined` se nenhuma ou várias. */
export function statusUnico(c: Consulta): Status | undefined {
  return c.opcoes.status?.length === 1 ? (c.opcoes.status[0] as Status) : undefined
}

export function comStatus(c: Consulta, status?: Status): Consulta {
  const { status: _, ...opcoes } = c.opcoes
  return status ? alternarOpcao({ ...c, opcoes }, 'status', status) : { ...c, opcoes }
}

/** A estante aparece enquanto a pessoa não busca, ordena ou filtra por algo além da situação de leitura. */
export function mostraEstante(c: Consulta): boolean {
  return (
    !c.texto.trim() &&
    !c.ordem &&
    !Object.keys(c.faixas).length &&
    Object.keys(c.opcoes).every((chave) => chave === 'status') &&
    (c.opcoes.status?.length ?? 0) <= 1
  )
}

/** A mesma situação de leitura, de volta à estante. */
export const consultaDaEstante = (c: Consulta): Consulta => comStatus(CONSULTA_VAZIA, statusUnico(c))
