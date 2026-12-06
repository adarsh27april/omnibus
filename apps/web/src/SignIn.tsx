import { useState } from 'react'
import { useAuth } from './auth'

export function SignIn() {
  const { requestCode, verifyCode } = useAuth()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function sendCode(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await requestCode(email.trim())
      setStage('code')
      setNotice(
        `Code sent to ${email.trim()}. With the console email transport it is printed in the API log.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the code')
    } finally {
      setBusy(false)
    }
  }

  async function submitCode(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await verifyCode(email.trim(), code.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify the code')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="signin-page">
      <section className="signin-card">
        <a className="brand signin-brand" href="#/">
          <span className="logo" aria-hidden="true">
            O
          </span>
          <span className="name">Omnibus</span>
        </a>

        <h1>Sign in</h1>
        <p className="sub">Passwordless: we email you a six-digit code.</p>

        {stage === 'email' ? (
          <form onSubmit={sendCode} className="signin-form">
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
              {busy ? 'Sending…' : 'Send code'}
            </button>
          </form>
        ) : (
          <form onSubmit={submitCode} className="signin-form">
            <label>
              Six-digit code
              <input
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                autoComplete="one-time-code"
                required
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy || code.length !== 6}>
              {busy ? 'Verifying…' : 'Sign in'}
            </button>
            <button
              type="button"
              className="linkish"
              onClick={() => {
                setStage('email')
                setCode('')
                setNotice(null)
                setError(null)
              }}
            >
              Use a different email
            </button>
          </form>
        )}

        {notice && <p className="notice">{notice}</p>}
        {error && (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  )
}
