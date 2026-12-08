import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const imageApiTarget = process.env.VITE_DEV_IMAGE_API_TARGET || 'http://127.0.0.1:8787'

export default defineConfig({
  plugins: [react()],
  server: {
    // Keep local development reachable through the IPv4 loopback URL too.
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: imageApiTarget,
        changeOrigin: true,
      },
    },
  },
})
