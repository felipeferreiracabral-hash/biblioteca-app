import { alternarOpcao, CONSULTA_VAZIA, type Consulta } from './filtros.ts'
import type { Livro, Status } from './livro.ts'
import { sorteio } from './marcador.ts'
import { normalizar } from './texto.ts'

export interface Prateleira {
  nome: string
  livros: Livro[]
  /** Estante do vocabulário, quando a prateleira corresponde a um filtro. */
  estante?: string
}

const PARENTESCOS = new Set(['junior', 'jr', 'filho', 'neto', 'sobrinho'])

/** Nome para ordenar como em uma biblioteca: pelo último sobrenome. */
function sobrenome(livro: Livro): string {
  const partes = normalizar(livro.autores?.[0] ?? '').split(' ').filter(Boolean)
  while (partes.length > 1 && PARENTESCOS.has(partes.at(-1)!)) partes.pop()
  return partes.length ? [partes.at(-1), ...partes.slice(0, -1)].join(' ') : ''
}

/**
 * Uma prateleira para cada estante do vocabulário, na ordem dele. Dentro dela, os livros seguem o sobrenome
 * de quem escreveu. O livro ainda sem estante fica na última, para nenhum sumir.
 */
export function montarPrateleiras(livros: Livro[], ordem: string[] = []): Prateleira[] {
  const grupos = new Map<string, { chave: string; livro: Livro }[]>()
  const temEstantes = livros.some((l) => l.estante)
  for (const livro of livros) {
    const chave = sobrenome(livro)
    const nome = temEstantes ? (livro.estante ?? '') : letraDe(chave)
    const grupo = grupos.get(nome)
    if (grupo) grupo.push({ chave, livro })
    else grupos.set(nome, [{ chave, livro }])
  }
  const lugar = (nome: string) => {
    const i = ordem.indexOf(nome)
    return !nome ? Infinity : i < 0 ? ordem.length : i
  }
  return [...grupos]
    .sort(([a], [b]) => (a === b ? 0 : lugar(a) === lugar(b) ? a.localeCompare(b, 'pt-BR') : lugar(a) - lugar(b)))
    .map(([nome, grupo]) => ({
      ...(temEstantes
        ? { nome: nome || 'Ainda sem estante', ...(nome ? { estante: nome } : {}) }
        : { nome: nome ? `Autores com ${nome}` : 'Sem autor informado' }),
      livros: grupo.sort((a, b) => Number(!a.chave) - Number(!b.chave) || a.chave.localeCompare(b.chave)).map((g) => g.livro),
    }))
}

const letraDe = (chave: string) => (/^\p{L}/u.test(chave) ? chave.charAt(0).toUpperCase() : '')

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
