import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { localPractice } from './server/local-practice.mjs'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), localPractice()],
  ...(mode === 'launcher' && {
    build: { outDir: 'dist-local', rollupOptions: { input: 'local-practice.html' } },
  }),
}))
