import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { AppearanceProvider } from './AppearanceProvider.tsx'
import { AuthProvider } from './auth.tsx'
import './styles.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(
    <AppearanceProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </AppearanceProvider>,
  )
} else {
  console.error('Root element not found')
}
