import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The glass site is published under the project pages' sub-path; `LG_BASE`
// overrides it for a local build served from the root.
const PROD_BASE = process.env.LG_BASE ?? '/antigravity-sidebench/liquid-glass/'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? PROD_BASE : '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Built straight into the folder GitHub Pages uploads, beside the classic site.
    outDir: '../site/liquid-glass',
    emptyOutDir: true,
  },
}))
