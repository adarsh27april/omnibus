import { useMemo, useState } from 'react'
import type { EntryStatus, SearchResponse, WorkCandidate, WorkKind } from './contract'
import { Cover } from './Cover'
import { SourceBadge, sourceLabel } from './SourceBadge'
import { KIND_LABELS, KIND_OPTIONS, countryLabel, formatScore, workLength } from './format'

type AddState = 'adding' | 'added' | string

const keyOf = (work: WorkCandidate) => `${work.source}:${work.externalId}`

export function Search() {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<WorkCandidate[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [meta, setMeta] = useState<SearchResponse | null>(null)
  const [addState, setAddState] = useState<Record<string, AddState>>({})
  const [kindFilter, setKindFilter] = useState<WorkKind | ''>('')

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
      const data = (await res.json()) as SearchResponse
      setResults(data.results ?? [])
      setMeta(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed')
      setResults([])
      setMeta(null)
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault()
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

  const kindCounts = useMemo(() => {
    const counts: Partial<Record<WorkKind, number>> = {}
    for (const result of results) {
      counts[result.kind] = (counts[result.kind] ?? 0) + 1
    }
    return counts
  }, [results])

  const visibleResults = useMemo(
    () => (kindFilter ? results.filter((result) => result.kind === kindFilter) : results),
    [results, kindFilter],
  )

  const failedSources = meta ? meta.sources.filter((source) => source.status !== 'ok') : []

  return (
    <section className="search">
      <div className="discover-hero">
        <p className="eyebrow">Discover</p>
        <h1>What&apos;s next?</h1>
        <p className="sub">
          Search every medium at once. Keep the source visible, add in one tap, decide later.
        </p>
        <form onSubmit={onSubmit} className="searchbar">
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search movies, anime, books…"
            aria-label="Search titles"
          />
          <button type="submit" disabled={loading || !q.trim()}>
            {loading ? 'Searching…' : 'Search'}
          </button>
        </form>

        {meta && (
          <div className="chips" aria-label="Filter results by medium">
            <button
              type="button"
              className="chip"
              aria-pressed={kindFilter === ''}
              onClick={() => setKindFilter('')}
            >
              All <span className="n">{results.length}</span>
            </button>
            {KIND_OPTIONS.map((kind) => (
              <button
                key={kind}
                type="button"
                className="chip"
                aria-pressed={kindFilter === kind}
                onClick={() => setKindFilter(kind)}
              >
                {KIND_LABELS[kind]} <span className="n">{kindCounts[kind] ?? 0}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      )}

      {meta && (
        <div className="meta-row">
          <p>
            <strong>{visibleResults.length}</strong> {visibleResults.length === 1 ? 'result' : 'results'} in{' '}
            {meta.tookMs} ms{meta.partial ? ' · partial results' : ''}
            {kindFilter ? ` · ${KIND_LABELS[kindFilter]} only` : ''}
          </p>
          <div className="source-status">
            {meta.sources.map((source) => (
              <span key={source.id}>
                <span className={`pip${source.status === 'ok' ? '' : ' warn'}`} aria-hidden="true" />
                {sourceLabel(source.id)}{' '}
                {source.status === 'ok' ? 'ok' : source.status.replace(/_/g, ' ')}
              </span>
            ))}
          </div>
        </div>
      )}

      {failedSources.length > 0 && (
        <div className="notice">
          <span>
            {failedSources.map((source) => sourceLabel(source.id)).join(', ')} did not respond in time. Results
            may be incomplete.
          </span>
          <button type="button" onClick={() => void runSearch(q)}>
            Retry search
          </button>
        </div>
      )}

      {loading && (
        <>
          <div className="result-grid" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <div className="res skeleton-res" key={index}>
                <div className="sk skeleton-res-cover" />
                <div className="skeleton-res-lines">
                  <div className="sk skeleton-line" />
                  <div className="sk skeleton-line short" />
                  <div className="sk skeleton-line" />
                </div>
              </div>
            ))}
          </div>
          <p className="sr-only" role="status">
            Searching…
          </p>
        </>
      )}

      {!meta && !loading && !error && (
        <p className="search-hint">
          Try “demon slayer”, “dune”, or “ursula k. le guin”. Results carry a TMDB, AniList or Open Library
          badge.
        </p>
      )}

      {meta && !loading && visibleResults.length > 0 && (
        <ul className="result-grid">
          {visibleResults.map((work) => {
            const key = keyOf(work)
            const state = addState[key]
            const country = countryLabel(work.countries[0])
            const length = workLength(work)
            const score = formatScore(work.externalRating)
            return (
              <li key={key} className="res">
                <Cover work={work} size="result" />
                <div className="res-body">
                  <h3>{work.title}</h3>
                  <p className="r-meta">
                    <span>{work.year ?? '—'}</span>
                    {country && (
                      <>
                        <span className="sep" />
                        <span>{country}</span>
                      </>
                    )}
                    {length && (
                      <>
                        <span className="sep" />
                        <span>{length}</span>
                      </>
                    )}
                    <span className="sep" />
                    <SourceBadge source={work.source} />
                  </p>
                  {work.overview && <p className="overview">{work.overview}</p>}
                  <div className="res-foot">
                    {score ? (
                      <span className="score">
                        {score}
                        <small>{sourceLabel(work.source)} score</small>
                      </span>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      className="add"
                      data-state={state === 'adding' ? 'adding' : state === 'added' ? 'added' : undefined}
                      disabled={state === 'adding' || state === 'added'}
                      onClick={() => void addToList(work)}
                    >
                      {state === 'adding' ? 'Adding…' : state === 'added' ? '✓ Added' : '+ Add'}
                    </button>
                  </div>
                  {state && state !== 'adding' && state !== 'added' && (
                    <p className="error" role="alert">
                      {state}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {meta && !loading && visibleResults.length === 0 && !error && (
        <div className="filter-empty">
          <h3>{results.length === 0 ? 'No results found' : 'Nothing in this medium'}</h3>
          <p>
            {results.length === 0
              ? 'Try a different spelling, or search the original title.'
              : 'Show every medium, or search for something else.'}
          </p>
          {results.length > 0 && kindFilter ? (
            <button type="button" className="btn" onClick={() => setKindFilter('')}>
              Show all kinds
            </button>
          ) : null}
        </div>
      )}

      <p className="search-foot">
        Added something by mistake? <a href="#/">Open my list</a> to change or remove it.
      </p>
    </section>
  )
}
