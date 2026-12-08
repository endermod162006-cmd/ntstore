import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // Keep local development reachable through the IPv4 loopback URL too.
    host: '127.0.0.1',
  },
})
