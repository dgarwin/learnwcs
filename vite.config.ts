import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// The source page is app.html. The build inlines everything into one HTML
// file, and scripts/publish.mjs copies it to ./index.html, which is committed
// so GitHub Pages can serve the repository root as it is.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  server: { open: '/app.html' },
  build: { rollupOptions: { input: 'app.html' } },
})
