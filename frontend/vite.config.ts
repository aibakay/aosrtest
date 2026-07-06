import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': 'http://localhost:3001',
    },
    // Allow serving the compiled shared/ types package, which lives outside
    // this project's root (repo_root/shared, not frontend/shared).
    fs: {
      allow: ['..'],
    },
  },
})
