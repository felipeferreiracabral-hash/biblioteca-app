import type { Achado } from './dados/catalogos.ts'
import type { Formulario } from './dominio/formulario.ts'

/**
 * O celular pode fechar o aplicativo enquanto a câmera está aberta. O texto digitado
 * fica na aba até ser salvo, e some junto com ela.
 */
export type Rascunho = Partial<Formulario> & { foto?: true; achado?: Achado }

const PREFIXO = 'biblioteca-pessoal:rascunho:'

export function lerRascunho(chave: string): Rascunho | undefined {
  try {
    const guardado = sessionStorage.getItem(PREFIXO + chave)
    return guardado ? (JSON.parse(guardado) as Rascunho) : undefined
  } catch {
    return undefined
  }
}

export function guardarRascunho(chave: string, campos: Rascunho): void {
  try {
    if (Object.keys(campos).length) sessionStorage.setItem(PREFIXO + chave, JSON.stringify(campos))
    else sessionStorage.removeItem(PREFIXO + chave)
  } catch {
    // Armazenamento bloqueado: o formulário funciona, só não sobrevive ao fechamento.
  }
}

export function esquecerRascunhos(): void {
  try {
    for (const chave of Object.keys(sessionStorage)) if (chave.startsWith(PREFIXO)) sessionStorage.removeItem(chave)
  } catch {
    // Sem armazenamento, não há o que apagar.
  }
}
