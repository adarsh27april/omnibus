import { useMemo, useState } from 'react'
import type { EntryStatus, SearchResponse, TitleCandidate, TitleKind } from './contract'
import { Cover } from './Cover'
import { SourceBadge, sourceLabel } from './SourceBadge'
import { KIND_LABELS, KIND_OPTIONS, formatScore, titleLength } from './format'

type AddState = 'adding' | 'added' | string

const keyOf = (candidate: TitleCandidate) => `${candidate.source}:${candidate.externalId}`

async function problemMessage(res: Response): Promise<string> {
  if (res.status === 401) return 'Your session expired. Reload the page and sign in again.'
  if (res.status === 429) {
    const retry = res.headers.get('retry-after')
    return retry
      ? `Live search limit reached. Try again in ${retry} seconds.`
      : 'Live search limit reached. Try again later.'
  }
  try {
    const body = (await res.json()) as { detail?: string; message?: string; title?: string }
    return body.detail ?? body.message ?? body.title ?? `Search failed (${res.status})`
  } catch {
    return `Search failed (${res.status})`
  }
}

export function Search() {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<TitleCandidate[]>([])
  const [loading, setLoading] = useState(false)
  const [liveLoading, setLiveLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [meta, setMeta] = useState<SearchResponse | null>(null)
  const [addState, setAddState] = useState<Record<string, AddState>>({})
  const [kindFilter, setKindFilter] = useState<TitleKind | ''>('')

  /**
   * The default search reads our Postgres catalog. `'live'` is the explicit, one-shot
   * provider fetch: it persists new rows server-side and appends what was not already shown.
   */
  async function runSearch(query: string, mode: 'db' | 'live' = 'db') {
    if (!query.trim()) {
      setResults([])
      setMeta(null)
      return
    }
    const live = mode === 'live'
    if (live) setLiveLoading(true)
    else setLoading(true)
    setError(null)
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(query)}&limit=20${live ? '&mode=live' : ''}`,
        { credentials: 'include' },
      )
      if (!res.ok) throw new Error(await problemMessage(res))
      const data = (await res.json()) as SearchResponse
      if (live) {
        const incoming = data.results ?? []
        const seen = new Set(incoming.map(keyOf))
        setResults((prev) => [...incoming, ...prev.filter((result) => !seen.has(keyOf(result)))])
      } else {
        setResults(data.results ?? [])
      }
      setMeta(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed')
      if (!live) {
        setResults([])
        setMeta(null)
      }
    } finally {
      if (live) setLiveLoading(false)
      else setLoading(false)
    }
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    void runSearch(q)
  }

  async function addToList(candidate: TitleCandidate) {
    const key = keyOf(candidate)
    setAddState((prev) => ({ ...prev, [key]: 'adding' }))
    const status: EntryStatus = 'planned'
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: candidate, status }),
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
    const counts: Partial<Record<TitleKind, number>> = {}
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
          Search our catalog first, or fetch fresh results from TMDB, AniList and Open Library. Keep the
          source visible, add in one tap, decide later.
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
            {meta.tookMs} ms{meta.sources.length === 0 ? ' · catalog' : ''}
            {meta.partial ? ' · partial results' : ''}
            {kindFilter ? ` · ${KIND_LABELS[kindFilter]} only` : ''}
          </p>
          <div className="meta-actions">
            <div className="source-status">
              {meta.sources.map((source) => (
                <span key={source.id}>
                  <span className={`pip${source.status === 'ok' ? '' : ' warn'}`} aria-hidden="true" />
                  {sourceLabel(source.id)}{' '}
                  {source.status === 'ok' ? 'ok' : source.status.replace(/_/g, ' ')}
                </span>
              ))}
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => void runSearch(q, 'live')}
              disabled={liveLoading}
            >
              {liveLoading ? 'Searching providers…' : 'Search providers'}
            </button>
          </div>
        </div>
      )}

      {failedSources.length > 0 && (
        <div className="notice">
          <span>
            {failedSources.map((source) => sourceLabel(source.id)).join(', ')} did not respond in time. Results
            may be incomplete.
          </span>
          <button type="button" onClick={() => void runSearch(q, 'live')} disabled={liveLoading}>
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
          {visibleResults.map((candidate) => {
            const key = keyOf(candidate)
            const state = addState[key]
            const length = titleLength(candidate)
            const score = formatScore(candidate.externalRating)
            return (
              <li key={key} className="res">
                <Cover title={candidate} size="result" />
                <div className="res-body">
                  <h3>{candidate.title}</h3>
                  <p className="r-meta">
                    <span>{candidate.year ?? '—'}</span>
                    {length && (
                      <>
                        <span className="sep" />
                        <span>{length}</span>
                      </>
                    )}
                    <span className="sep" />
                    <SourceBadge source={candidate.source} />
                  </p>
                  {candidate.overview && <p className="overview">{candidate.overview}</p>}
                  <div className="res-foot">
                    {score ? (
                      <span className="score">
                        {score}
                        <small>{sourceLabel(candidate.source)} score</small>
                      </span>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      className="add"
                      data-state={state === 'adding' ? 'adding' : state === 'added' ? 'added' : undefined}
                      disabled={state === 'adding' || state === 'added'}
                      onClick={() => void addToList(candidate)}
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
          <h3>
            {results.length === 0
              ? meta.sources.length === 0
                ? 'Nothing in the catalog yet'
                : 'No provider had a match'
              : 'Nothing in this medium'}
          </h3>
          <p>
            {results.length === 0
              ? meta.sources.length === 0
                ? 'Search TMDB, AniList and Open Library for it, or try a different spelling.'
                : 'Try a different spelling, or search the original title.'
              : 'Show every medium, or search for something else.'}
          </p>
          {results.length === 0 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void runSearch(q, 'live')}
              disabled={liveLoading}
            >
              {liveLoading ? 'Searching providers…' : 'Search providers'}
            </button>
          ) : kindFilter ? (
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
