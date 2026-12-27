import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' blob:",
  // Os dois últimos são os catálogos de `src/dados/catalogos.ts`, liberados só no caminho usado.
  'connect-src https://api.github.com https://brasilapi.com.br/api/isbn/ https://openlibrary.org/api/books',
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Só no build: o servidor de desenvolvimento precisa de scripts embutidos e WebSocket. */
const politicaDeSeguranca = (): Plugin => ({
  name: 'politica-de-seguranca',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
})

export default defineConfig({
  base: '/biblioteca-app/',
  // Fontes embutidas em data: seriam barradas pela política de segurança.
  build: { assetsInlineLimit: 0 },
  plugins: [
    react(),
    politicaDeSeguranca(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        id: '/biblioteca-app/',
        name: 'Biblioteca Pessoal',
        short_name: 'Biblioteca Pessoal',
        description: 'Consulta aos livros de uma biblioteca pessoal.',
        lang: 'pt-BR',
        display: 'standalone',
        start_url: './',
        scope: './',
        theme_color: '#0b1026',
        background_color: '#0b1026',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{html,js,css,woff2,png,svg}'], cleanupOutdatedCaches: true },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
})
