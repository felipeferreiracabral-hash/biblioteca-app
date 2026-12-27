const LADO = 900

/** Tamanho final, sem aumentar foto pequena nem mudar a proporção. */
export function medidasDaFoto(largura: number, altura: number, lado = LADO): [number, number] {
  const escala = Math.min(1, lado / Math.max(largura, altura))
  return [Math.max(1, Math.round(largura * escala)), Math.max(1, Math.round(altura * escala))]
}

/** Reduz a foto e a regrava em JPEG, o que também tira a localização e os outros dados da câmera. */
export async function prepararFoto(arquivo: Blob, lado = LADO): Promise<Blob> {
  const imagem = await abrirImagem(arquivo)
  const [largura, altura] = medidasDaFoto(imagem.width, imagem.height, lado)
  const tela = document.createElement('canvas')
  tela.width = largura
  tela.height = altura
  const pincel = tela.getContext('2d')!
  // Imagem com transparência ficaria com fundo preto no JPEG.
  pincel.fillStyle = '#fff'
  pincel.fillRect(0, 0, largura, altura)
  pincel.imageSmoothingQuality = 'high'
  pincel.drawImage(imagem, 0, 0, largura, altura)
  if ('close' in imagem) imagem.close()
  return new Promise((resolver, recusar) =>
    tela.toBlob((b) => (b ? resolver(b) : recusar(new Error('sem imagem'))), 'image/jpeg', 0.85),
  )
}

async function abrirImagem(arquivo: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  } catch {
    // Alguns navegadores só abrem certos formatos pelo elemento de imagem.
    const endereco = URL.createObjectURL(arquivo)
    try {
      const imagem = new Image()
      imagem.src = endereco
      await imagem.decode()
      return imagem
    } finally {
      URL.revokeObjectURL(endereco)
    }
  }
}
