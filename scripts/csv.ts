/** O Excel em português salva CSV com ponto e vírgula. Decide pelo cabeçalho. */
function detectarSeparador(conteudo: string): string {
  const cabecalho = conteudo.slice(0, conteudo.indexOf('\n') + 1 || undefined).replace(/"[^"]*"/g, '')
  return cabecalho.split(';').length > cabecalho.split(',').length ? ';' : ','
}

/** Lê CSV com aspas, aspas duplicadas e quebras de linha dentro dos campos (RFC 4180). */
export function lerCsv(texto: string): Record<string, string>[] {
  const linhas: string[][] = []
  let linha: string[] = []
  let campo = ''
  let entreAspas = false
  const conteudo = texto.replace(/^\uFEFF/, '')
  const separador = detectarSeparador(conteudo)

  const fecharLinha = () => {
    linha.push(campo)
    campo = ''
    if (linha.length > 1 || linha[0] !== '') linhas.push(linha)
    linha = []
  }

  for (let i = 0; i < conteudo.length; i++) {
    const c = conteudo[i]
    if (entreAspas) {
      if (c !== '"') campo += c
      else if (conteudo[i + 1] === '"') {
        campo += '"'
        i++
      } else entreAspas = false
    } else if (c === '"') entreAspas = true
    else if (c === separador) {
      linha.push(campo)
      campo = ''
    } else if (c === '\n') fecharLinha()
    else if (c !== '\r') campo += c
  }
  if (entreAspas) throw new Error('CSV inválido: aspas abertas no fim do arquivo.')
  if (campo !== '' || linha.length > 0) fecharLinha()

  const [cabecalho, ...dados] = linhas
  if (!cabecalho) throw new Error('CSV vazio.')
  return dados.map((valores, i) => {
    if (valores.length !== cabecalho.length) {
      throw new Error(`CSV inválido: registro ${i + 1} tem ${valores.length} campos, esperado ${cabecalho.length}.`)
    }
    return Object.fromEntries(cabecalho.map((nome, j) => [nome, valores[j] ?? '']))
  })
}
