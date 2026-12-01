import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import reactRefresh from '@vitejs/plugin-react-refresh'

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  plugins: [reactRefresh()],
  base: '/',
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  resolve: {
    alias: {
      '@omnibus/shared': resolve('../../packages/shared/src'),
      '@omnibus/api': resolve('../../apps/api'),
    },
  },
})
