import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// মিহা খেলা — a static site for khela.meeha.news (any static host works: files in dist/).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: 'dist', assetsDir: 'assets', sourcemap: false },
})
