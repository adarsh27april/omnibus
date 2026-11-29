import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { AuthProvider } from './auth.tsx'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(
    <AuthProvider>
      <App />
    </AuthProvider>
  )
} else {
  console.error('Root element not found')
}
