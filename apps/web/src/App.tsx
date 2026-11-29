import { useEffect, useState } from 'react'
import { EntryList, EntryListQuery, Entry } from '@omnibus/shared'
import { EntriesService } from '@omnibus/api/src/modules/entries/entries.service'
import { useAuth } from './auth'

export function App() {
  const { user, sessionId, loading, login, logout } = useAuth()
  const [entries, setEntries] = useState<Entry[]>([])
  const [query, setQuery] = useState<EntryListQuery>({})
  const [error, setError] = useState<string | null>(null)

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
    <main class="app">
      <header>
        <h1>Omnibus</h1>
        <nav>
          <a href="#">My list</a>
          <a href="#" className="is-current">Discover</a>
          <a href="#">Wrapped</a>
          <button onClick={logout}>Sign out</button>
        </nav>
      </header>

      {error && <p className="error">{error}</p>}

      <section class="entries">
        <h2>My list</h2>
        <p className="empty">{entries.length === 0 && 'Nothing here yet. <a href="/search">Search titles</a>'}</p>
        <ul>
          {entries.map((entry) => (
            <li key={entry.id} className="entry">
              <div className="poster" style={{background: '#e4007f'}}>
                {entry.work.title.slice(0, 3)}
              </div>
              <div className="info">
                <h3>{entry.work.title}</h3>
                <p>{entry.work.year || ''} · {entry.work.kinds?.map((k: string) => k[0].toUpperCase() + k.slice(1)).join(' + ') || ''}</p>
                <p>{entry.status} — progress: {entry.progress}</p>
                {entry.rating && <p>rating: {entry.rating}/10</p>}
              </div>
              <button onClick={() => handleDelete(entry.id)}>remove</button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
