import { defineConfig } from 'vite'

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  server: { port: 5173, strictPort: true, proxy: {
    '/demo-api': { target: 'http://127.0.0.1:8787', rewrite: (path: string) => path.replace(/^\/demo-api/, '') },
  } },
})
