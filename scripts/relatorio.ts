import type { Livro } from '../src/dominio/livro.ts'
import type { Resultado } from './converter.ts'

type Registros = Record<string, string>[]

const escapar = (texto: string) => texto.replaceAll('|', '\\|')

function contarIsbnRepetido(isbns: string[]): number {
  return isbns.length - new Set(isbns).size
}

/** Compara os totais do CSV com os da base gerada. */
export function totais(registros: Registros, livros: Livro[]): [string, number, number][] {
  const noCsv = (coluna: string) => registros.filter((r) => r[coluna]?.trim()).length
  const naBase = (campo: keyof Livro) => livros.filter((l) => l[campo] !== undefined).length
  const semCsv = (coluna: string) => registros.length - noCsv(coluna)
  const semBase = (campo: keyof Livro) => livros.length - naBase(campo)
  return [
    ['Livros', registros.length, livros.length],
    ['Lidos', registros.filter((r) => r['Read'] === '1').length, livros.filter((l) => l.status === 'lido').length],
    ['Não lidos', registros.filter((r) => r['Read'] === '0').length, livros.filter((l) => l.status === 'nao-lido').length],
    ['Com nota', noCsv('My Rating'), naBase('nota')],
    ['Com ISBN', noCsv('ISBN'), naBase('isbn')],
    ['Sem ISBN', semCsv('ISBN'), semBase('isbn')],
    [
      'ISBN repetido',
      contarIsbnRepetido(registros.map((r) => r['ISBN'] ?? '').filter(Boolean)),
      contarIsbnRepetido(livros.flatMap((l) => l.isbn ?? [])),
    ],
    ['Com descrição', noCsv('Description'), naBase('descricao')],
    ['Sem editora', semCsv('Publisher'), semBase('editora')],
    ['Sem páginas', semCsv('Page Count'), semBase('paginas')],
    ['Sem ano', semCsv('Published At'), semBase('ano')],
    ['Sem idioma', semCsv('Language'), semBase('idiomas')],
    ['Sem formato', semCsv('Format'), semBase('formato')],
    ['Sem categoria', semCsv('Categories'), semBase('categorias')],
  ]
}

export function gerarRelatorio(registros: Registros, { livros, trocas }: Resultado): string {
  const paraRevisar = livros.filter((l) => l.revisar)
  const porMotivo = new Map<string, Livro[]>()
  for (const livro of paraRevisar) {
    for (const motivo of livro.revisar!) porMotivo.set(motivo, [...(porMotivo.get(motivo) ?? []), livro])
  }
  const motivos = [...porMotivo].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  const listaTrocas = [...trocas].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))

  return [
    '# Relatório da importação',
    '',
    'Gerado por `scripts/importar.ts`. Não edite à mão.',
    '',
    '## Totais',
    '',
    '| Verificação | CSV | Base |',
    '|---|---:|---:|',
    ...totais(registros, livros).map(([nome, csv, base]) => `| ${nome} | ${csv} | ${base} |`),
    '',
    `## Para revisar (${paraRevisar.length} livros)`,
    '',
    ...motivos.flatMap(([motivo, itens]) => [
      `### ${motivo} (${itens.length})`,
      '',
      ...itens.map((l) => `- ${l.titulo} (id ${l.id}${l.isbn ? `, ISBN ${l.isbn}` : ''})`),
      '',
    ]),
    '## Valores normalizados',
    '',
    '| Troca | Livros |',
    '|---|---:|',
    ...listaTrocas.map(([troca, n]) => `| ${escapar(troca)} | ${n} |`),
    '',
  ].join('\n')
}
