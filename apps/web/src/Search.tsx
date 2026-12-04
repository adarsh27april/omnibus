import { useState } from 'react'
import type { EntryStatus, SearchResponse, WorkCandidate } from './contract'
import { SourceBadge, sourceLabel } from './SourceBadge'

type AddState = 'adding' | 'added' | string

const keyOf = (work: WorkCandidate) => `${work.source}:${work.externalId}`

export function Search() {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<WorkCandidate[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [meta, setMeta] = useState<SearchResponse | null>(null)
  const [addState, setAddState] = useState<Record<string, AddState>>({})

  async function runSearch(query: string) {
    if (!query.trim()) {
      setResults([])
      setMeta(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}&limit=20`, {
        credentials: 'include',
      })
      if (!res.ok) throw new Error(`Search failed (${res.status})`)
      const data: SearchResponse = await res.json()
      setResults(data.results ?? [])
      setMeta(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed')
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    void runSearch(q)
  }

  async function addToList(work: WorkCandidate) {
    const key = keyOf(work)
    setAddState((prev) => ({ ...prev, [key]: 'adding' }))
    const status: EntryStatus = 'planned'
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ work, status }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as
          | { detail?: string; message?: string; title?: string }
          | null
        throw new Error(body?.detail ?? body?.message ?? body?.title ?? `Could not add (${res.status})`)
      }
      setAddState((prev) => ({ ...prev, [key]: 'added' }))
    } catch (err) {
      setAddState((prev) => ({
        ...prev,
        [key]: err instanceof Error ? err.message : 'Could not add',
      }))
    }
  }

  return (
    <section className="search">
      <h2>Discover</h2>
      <form onSubmit={onSubmit} className="search-form">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search movies, anime, books…"
          aria-label="Search titles"
        />
        <button type="submit" disabled={loading || !q.trim()}>
          {loading ? 'Searching…' : 'Search'}
        </button>
      </form>

      {error && <p className="error">{error}</p>}

      {meta && (
        <p className="search-meta">
          {meta.total ?? '?'} results · {meta.tookMs}ms
          {meta.partial && ' · partial results'}
        </p>
      )}

      {meta && meta.sources.some((s) => s.status !== 'ok') && (
        <p className="search-sources">
          {meta.sources.map((s) => `${sourceLabel(s.id)}: ${s.status}${s.error ? ` (${s.error})` : ''}`).join(' · ')}
        </p>
      )}

      <ul className="entry-list">
        {results.map((work) => {
          const key = keyOf(work)
          const state = addState[key]
          return (
            <li key={key} className="entry">
              <div className="poster">
                {work.posterUrl ? (
                  <img src={work.posterUrl} alt="" />
                ) : (
                  work.title.slice(0, 3)
                )}
              </div>
              <div className="info">
                <h3>{work.title}</h3>
                <p>
                  {work.year || '—'} · {work.kind.charAt(0).toUpperCase() + work.kind.slice(1)}
                  {work.countries.length ? ` · ${work.countries.join(', ')}` : ''} ·{' '}
                  <SourceBadge source={work.source} />
                </p>
                {work.overview && <p className="overview">{work.overview.slice(0, 200)}</p>}
                {state && state !== 'adding' && state !== 'added' && (
                  <p className="error">{state}</p>
                )}
              </div>
              <button
                type="button"
                disabled={state === 'adding' || state === 'added'}
                onClick={() => void addToList(work)}
              >
                {state === 'adding' ? 'Adding…' : state === 'added' ? 'Added' : 'Add'}
              </button>
            </li>
          )
        })}
      </ul>

      {meta && results.length === 0 && !error && <p className="empty">No results found.</p>}
      <p className="empty">
        Added something by mistake? <a href="#/">Open my list</a> to change or remove it.
      </p>
    </section>
  )
}
