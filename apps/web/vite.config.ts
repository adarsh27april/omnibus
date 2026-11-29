import { defineConfig } from 'vite'
import path from 'path'
import reactRefresh from '@vitejs/plugin-react-refresh'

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
      '@omnibus/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@omnibus/api': path.resolve(__dirname, '../../apps/api'),
    },
  },
})