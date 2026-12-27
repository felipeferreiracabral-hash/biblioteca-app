import type { Anotacao, Leitura, Livro, Status } from './livro.ts'
import type { Editar } from './operacoes.ts'

export type MudancaDoDiario = Pick<Editar, 'mudancas' | 'leituras' | 'anotacoes'>

/** Leitura em curso: a mais recente ainda sem data de término. */
export const leituraAberta = (livro: Livro): Leitura | undefined => livro.leituras?.findLast((l) => !l.fim)

/**
 * Trocar a situação também registra o dia, mas só do que acontece agora. Livro que passa direto de
 * "Não lido" a "Lido" pode ter sido lido há anos: fica sem data até a pessoa informar.
 */
export function mudarSituacao(livro: Livro, status: Status, hoje: string, idNovo: string): MudancaDoDiario {
  const mudancas = { status }
  const aberta = leituraAberta(livro)
  if (status === 'lendo') {
    if (aberta) return { mudancas }
    // Tocou em "Lido" por engano: continua a mesma leitura, em vez de começar outra.
    const deHoje = livro.leituras?.findLast((l) => l.fim === hoje)
    if (livro.status === 'lido' && deHoje) return { mudancas, leituras: { [deHoje.id]: { fim: null } } }
    return { mudancas, leituras: { [idNovo]: { inicio: hoje } } }
  }
  if (status === 'lido') {
    if (aberta) return { mudancas, leituras: { [aberta.id]: { fim: hoje } } }
    return livro.status === 'lendo' ? { mudancas, leituras: { [idNovo]: { fim: hoje } } } : { mudancas }
  }
  // Tocou em "Lendo" por engano: não houve leitura.
  if (aberta && aberta.inicio === hoje && aberta.pagina === undefined) return { mudancas, leituras: { [aberta.id]: null } }
  return { mudancas }
}

export const mudarPagina = (livro: Livro, pagina: number | null, idNovo: string): MudancaDoDiario => ({
  mudancas: {},
  leituras: { [leituraAberta(livro)?.id ?? idNovo]: { pagina } },
})

/** Página digitada, `null` se ficou em branco ou a mensagem de erro. */
export function lerPagina(digitado: string, total?: number): { pagina: number | null } | { erro: string } {
  const texto = digitado.trim()
  if (!texto) return { pagina: null }
  const pagina = /^\d+$/.test(texto) ? Number(texto) : 0
  if (pagina < 1 || pagina > 20000) return { erro: 'Digite só o número da página.' }
  if (total && pagina > total) return { erro: `Este livro tem ${total} páginas. Confira o número ou corrija o total em Editar.` }
  return { pagina }
}

export const porcentagem = (pagina: number, total: number) => Math.min(100, Math.round((pagina / total) * 100))

/** Confere as datas. `emCurso` é a leitura que ainda não terminou, a única que pode ficar sem término. */
export function erroDasDatas(inicio: string, fim: string, hoje: string, emCurso: boolean): string {
  if (!fim && !emCurso) return 'Informe quando você terminou.'
  if (!fim && !inicio) return 'Informe quando você começou.'
  if (inicio > hoje || fim > hoje) return 'A data não pode ser depois de hoje.'
  if (inicio && fim && inicio > fim) return 'O término não pode ser antes do início.'
  return ''
}

/** Dias de leitura, contando o primeiro e o último. */
export function diasDeLeitura({ inicio, fim }: Leitura): number | undefined {
  if (!inicio || !fim) return undefined
  const dias = Math.round((Date.parse(fim) - Date.parse(inicio)) / 86_400_000) + 1
  return dias > 0 ? dias : undefined
}

export interface AnoDeLeitura {
  ano: string
  leituras: { livro: Livro; leitura: Leitura }[]
  /** Soma das páginas dos livros que têm esse dado. */
  paginas: number
}

/** Leituras de um livro, da mais recente para a mais antiga. A que não terminou vem primeiro. */
export const leiturasDoLivro = (livro: Livro): Leitura[] =>
  [...(livro.leituras ?? [])].sort((a, b) => (b.fim ?? '9999').localeCompare(a.fim ?? '9999') || (b.inicio ?? '').localeCompare(a.inicio ?? ''))

/** Leituras terminadas, da mais recente para a mais antiga. */
export function leiturasPorAno(livros: Iterable<Livro>): AnoDeLeitura[] {
  const todas = [...livros].flatMap((livro) => (livro.leituras ?? []).flatMap((leitura) => (leitura.fim ? [{ livro, leitura }] : [])))
  todas.sort((a, b) => (a.leitura.fim! < b.leitura.fim! ? 1 : a.leitura.fim! > b.leitura.fim! ? -1 : 0))
  const anos = new Map<string, AnoDeLeitura>()
  for (const item of todas) {
    const ano = item.leitura.fim!.slice(0, 4)
    const grupo = anos.get(ano) ?? { ano, leituras: [], paginas: 0 }
    grupo.leituras.push(item)
    grupo.paginas += item.livro.paginas ?? 0
    anos.set(ano, grupo)
  }
  return [...anos.values()]
}

/** Citações e anotações de todos os livros, da mais recente para a mais antiga. */
export function todasAsAnotacoes(livros: Iterable<Livro>): { livro: Livro; anotacao: Anotacao }[] {
  return [...livros]
    .flatMap((livro) => (livro.anotacoes ?? []).map((anotacao) => ({ livro, anotacao })))
    .sort((a, b) => (b.anotacao.criadaEm ?? '').localeCompare(a.anotacao.criadaEm ?? ''))
}

/** Um trecho guardado pela pessoa, sempre o mesmo durante o dia. */
export function citacaoDoDia(livros: Iterable<Livro>, hoje: string): { livro: Livro; anotacao: Anotacao } | undefined {
  const citacoes = todasAsAnotacoes(livros).filter(({ anotacao }) => anotacao.tipo === 'citacao' && anotacao.texto)
  if (!citacoes.length) return undefined
  // Percorre todas antes de repetir. A ordem de criação não muda quando chega uma nova.
  citacoes.reverse()
  return citacoes[Math.floor(Date.parse(hoje) / 86_400_000) % citacoes.length]
}

export const lidosNoAno = (livros: Iterable<Livro>, ano: string) => leiturasPorAno(livros).find((g) => g.ano === ano)?.leituras.length ?? 0
