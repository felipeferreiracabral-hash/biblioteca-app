import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { acompanharAparelho, iniciar } from './dados/acervo.ts'
import './estilos.css'
import { ouvirNavegador } from './rota.ts'

ouvirNavegador()
acompanharAparelho()
void iniciar()

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// A versão nova é baixada em segundo plano e vale na próxima abertura, sem recarregar no meio do uso.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined)
