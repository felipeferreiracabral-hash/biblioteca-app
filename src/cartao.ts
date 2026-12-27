import { faixaPara } from './dominio/marcador.ts'

export interface DadosDoCartao {
  texto: string
  titulo: string
  autores: string
  /** Cor da capa, que decide o fundo. */
  cor: string
  /** Endereço local da foto da capa. */
  capa?: string | undefined
}

const LARGURA = 1080
const ALTURA = 1350
const MARGEM = 96
const TITULOS = '"Bodoni Moda"'
const TEXTOS = '"Instrument Sans"'

/** Quebra o texto em linhas que cabem na largura. Palavra maior que a linha é cortada. */
export function quebrar(texto: string, largura: number, medir: (t: string) => number): string[] {
  return texto.split('\n').flatMap((paragrafo) => {
    const linhas: string[] = []
    let linha = ''
    for (let palavra of paragrafo.split(/\s+/).filter(Boolean)) {
      if (linha && medir(`${linha} ${palavra}`) <= largura) {
        linha += ` ${palavra}`
        continue
      }
      if (linha) linhas.push(linha)
      while (palavra.length > 1 && medir(palavra) > largura) {
        let n = palavra.length - 1
        while (n > 1 && medir(palavra.slice(0, n)) > largura) n--
        linhas.push(palavra.slice(0, n))
        palavra = palavra.slice(n)
      }
      linha = palavra
    }
    return linha ? [...linhas, linha] : linhas
  })
}

export const entreAspas = (texto: string) => (/^[“"«]/.test(texto) ? texto : `“${texto}”`)

/** Desenha a citação em uma imagem, no próprio aparelho. Um trecho longo aumenta a altura, e nunca é cortado. */
export async function desenharCartao({ texto, titulo, autores, cor, capa }: DadosDoCartao): Promise<Blob> {
  const tela = document.createElement('canvas')
  const p = tela.getContext('2d')!
  const tudo = `“”${texto}${titulo}${autores}`
  await Promise.all([document.fonts.load(`500 40px ${TITULOS}`, tudo), document.fonts.load(`400 40px ${TEXTOS}`, tudo)])
  let imagem: HTMLImageElement | undefined
  if (capa) {
    const nova = new Image()
    nova.src = capa
    imagem = await nova.decode().then(() => nova, () => undefined)
  }
  const fundo = faixaPara(cor)
  const claro = fundo === '#e6d6ba'
  const util = LARGURA - 2 * MARGEM

  // Rodapé: capa e, ao lado, título e autor.
  const larguraDaCapa = imagem ? 210 : 0
  const alturaDaCapa = imagem ? Math.min(340, (larguraDaCapa * imagem.naturalHeight) / imagem.naturalWidth) : 0
  const larguraDoNome = util - (imagem ? larguraDaCapa + 48 : 0)
  p.font = `500 46px ${TITULOS}`
  const linhasDoTitulo = quebrar(titulo, larguraDoNome, (t) => p.measureText(t).width)
  p.font = `400 34px ${TEXTOS}`
  const linhasDoAutor = quebrar(autores, larguraDoNome, (t) => p.measureText(t).width)
  const alturaDoNome = linhasDoTitulo.length * 56 + (linhasDoAutor.length ? 12 + linhasDoAutor.length * 44 : 0)
  const rodape = Math.max(alturaDaCapa, alturaDoNome)

  // O maior corpo de letra que couber no espaço restante.
  const espaco = ALTURA - 2 * MARGEM - rodape - 72
  let corpo = 88
  let linhas: string[] = []
  for (; ; corpo -= 4) {
    p.font = `500 ${corpo}px ${TITULOS}`
    linhas = quebrar(entreAspas(texto), util, (t) => p.measureText(t).width)
    if (linhas.length * corpo * 1.34 <= espaco || corpo <= 40) break
  }
  const alturaDoTexto = linhas.length * corpo * 1.34
  tela.width = LARGURA
  tela.height = Math.ceil(Math.max(ALTURA, alturaDoTexto + rodape + 72 + 2 * MARGEM))

  // Mudar o tamanho da tela apaga as definições anteriores.
  p.fillStyle = fundo
  p.fillRect(0, 0, tela.width, tela.height)
  p.fillStyle = claro ? '#0b1026' : '#f3f1ec'
  p.textBaseline = 'top'
  p.font = `500 ${corpo}px ${TITULOS}`
  const topo = MARGEM + Math.max(0, (tela.height - 2 * MARGEM - rodape - 72 - alturaDoTexto) / 2)
  linhas.forEach((l, i) => p.fillText(l, MARGEM, topo + i * corpo * 1.34))

  const pe = tela.height - MARGEM - rodape
  if (imagem) {
    p.save()
    p.shadowColor = 'rgb(2 4 16 / 0.4)'
    p.shadowBlur = 36
    p.shadowOffsetY = 14
    p.drawImage(imagem, MARGEM, pe + rodape - alturaDaCapa, larguraDaCapa, alturaDaCapa)
    p.restore()
  }
  const lado = MARGEM + (imagem ? larguraDaCapa + 48 : 0)
  let y = pe + rodape - alturaDoNome
  p.font = `500 46px ${TITULOS}`
  for (const l of linhasDoTitulo) {
    p.fillText(l, lado, y)
    y += 56
  }
  y += 12
  p.font = `400 34px ${TEXTOS}`
  for (const l of linhasDoAutor) {
    p.fillText(l, lado, y)
    y += 44
  }
  return new Promise((resolver, recusar) => tela.toBlob((b) => (b ? resolver(b) : recusar(new Error('sem imagem'))), 'image/png'))
}
