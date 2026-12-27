import { useEffect, useRef, useState } from 'react'
import { codigoDeLivro, lerImagem } from '../dominio/codigoDeBarras.ts'

/** Leitor do próprio navegador. O Chrome do Android tem; onde faltar, vale o do aplicativo. */
interface Detector {
  detect(fonte: HTMLVideoElement): Promise<{ rawValue: string }[]>
}
interface ClasseDoDetector {
  new (opcoes: { formats: string[] }): Detector
  getSupportedFormats(): Promise<string[]>
}

async function detectorDoNavegador(): Promise<Detector | undefined> {
  const { BarcodeDetector } = globalThis as { BarcodeDetector?: ClasseDoDetector }
  try {
    if (BarcodeDetector && (await BarcodeDetector.getSupportedFormats()).includes('ean_13'))
      return new BarcodeDetector({ formats: ['ean_13'] })
  } catch {
    // Anunciado, mas indisponível neste aparelho.
  }
  return undefined
}

const PAUSA = 120

function motivo(erro: unknown): string {
  const nome = erro instanceof DOMException ? erro.name : ''
  if (nome === 'NotAllowedError')
    return 'A câmera está bloqueada para este aplicativo. No Chrome, toque no ícone ao lado do endereço, em Permissões, e libere a câmera. No aplicativo instalado, toque e segure o ícone, abra as informações do app e libere em Permissões.'
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError') return 'Este aparelho não tem uma câmera disponível.'
  if (nome === 'NotReadableError') return 'A câmera está em uso por outro aplicativo. Feche-o e tente de novo.'
  return 'Não foi possível abrir a câmera.'
}

/** Janela com a câmera. Chama `aoLer` com o ISBN e se fecha sozinha. */
export function Leitor({ aoLer, aoFechar }: { aoLer: (isbn: string) => void; aoFechar: () => void }) {
  const janela = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const trilha = useRef<MediaStreamTrack>(undefined)
  const retorno = useRef(aoLer)
  const [falha, setFalha] = useState('')
  const [aviso, setAviso] = useState('')
  const [luz, setLuz] = useState<boolean>()
  useEffect(() => {
    retorno.current = aoLer
  })

  useEffect(() => {
    let ativo = true
    let fluxo: MediaStream | undefined
    janela.current?.showModal()

    async function ler() {
      if (!navigator.mediaDevices) throw new Error('sem câmera')
      fluxo = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      })
      const tela = video.current
      if (!ativo || !tela) return parar()
      const camera = fluxo.getVideoTracks()[0]!
      trilha.current = camera
      const recursos = (camera.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] }
      if (recursos.torch) setLuz(false)
      if (recursos.focusMode?.includes('continuous'))
        void camera.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => undefined)
      camera.addEventListener('ended', () => ativo && setFalha('A câmera foi interrompida. Feche e tente de novo.'))
      tela.srcObject = fluxo
      await tela.play()

      const detector = await detectorDoNavegador()
      const quadro = document.createElement('canvas')
      const pincel = quadro.getContext('2d', { willReadFrequently: true })!
      while (ativo) {
        const codigo = tela.readyState >= 2 ? await lerQuadro(tela, detector, quadro, pincel) : undefined
        if (!ativo) return
        if (codigo && codigoDeLivro(codigo)) {
          navigator.vibrate?.(60)
          return retorno.current(codigo)
        }
        if (codigo) setAviso('Este não é o código do livro. O certo começa com 978 ou 979.')
        await new Promise((seguir) => setTimeout(seguir, PAUSA))
      }
    }
    function parar() {
      for (const t of fluxo?.getTracks() ?? []) t.stop()
    }

    ler().catch((erro: unknown) => {
      parar()
      if (ativo) setFalha(motivo(erro))
    })
    return () => {
      ativo = false
      parar()
    }
  }, [])

  async function alternarLuz() {
    try {
      await trilha.current?.applyConstraints({ advanced: [{ torch: !luz } as MediaTrackConstraintSet] })
      setLuz(!luz)
    } catch {
      setLuz(undefined)
    }
  }

  return (
    <dialog ref={janela} className="leitor" aria-labelledby="titulo-leitor" onClose={aoFechar}>
      <h2 id="titulo-leitor">Código de barras</h2>
      {falha ? (
        <p role="alert">{falha}</p>
      ) : (
        <>
          <div className="leitor-visor">
            <video ref={video} playsInline muted />
          </div>
          <p role="status">{aviso || 'Aponte para o código de barras no verso do livro, a um palmo de distância.'}</p>
        </>
      )}
      <div className="dialogo-botoes">
        {luz !== undefined && !falha && (
          <button type="button" className="botao" aria-pressed={luz} onClick={() => void alternarLuz()}>
            {luz ? 'Apagar a luz' : 'Acender a luz'}
          </button>
        )}
        <button type="button" className="botao" onClick={() => janela.current?.close()}>
          {falha ? 'Digitar o ISBN' : 'Cancelar'}
        </button>
      </div>
    </dialog>
  )
}

async function lerQuadro(
  video: HTMLVideoElement,
  detector: Detector | undefined,
  quadro: HTMLCanvasElement,
  pincel: CanvasRenderingContext2D,
): Promise<string | undefined> {
  const codigos = await detector?.detect(video).catch(() => [])
  const doNavegador = codigos?.map((c) => c.rawValue)
  if (doNavegador?.length) return doNavegador.find(codigoDeLivro) ?? doNavegador[0]
  const escala = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight))
  quadro.width = Math.round(video.videoWidth * escala)
  quadro.height = Math.round(video.videoHeight * escala)
  if (!quadro.width || !quadro.height) return undefined
  pincel.drawImage(video, 0, 0, quadro.width, quadro.height)
  return lerImagem(pincel.getImageData(0, 0, quadro.width, quadro.height).data, quadro.width, quadro.height) ?? undefined
}
