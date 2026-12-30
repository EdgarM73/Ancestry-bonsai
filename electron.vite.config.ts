import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { nodeShims, refuseNode } from './vite.mobile.mts'

const contentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ')

/** Nur im Build: Der Entwicklungsserver benötigt eingebettete Skripte. */
const contentSecurityPolicyPlugin = {
  name: 'content-security-policy',
  apply: 'build' as const,
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy },
    injectTo: 'head-prepend' as const
  }]
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: { alias: nodeShims },
    worker: { format: 'es', plugins: () => [refuseNode] },
    // Vorab gebündelt fände SQLite seine WebAssembly-Datei nicht.
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
    plugins: [
      react(),
      contentSecurityPolicyPlugin,
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [],
        manifest: {
          name: 'Ancestry Bonsai',
          short_name: 'Stammbaum',
          description: 'Lokaler Familien- und Stammbaum',
          theme_color: '#176b4b',
          background_color: '#f7f5ef',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,wasm}']
        },
        devOptions: {
          enabled: true
        }
      })
    ]
  }
})
