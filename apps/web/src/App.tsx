import { useCallback, useEffect, useState } from 'react'
import { ENTRY_STATUSES, type Entry, type EntryStatus } from './contract'
import { useAuth } from './auth'
import { Search } from './Search.tsx'
import { SignIn } from './SignIn.tsx'
import { SourceBadge } from './SourceBadge.tsx'

const STATUS_LABELS: Record<EntryStatus, string> = {
  planned: 'Planned',
  watching: 'Watching',
  reading: 'Reading',
  completed: 'Completed',
  on_hold: 'On hold',
  dropped: 'Dropped',
}

export function App() {
  const { user, loading, logout } = useAuth()
  const [entries, setEntries] = useState<Entry[]>([])
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [entriesLoading, setEntriesLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [route, setRoute] = useState(() => window.location.hash || '#/')

  useEffect(() => {
    const onHashChange = () => setRoute(window.location.hash || '#/')
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const fetchEntries = useCallback(async () => {
    setEntriesLoading(true)
    try {
      const params = new URLSearchParams({ sort: 'updated_desc', limit: '20' })
      if (statusFilter) params.set('status', statusFilter)
      const res = await fetch(`/api/entries?${params.toString()}`, {
        credentials: 'include',
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string; message?: string } | null
        throw new Error(body?.detail ?? body?.message ?? `Failed to load entries (${res.status})`)
      }
      const data = (await res.json()) as { items?: Entry[] }
      setEntries(data.items ?? [])
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load entries')
      setEntries([])
    } finally {
      setEntriesLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    if (!user) return
    // Refetch when returning from Discover/Wrapped so newly added entries show up.
    if (route === '#/search' || route === '#/wrapped') return
    void fetchEntries()
  }, [user, route, fetchEntries])

  async function handleDelete(id: string) {
    if (!confirm('Delete this entry?')) return
    const res = await fetch(`/api/entries/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    })
    if (res.ok) void fetchEntries()
    else setError('Failed to delete entry')
  }

  async function handleStatusChange(id: string, status: EntryStatus) {
    const res = await fetch(`/api/entries/${id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (!res.ok) {
      setError('Failed to update status')
      return
    }
    const updated = (await res.json()) as Entry
    // Update in place instead of refetching: the list is sorted by updated_at,
    // so a refetch would move the row the user just edited to the top.
    setEntries((prev) => {
      const next = prev.map((entry) => (entry.id === id ? updated : entry))
      return statusFilter ? next.filter((entry) => entry.status === statusFilter) : next
    })
  }

  if (loading) {
    return (
      <main className="app">
        <p className="empty">Loading…</p>
      </main>
    )
  }

  return (
    <main className="app">
      <header>
        <h1>Omnibus</h1>
        {user && (
          <nav>
            <a href="#/" className={route !== '#/search' && route !== '#/wrapped' ? 'is-current' : ''}>My list</a>
            <a href="#/search" className={route === '#/search' ? 'is-current' : ''}>Discover</a>
            <a href="#/wrapped" className={route === '#/wrapped' ? 'is-current' : ''}>Wrapped</a>
            <span className="who">{user.email}</span>
            <button onClick={() => void logout()}>Sign out</button>
          </nav>
        )}
      </header>

      {!user ? (
        <SignIn />
      ) : route === '#/search' ? (
        <Search />
      ) : route === '#/wrapped' ? (
        <section>
          <h2>Wrapped</h2>
          <p className="empty">Yearly wrapped is not built yet (M7). Your list and search work now.</p>
        </section>
      ) : (
        <section className="entries">
          <div className="entries-head">
            <h2>My list</h2>
            <label className="filter">
              Status
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All</option>
                {ENTRY_STATUSES.map((status) => (
                  <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                ))}
              </select>
            </label>
          </div>

          {error && <p className="error">{error}</p>}
          {entriesLoading && <p className="empty">Loading entries…</p>}

          {!entriesLoading && entries.length === 0 && (
            <p className="empty">
              Nothing here yet. <a href="#/search">Search titles</a> and add something.
            </p>
          )}

          <ul className="entry-list">
            {entries.map((entry) => (
              <li key={entry.id} className="entry">
                <div className="poster">
                  {entry.work.posterUrl ? (
                    <img src={entry.work.posterUrl} alt="" />
                  ) : (
                    entry.work.title.slice(0, 3)
                  )}
                </div>
                <div className="info">
                  <h3>{entry.work.title}</h3>
                  <p>
                    {entry.work.year || '—'} · {entry.work.kind.charAt(0).toUpperCase() + entry.work.kind.slice(1)} ·{' '}
                    <SourceBadge source={entry.work.source} />
                  </p>
                  <div className="entry-actions">
                    <select
                      aria-label={`Status for ${entry.work.title}`}
                      value={entry.status}
                      onChange={(e) => void handleStatusChange(entry.id, e.target.value as EntryStatus)}
                    >
                      {ENTRY_STATUSES.map((status) => (
                        <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                      ))}
                    </select>
                    <span className="progress">progress {entry.progress}</span>
                    {entry.rating && <span className="rating">{entry.rating}/10</span>}
                  </div>
                </div>
                <button onClick={() => void handleDelete(entry.id)}>remove</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
