import { useEffect, useState } from 'react'
import type { EntryListQuery, Entry } from '@omnibus/shared'
import { useAuth } from './auth'
import { Search } from './Search.tsx'

export function App() {
  const { sessionId, loading, logout } = useAuth()
  const [entries, setEntries] = useState<Entry[]>([])
  const [query] = useState<EntryListQuery>({ sort: 'updated_desc', limit: 20 })
  const [error, setError] = useState<string | null>(null)
  const [route, setRoute] = useState(() => window.location.hash)

  useEffect(() => {
    const onHashChange = () => setRoute(window.location.hash)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    if (loading || !sessionId) return
    fetchEntries()
  }, [loading, sessionId])

  async function fetchEntries() {
    try {
      const res = await fetch(`/api/entries?${new URLSearchParams({
        status: query.status ?? '',
        kind: query.kind ?? '',
        country: query.country ?? '',
        genre: query.genre ?? '',
        sort: query.sort ?? 'updated_desc',
        cursor: query.cursor ?? '',
        limit: String(query.limit ?? 20),
      })}`, {
        credentials: 'include',
      })
      if (!res.ok) throw new Error('Failed to load entries')
      const data = await res.json()
      setEntries(data.items ?? [])
      setError(null)
    } catch (e: any) {
      setError(e.message || 'Unknown error')
      setEntries([])
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this entry?')) return
    const res = await fetch(`/api/entries/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    })
    if (res.ok) fetchEntries()
    else setError('Failed to delete entry')
  }

  return (
    <main className="app">
      <header>
        <h1>Omnibus</h1>
        <nav>
          <a href="#/" className={route !== '#/search' ? 'is-current' : ''}>My list</a>
          <a href="#/search" className={route === '#/search' ? 'is-current' : ''}>Discover</a>
          <a href="#/wrapped">Wrapped</a>
          <button onClick={logout}>Sign out</button>
        </nav>
      </header>

      {route === '#/search' ? <Search /> : (
        <>
      {error && <p className="error">{error}</p>}

      <section className="entries">
        <h2>My list</h2>
        <p className="empty">
          {entries.length === 0 && (
            <>
              Nothing here yet. <a href="#/search">Search titles</a>
            </>
          )}
        </p>
        <ul>
          {entries.map((entry) => (
            <li key={entry.id} className="entry">
              <div className="poster" style={{background: '#e4007f'}}>
                {entry.work.title.slice(0, 3)}
              </div>
              <div className="info">
                <h3>{entry.work.title}</h3>
                <p>{entry.work.year || ''} · {entry.work.kind.charAt(0).toUpperCase() + entry.work.kind.slice(1)}</p>
                <p>{entry.status} — progress: {entry.progress}</p>
                {entry.rating && <p>rating: {entry.rating}/10</p>}
              </div>
              <button onClick={() => handleDelete(entry.id)}>remove</button>
            </li>
          ))}
        </ul>
      </section>
        </>
      )}
    </main>
  )
}
