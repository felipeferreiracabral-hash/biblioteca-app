import { criarBusca, type LivroIndexado } from './busca.ts'
import type { Livro } from './livro.ts'
import { FORMATOS, maiuscula, nomeDaNota, nomeDoAno, nomeDoIdioma, STATUS } from './rotulos.ts'

interface Faceta {
  nome: string
  valores: (l: Livro) => string[]
  rotulo?: (valor: string) => string
  /** Ordem fixa das opções. Sem ela, as mais frequentes vêm primeiro. */
  ordem?: string[]
}

const um = (valor: string | number | undefined) => (valor === undefined || valor === '' ? [] : [String(valor)])

/** Campos que quase todo livro tem e que a pesquisa do Claude costuma completar. */
const ESSENCIAIS = ['autores', 'editora', 'ano', 'paginas', 'idiomas'] as const

export function camposQueFaltam(l: Livro): string[] {
  return ESSENCIAIS.filter((campo) => {
    const valor = l[campo]
    return valor === undefined || valor === '' || (Array.isArray(valor) && !valor.length)
  })
}

export const FACETAS = {
  estante: { nome: 'Estante', valores: (l) => um(l.estante) },
  genero: { nome: 'Gênero', valores: (l) => um(l.genero), rotulo: maiuscula },
  assunto: { nome: 'Assunto', valores: (l) => l.assuntos ?? [] },
  status: {
    nome: 'Leitura',
    valores: (l) => [l.status],
    rotulo: (v) => STATUS[v as keyof typeof STATUS] ?? v,
    ordem: ['nao-lido', 'lendo', 'lido'],
  },
  autor: { nome: 'Autor', valores: (l) => l.autores ?? [] },
  tradutor: { nome: 'Tradutor', valores: (l) => l.tradutores ?? [] },
  editora: { nome: 'Editora', valores: (l) => um(l.editora) },
  idioma: { nome: 'Idioma do texto', valores: (l) => l.idiomas ?? [], rotulo: nomeDoIdioma },
  original: { nome: 'Idioma original', valores: (l) => um(l.idiomaOriginal), rotulo: nomeDoIdioma },
  local: { nome: 'Lugar na casa', valores: (l) => um(l.local) },
  etiqueta: { nome: 'Etiqueta', valores: (l) => l.etiquetas ?? [] },
  formato: {
    nome: 'Formato',
    valores: (l) => um(l.formato),
    rotulo: (v) => FORMATOS[v as keyof typeof FORMATOS] ?? v,
  },
  nota: {
    nome: 'Nota',
    valores: (l) => um(l.nota),
    rotulo: nomeDaNota,
    ordem: ['5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', '0.5'],
  },
  capa: {
    nome: 'Capa',
    valores: (l) => [l.capa ? 'com' : 'sem'],
    rotulo: (v) => (v === 'com' ? 'Com capa' : 'Sem capa'),
    ordem: ['com', 'sem'],
  },
  situacao: {
    nome: 'Situação dos dados',
    valores: (l) => [
      ...(l.revisar?.length ? ['conferir'] : []),
      ...(camposQueFaltam(l).length ? ['incompletos'] : []),
    ],
    rotulo: (v) => (v === 'conferir' ? 'Para conferir' : 'Dados incompletos'),
    ordem: ['conferir', 'incompletos'],
  },
} satisfies Record<string, Faceta>

export type ChaveFaceta = keyof typeof FACETAS
export const CHAVES = Object.keys(FACETAS) as ChaveFaceta[]
export const PRINCIPAIS: ChaveFaceta[] = ['estante', 'genero', 'assunto', 'status', 'autor']
export const OUTRAS = CHAVES.filter((c) => !PRINCIPAIS.includes(c))

const faceta = (chave: ChaveFaceta): Faceta => FACETAS[chave]
export const rotuloDaOpcao = (chave: ChaveFaceta, valor: string) => faceta(chave).rotulo?.(valor) ?? valor

export interface Faixa {
  de?: number
  ate?: number
}

export const FAIXAS = { ano: 'Ano da edição', anoOriginal: 'Ano da obra', paginas: 'Páginas' } as const
export type ChaveFaixa = keyof typeof FAIXAS
export const CHAVES_DE_FAIXA = Object.keys(FAIXAS) as ChaveFaixa[]

export const ORDENS = {
  relevancia: 'Relevância',
  titulo: 'Título',
  autor: 'Autor',
  'ano-novo': 'Ano, do mais novo',
  'ano-antigo': 'Ano, do mais antigo',
  'obra-antiga': 'Obra, da mais antiga',
  'paginas-menos': 'Páginas, do mais curto',
  'paginas-mais': 'Páginas, do mais longo',
  recentes: 'Inclusão, mais recente',
  antigos: 'Inclusão, mais antiga',
} as const
export type Ordem = keyof typeof ORDENS

export interface Consulta {
  texto: string
  comDescricao: boolean
  opcoes: Partial<Record<ChaveFaceta, string[]>>
  faixas: Partial<Record<ChaveFaixa, Faixa>>
  /** Vazia: relevância quando há busca, título quando não há. */
  ordem?: Ordem
}

export const CONSULTA_VAZIA: Consulta = { texto: '', comDescricao: false, opcoes: {}, faixas: {} }

export const ordemEfetiva = (c: Consulta): Ordem =>
  c.ordem && (c.ordem !== 'relevancia' || c.texto.trim()) ? c.ordem : c.texto.trim() ? 'relevancia' : 'titulo'

// Endereço

export function lerConsulta(parametros: URLSearchParams): Consulta {
  const consulta: Consulta = {
    texto: parametros.get('q') ?? '',
    comDescricao: parametros.get('descricao') === '1',
    opcoes: {},
    faixas: {},
  }
  for (const chave of CHAVES) {
    const valores = [...new Set(parametros.getAll(chave).filter(Boolean))]
    if (valores.length) consulta.opcoes[chave] = valores
  }
  for (const chave of CHAVES_DE_FAIXA) {
    const partes = /^(-?\d+)?-(-?\d+)?$/.exec(parametros.get(chave) ?? '')
    if (!partes || (!partes[1] && !partes[2])) continue
    consulta.faixas[chave] = {
      ...(partes[1] ? { de: Number(partes[1]) } : {}),
      ...(partes[2] ? { ate: Number(partes[2]) } : {}),
    }
  }
  const ordem = parametros.get('ordem')
  if (ordem && Object.hasOwn(ORDENS, ordem)) consulta.ordem = ordem as Ordem
  return consulta
}

export function escreverConsulta(c: Consulta): string {
  const p = new URLSearchParams()
  if (c.texto) p.set('q', c.texto)
  if (c.comDescricao) p.set('descricao', '1')
  for (const chave of CHAVES) for (const valor of c.opcoes[chave] ?? []) p.append(chave, valor)
  for (const chave of CHAVES_DE_FAIXA) {
    const f = c.faixas[chave]
    if (f && (f.de !== undefined || f.ate !== undefined)) p.set(chave, `${f.de ?? ''}-${f.ate ?? ''}`)
  }
  if (c.ordem) p.set('ordem', c.ordem)
  return p.toString()
}

// Mudanças

export function alternarOpcao(c: Consulta, chave: ChaveFaceta, valor: string): Consulta {
  const atuais = c.opcoes[chave] ?? []
  const novos = atuais.includes(valor) ? atuais.filter((v) => v !== valor) : [...atuais, valor]
  const { [chave]: _, ...resto } = c.opcoes
  return { ...c, opcoes: novos.length ? { ...resto, [chave]: novos } : resto }
}

export function mudarFaixa(c: Consulta, chave: ChaveFaixa, faixa: Faixa): Consulta {
  const { [chave]: _, ...resto } = c.faixas
  const vazia = faixa.de === undefined && faixa.ate === undefined
  return { ...c, faixas: vazia ? resto : { ...resto, [chave]: faixa } }
}

/** Remove os filtros e mantém a busca digitada e a ordenação. */
export const limparFiltros = (c: Consulta): Consulta => ({ ...c, comDescricao: false, opcoes: {}, faixas: {} })

export interface FiltroAtivo {
  id: string
  nome: string
  sem: Consulta
}

function nomeDaFaixa(chave: ChaveFaixa, { de, ate }: Faixa): string {
  if (chave === 'ano') {
    if (de !== undefined && ate !== undefined) return de === ate ? `Ano ${de}` : `De ${de} a ${ate}`
    return de !== undefined ? `Desde ${de}` : `Até ${ate}`
  }
  if (chave === 'anoOriginal') {
    if (de !== undefined && ate !== undefined) return `Obras de ${nomeDoAno(de)} a ${nomeDoAno(ate)}`
    return de !== undefined ? `Obras desde ${nomeDoAno(de)}` : `Obras até ${nomeDoAno(ate!)}`
  }
  if (de !== undefined && ate !== undefined) return `${de} a ${ate} páginas`
  return de !== undefined ? `${de} páginas ou mais` : `Até ${ate} páginas`
}

export function filtrosAtivos(c: Consulta): FiltroAtivo[] {
  return [
    // Muda o resultado das próximas buscas, então precisa estar à vista.
    ...(c.comDescricao
      ? [{ id: 'descricao', nome: 'Buscar nas descrições', sem: { ...c, comDescricao: false } }]
      : []),
    ...CHAVES.flatMap((chave) =>
      (c.opcoes[chave] ?? []).map((valor) => ({
        id: `${chave}:${valor}`,
        nome: rotuloDaOpcao(chave, valor),
        sem: alternarOpcao(c, chave, valor),
      })),
    ),
    ...CHAVES_DE_FAIXA.flatMap((chave) => {
      const faixa = c.faixas[chave]
      return faixa ? [{ id: chave, nome: nomeDaFaixa(chave, faixa), sem: mudarFaixa(c, chave, {}) }] : []
    }),
  ]
}

// Aplicação

export interface Opcao {
  valor: string
  rotulo: string
  quantidade: number
}

const naFaixa = (valor: number | undefined, f: Faixa) =>
  valor !== undefined && (f.de === undefined || valor >= f.de) && (f.ate === undefined || valor <= f.ate)

/** Dentro de um filtro as opções somam (OU). Entre filtros diferentes restringem (E). */
function criarTestes(c: Consulta): { chave: ChaveFaceta | ChaveFaixa; passa: (l: Livro) => boolean }[] {
  return [
    ...CHAVES.flatMap((chave) => {
      const escolhidos = c.opcoes[chave]
      if (!escolhidos?.length) return []
      const conjunto = new Set(escolhidos)
      return [{ chave, passa: (l: Livro) => faceta(chave).valores(l).some((v) => conjunto.has(v)) }]
    }),
    ...CHAVES_DE_FAIXA.flatMap((chave) => {
      const faixa = c.faixas[chave]
      return faixa ? [{ chave, passa: (l: Livro) => naFaixa(l[chave], faixa) }] : []
    }),
  ]
}

const comparador = new Intl.Collator('pt-BR', { numeric: true, ignorePunctuation: true })

/** Valores ausentes ficam sempre no fim, qualquer que seja o sentido. */
function porValor<T>(valor: (l: Livro) => T | undefined, comparar: (a: T, b: T) => number) {
  return (a: Livro, b: Livro) => {
    const va = valor(a)
    const vb = valor(b)
    if (va === undefined || vb === undefined) return va === vb ? 0 : va === undefined ? 1 : -1
    return comparar(va, vb)
  }
}

const crescente = (a: number, b: number) => a - b
const decrescente = (a: number, b: number) => b - a
const texto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const porTitulo = porValor((l) => l.titulo, comparador.compare)

const COMPARACOES: Record<Exclude<Ordem, 'relevancia'>, (a: Livro, b: Livro) => number> = {
  titulo: porTitulo,
  autor: porValor((l) => l.autores?.[0], comparador.compare),
  'ano-novo': porValor((l) => l.ano, decrescente),
  'ano-antigo': porValor((l) => l.ano, crescente),
  'obra-antiga': porValor((l) => l.anoOriginal, crescente),
  'paginas-menos': porValor((l) => l.paginas, crescente),
  'paginas-mais': porValor((l) => l.paginas, decrescente),
  recentes: porValor((l) => l.adicionadoEm, (a, b) => texto(b, a)),
  antigos: porValor((l) => l.adicionadoEm, texto),
}

/** O índice precisa vir ordenado por título (`ordenarPorTitulo`), que é o desempate de todas as ordens. */
export function consultar(indice: LivroIndexado[], c: Consulta): Livro[] {
  const relevancia = criarBusca(c.texto, c.comDescricao)
  const testes = criarTestes(c)
  const achados: { livro: Livro; pontos: number }[] = []
  for (const item of indice) {
    if (!testes.every((t) => t.passa(item.livro))) continue
    const pontos = relevancia(item)
    if (pontos) achados.push({ livro: item.livro, pontos })
  }
  const ordem = ordemEfetiva(c)
  if (ordem === 'relevancia') achados.sort((a, b) => b.pontos - a.pontos)
  else if (ordem !== 'titulo') achados.sort((a, b) => COMPARACOES[ordem](a.livro, b.livro))
  return achados.map((a) => a.livro)
}

export const ordenarPorTitulo = (livros: Livro[]) => [...livros].sort(porTitulo)

/**
 * Opções de cada filtro com a quantidade de livros que a pessoa verá ao marcá-las:
 * respeita a busca e os outros filtros, mas não as escolhas do próprio filtro.
 */
export function contarOpcoes(indice: LivroIndexado[], c: Consulta): Record<ChaveFaceta, Opcao[]> {
  const relevancia = criarBusca(c.texto, c.comDescricao)
  const testes = criarTestes(c)
  const contagens = Object.fromEntries(CHAVES.map((k) => [k, new Map<string, number>()])) as Record<
    ChaveFaceta,
    Map<string, number>
  >
  for (const item of indice) {
    if (!relevancia(item)) continue
    const falhas = testes.filter((t) => !t.passa(item.livro))
    if (falhas.length > 1) continue
    for (const chave of CHAVES) {
      if (falhas.length && falhas[0]!.chave !== chave) continue
      const mapa = contagens[chave]
      for (const valor of new Set(faceta(chave).valores(item.livro))) mapa.set(valor, (mapa.get(valor) ?? 0) + 1)
    }
  }
  return Object.fromEntries(
    CHAVES.map((chave) => {
      const mapa = contagens[chave]
      // Uma opção marcada continua visível, mesmo sem livros, para poder ser desmarcada.
      for (const valor of c.opcoes[chave] ?? []) if (!mapa.has(valor)) mapa.set(valor, 0)
      const { ordem } = faceta(chave)
      const opcoes = [...mapa].map(([valor, quantidade]) => ({
        valor,
        quantidade,
        rotulo: rotuloDaOpcao(chave, valor),
      }))
      opcoes.sort((a, b) =>
        ordem
          ? ordem.indexOf(a.valor) - ordem.indexOf(b.valor)
          : b.quantidade - a.quantidade || comparador.compare(a.rotulo, b.rotulo),
      )
      return [chave, opcoes]
    }),
  ) as Record<ChaveFaceta, Opcao[]>
}
