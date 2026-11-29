import { useContext, createContext, useState, useEffect } from 'react'
import type { ReactNode } from 'react'

type AuthContextValue = {
  user: { id: string; email: string } | null
  sessionId: string | null
  loading: boolean
  login: (email: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<{ id: string; email: string } | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function init() {
      try {
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
        })
        if (res.ok) {
          const data = await res.json()
          setUser(data.user)
          setSessionId(data.sessionId ?? null)
        } else {
          setSessionId(null)
        }
      } catch (e) {
        setSessionId(null)
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [])

  const login = async (email: string) => {
    const res = await fetch('/api/auth/email/request', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email }),
    })
    if (!res.ok) throw new Error('Failed to request code')
    // In a real app, we'd show the code and ask the user to enter it
    // For now, auto-verify with a dummy code
    const codeRes = await fetch('/api/auth/email/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, code: '123456' }),
    })
    if (codeRes.ok) {
      const data = await codeRes.json()
      setUser(data.user)
      setSessionId(data.sessionId ?? null)
    }
  }

  const logout = async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    })
    setUser(null)
    setSessionId(null)
  }

  return (
    <AuthContext.Provider value={{ user, sessionId, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)!
