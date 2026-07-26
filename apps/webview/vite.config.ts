import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    cors: {
      origin: '*', // Allow the VS Code webview to load resources
    },
    hmr: {
      protocol: 'ws',
      host: 'localhost',
    }
  }
})
