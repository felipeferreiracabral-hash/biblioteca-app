import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { acompanharAparelho, iniciar } from './dados/acervo.ts'
import './estilos.css'
import { ouvirNavegador } from './rota.ts'
import { acompanharVersao } from './versao.ts'

ouvirNavegador()
acompanharAparelho()
void iniciar()

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) void acompanharVersao()
