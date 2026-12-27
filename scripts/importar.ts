import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { serializarBase, somenteNovos, type Base } from '../src/dominio/livro.ts'
import { converter, type Equivalencias } from './converter.ts'
import { lerCsv } from './csv.ts'
import { gerarRelatorio, totais } from './relatorio.ts'

const [entrada, pastaDados] = process.argv.slice(2)
if (!entrada || !pastaDados) {
  console.error('Uso: npm run importar -- <arquivo.csv> <pasta de biblioteca-dados>')
  process.exit(1)
}

const saida = join(pastaDados, 'livros.json')
const registros = lerCsv(readFileSync(entrada, 'utf8'))
const equivalencias = JSON.parse(readFileSync(join(pastaDados, 'equivalencias.json'), 'utf8')) as Equivalencias
const resultado = converter(registros, equivalencias)

const existentes = existsSync(saida) ? (JSON.parse(readFileSync(saida, 'utf8')) as Base).livros : []
const novos = somenteNovos(existentes, resultado.livros)

writeFileSync(saida, serializarBase({ versao: 1, livros: [...existentes, ...novos] }))
writeFileSync(join(pastaDados, 'relatorio-importacao.md'), gerarRelatorio(registros, resultado))

console.table(totais(registros, resultado.livros).map(([verificacao, csv, base]) => ({ verificacao, csv, base })))
console.log(`${resultado.livros.filter((l) => l.revisar).length} livros da planilha marcados para revisão.`)
console.log(`${existentes.length} livros já estavam na base e não foram alterados. ${novos.length} foram adicionados.`)
