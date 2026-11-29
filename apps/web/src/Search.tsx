import { useState } from 'react'
import type { SearchResponse, WorkCandidate } from '@omnibus/shared'

export function Search() {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<WorkCandidate[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [meta, setMeta] = useState<SearchResponse | null>(null)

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
    } catch (e: any) {
      setError(e.message || 'Search failed')
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    void runSearch(q)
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
          {meta.sources.map((s) => `${s.id}: ${s.status}${s.error ? ` (${s.error})` : ''}`).join(' · ')}
        </p>
      )}

      <ul className="entry-list">
        {results.map((work, i) => (
          <li key={`${work.source}:${work.externalId}:${i}`} className="entry">
            <div className="poster" style={{ background: '#e4007f' }}>
              {work.posterUrl ? (
                <img src={work.posterUrl} alt="" />
              ) : (
                work.title.slice(0, 3)
              )}
            </div>
            <div className="info">
              <h3>{work.title}</h3>
              <p>
                {work.year || ''} · {work.kind.charAt(0).toUpperCase() + work.kind.slice(1)}
                {work.countries.length ? ` · ${work.countries.join(', ')}` : ''}
              </p>
              {work.overview && <p className="overview">{work.overview.slice(0, 200)}</p>}
            </div>
          </li>
        ))}
      </ul>

      {meta && results.length === 0 && !error && <p className="empty">No results found.</p>}
    </section>
  )
}
