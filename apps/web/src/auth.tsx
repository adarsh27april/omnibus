import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '@omnibus/shared'

type AuthContextValue = {
  user: User | null
  loading: boolean
  requestCode: (email: string) => Promise<void>
  verifyCode: (email: string, code: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

async function problemMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: string; message?: string; title?: string }
    return body.detail ?? body.message ?? body.title ?? `Request failed (${res.status})`
  } catch {
    return `Request failed (${res.status})`
  }
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' })
      // GET /auth/me returns a bare User, not { user }.
      setUser(res.ok ? ((await res.json()) as User) : null)
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const requestCode = async (email: string) => {
    const res = await fetch('/api/auth/email/request', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email }),
    })
    if (!res.ok) throw new Error(await problemMessage(res))
  }

  const verifyCode = async (email: string, code: string) => {
    const res = await fetch('/api/auth/email/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, code }),
    })
    if (!res.ok) throw new Error(await problemMessage(res))
    // Verify returns { user, isNewUser }; the session itself is the HttpOnly cookie.
    const data = (await res.json()) as { user: User }
    setUser(data.user)
  }

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, requestCode, verifyCode, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
