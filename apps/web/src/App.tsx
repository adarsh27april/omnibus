import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from './auth'
import { useAppearance } from './AppearanceProvider'
import { AppearanceDialog } from './AppearanceProvider'
import { type Entry, type EntryStatus, type TitleKind } from './contract'
import { FilterSheet } from './FilterSheet'
import { ListPage } from './ListPage'
import { Search } from './Search'
import { Sidebar } from './Sidebar'
import { SignIn } from './SignIn'
import {
  SHELF_VIEWS,
  finishedOn,
  inView,
  initialsFromEmail,
  todayDate,
  type EntrySort,
  type ShelfView,
  type ShelfViewCounts,
} from './format'
import type { ShelfYearStats } from './Sidebar'
import { CompassIcon, HalfCircleIcon, SearchIcon, ShelfIcon, SparkIcon } from './icons'

const LIST_ROUTE = '#/'

function isListRoute(route: string): boolean {
  return route === '' || route === LIST_ROUTE
}

function MobileNav({ route, onOpenAppearance }: { route: string; onOpenAppearance: () => void }) {
  const onList = isListRoute(route)
  return (
    <nav className="mobile-nav" aria-label="Mobile primary">
      <a href={LIST_ROUTE} aria-current={onList ? 'page' : undefined}>
        <span className="glyph">
          <ShelfIcon />
        </span>
        My list
      </a>
      <a href="#/search" aria-current={route === '#/search' ? 'page' : undefined}>
        <span className="glyph">
          <CompassIcon />
        </span>
        Discover
      </a>
      <a href="#/wrapped" aria-current={route === '#/wrapped' ? 'page' : undefined}>
        <span className="glyph">
          <SparkIcon />
        </span>
        Wrapped
      </a>
      <button type="button" onClick={onOpenAppearance}>
        <span className="glyph">
          <HalfCircleIcon />
        </span>
        Appearance
      </button>
    </nav>
  )
}

function Placeholder({
  eyebrow,
  title,
  body,
  href,
  cta,
}: {
  eyebrow: string
  title: string
  body: string
  href: string
  cta: string
}) {
  return (
    <section className="placeholder">
      <p className="hello">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="sub">{body}</p>
      <a className="btn btn-primary" href={href}>
        {cta}
      </a>
    </section>
  )
}

export function App() {
  const { user, loading, logout } = useAuth()
  const { view, setView } = useAppearance()
  const [entries, setEntries] = useState<Entry[]>([])
  const [entriesLoading, setEntriesLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<EntryStatus | ''>('')
  const [viewFilter, setViewFilter] = useState<ShelfView | ''>('')
  const [kindFilter, setKindFilter] = useState<TitleKind | ''>('')
  const [sort, setSort] = useState<EntrySort>('updated_desc')
  const [query, setQuery] = useState('')
  const [route, setRoute] = useState(() => window.location.hash || LIST_ROUTE)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const quickSearchRef = useRef<HTMLInputElement>(null)
  const entriesRef = useRef<Entry[]>([])

  useEffect(() => {
    entriesRef.current = entries
  }, [entries])

  useEffect(() => {
    const onHashChange = () => setRoute(window.location.hash || LIST_ROUTE)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return
      }
      if (!isListRoute(route)) return
      event.preventDefault()
      quickSearchRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [route])

  const fetchEntries = useCallback(async () => {
    setEntriesLoading(true)
    try {
      const all: Entry[] = []
      let cursor: string | null = null
      let page = 0
      do {
        const params = new URLSearchParams({ sort: 'updated_desc', limit: '50' })
        if (cursor) params.set('cursor', cursor)
        const res = await fetch(`/api/entries?${params.toString()}`, { credentials: 'include' })
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { detail?: string; message?: string } | null
          throw new Error(body?.detail ?? body?.message ?? `Failed to load entries (${res.status})`)
        }
        const data = (await res.json()) as { items?: Entry[]; nextCursor?: string | null }
        all.push(...(data.items ?? []))
        const next = data.nextCursor ?? null
        cursor = next && next !== cursor ? next : null
        page += 1
      } while (cursor && page < 20)
      setEntries(all)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load entries')
    } finally {
      setEntriesLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!user) return
    if (route === '#/search' || route === '#/wrapped' || route === '#/import') return
    void fetchEntries()
  }, [user, route, fetchEntries])

  const counts = useMemo(() => {
    const next: Record<EntryStatus, number> = {
      planned: 0,
      watching: 0,
      reading: 0,
      completed: 0,
      on_hold: 0,
      dropped: 0,
    }
    for (const entry of entries) next[entry.status] += 1
    return next
  }, [entries])

  const viewCounts = useMemo<ShelfViewCounts>(() => {
    const now = new Date()
    const next: ShelfViewCounts = { continue: 0, finished_year: 0, favorites: 0, recent: 0 }
    for (const entry of entries) {
      for (const view of SHELF_VIEWS) {
        if (inView(entry, view, now)) next[view] += 1
      }
    }
    return next
  }, [entries])

  const yearStats = useMemo<ShelfYearStats>(() => {
    const now = new Date()
    let finished = 0
    let inProgress = 0
    let rated = 0
    let pagesRead = 0
    for (const entry of entries) {
      if (entry.status === 'completed' && finishedOn(entry)?.getFullYear() === now.getFullYear()) {
        finished += 1
      }
      if (entry.status === 'watching' || entry.status === 'reading') inProgress += 1
      if (entry.rating !== null) rated += 1
      if (entry.title.kind === 'book') pagesRead += entry.progress
    }
    return { finished, total: entries.length, inProgress, rated, pagesRead }
  }, [entries])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const now = new Date()
    const filtered = entries.filter((entry) => {
      if (statusFilter && entry.status !== statusFilter) return false
      if (viewFilter && !inView(entry, viewFilter, now)) return false
      if (kindFilter && entry.title.kind !== kindFilter) return false
      if (needle && !entry.title.title.toLowerCase().includes(needle)) return false
      return true
    })
    return filtered.sort((a, b) => {
      if (sort === 'title_asc') return a.title.title.localeCompare(b.title.title)
      if (sort === 'rating_desc') {
        return (b.rating ?? 0) - (a.rating ?? 0) || a.title.title.localeCompare(b.title.title)
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
  }, [entries, statusFilter, viewFilter, kindFilter, query, sort])

  const continueEntries = useMemo(
    () =>
      entries
        .filter((entry) => entry.status === 'watching' || entry.status === 'reading')
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 3),
    [entries],
  )

  const handleStatusChange = useCallback(async (id: string, status: EntryStatus) => {
    const previous = entriesRef.current.find((entry) => entry.id === id)
    const patch: { status: EntryStatus; finishedAt?: string | null } = { status }
    if (status === 'completed' && previous?.status !== 'completed') {
      patch.finishedAt = todayDate()
    } else if (status !== 'completed' && previous?.status === 'completed') {
      patch.finishedAt = null
    }
    setEntries((prev) =>
      prev.map((entry) =>
        entry.id === id
          ? { ...entry, status, ...(patch.finishedAt !== undefined ? { finishedAt: patch.finishedAt } : {}) }
          : entry,
      ),
    )
    try {
      const res = await fetch(`/api/entries/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!res.ok) throw new Error('Failed to update status')
      const updated = (await res.json()) as Entry
      setEntries((prev) => prev.map((entry) => (entry.id === id ? updated : entry)))
      setError(null)
    } catch (err) {
      if (previous) {
        setEntries((prev) => prev.map((entry) => (entry.id === id ? previous : entry)))
      }
      setError(err instanceof Error ? err.message : 'Failed to update status')
    }
  }, [])

  const handleDelete = useCallback(async (id: string) => {
    if (!window.confirm('Remove this title from your list?')) return
    const res = await fetch(`/api/entries/${id}`, { method: 'DELETE', credentials: 'include' })
    if (res.ok) {
      setEntries((prev) => prev.filter((entry) => entry.id !== id))
    } else {
      setError('Failed to remove entry')
    }
  }, [])

  const resetFilters = useCallback(() => {
    setStatusFilter('')
    setViewFilter('')
    setKindFilter('')
    setSort('updated_desc')
    setQuery('')
  }, [])

  const focusEntry = useCallback((id: string) => {
    setStatusFilter('')
    setViewFilter('')
    setKindFilter('')
    setQuery('')
    window.setTimeout(() => {
      const element = document.getElementById(`entry-${id}`)
      if (!element) return
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      element.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })
      element.classList.add('is-focus')
      window.setTimeout(() => element.classList.remove('is-focus'), 1400)
    }, 60)
  }, [])

  const handleView = useCallback(
    (view: ShelfView) => {
      setViewFilter((current) => (current === view ? '' : view))
      if (!isListRoute(route)) window.location.hash = LIST_ROUTE
    },
    [route],
  )

  if (loading) {
    return (
      <div className="boot">
        <span className="brand-mark" aria-hidden="true">
          O
        </span>
        <p>Loading your shelf…</p>
      </div>
    )
  }

  if (!user) {
    return <SignIn />
  }

  const onList = isListRoute(route)
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="shell">
        <Sidebar
          route={route}
          email={user.email}
          viewCounts={viewCounts}
          yearStats={yearStats}
          viewFilter={viewFilter}
          onView={handleView}
          onOpenAppearance={() => setAppearanceOpen(true)}
          onLogout={() => void logout()}
        />

        <main className="main" id="main">
          <div className="topline">
            <span className="date">{dateLabel}</span>
            <div className="topline-right">
              {onList && (
                <label className="quick-search">
                  <SearchIcon />
                  <input
                    ref={quickSearchRef}
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter your shelf…"
                    aria-label="Filter your shelf by title"
                  />
                  <span className="slash" aria-hidden="true">
                    /
                  </span>
                </label>
              )}
              <details className="account-menu">
                <summary aria-label="Account menu">
                  <span className="top-avatar" aria-hidden="true">
                    {initialsFromEmail(user.email)}
                  </span>
                </summary>
                <div className="account-pop">
                  <p>{user.email}</p>
                  <button type="button" onClick={() => void logout()}>
                    Sign out
                  </button>
                </div>
              </details>
            </div>
          </div>

          {route === '#/search' ? (
            <Search />
          ) : route === '#/wrapped' ? (
            <Placeholder
              eyebrow="Wrapped"
              title="Wrapped"
              body="Yearly wrapped is not built yet (M7). Your list and Discover work now."
              href={LIST_ROUTE}
              cta="Back to my list"
            />
          ) : route === '#/import' ? (
            <Placeholder
              eyebrow="Tools"
              title="Import a list"
              body="MAL, Goodreads and Letterboxd imports arrive with the import worker. For now, add titles from Discover."
              href="#/search"
              cta="Open Discover"
            />
          ) : (
            <ListPage
              entries={entries}
              visible={visible}
              counts={counts}
              continueEntries={continueEntries}
              loading={entriesLoading}
              error={error}
              statusFilter={statusFilter}
              viewFilter={viewFilter}
              kindFilter={kindFilter}
              sort={sort}
              view={view}
              onStatusFilter={setStatusFilter}
              onClearView={() => setViewFilter('')}
              onKindFilter={setKindFilter}
              onSort={setSort}
              onView={setView}
              onStatusChange={handleStatusChange}
              onDelete={handleDelete}
              onOpenFilters={() => setFiltersOpen(true)}
              onResetFilters={resetFilters}
              onFocusEntry={focusEntry}
            />
          )}
        </main>
      </div>

      <MobileNav route={route} onOpenAppearance={() => setAppearanceOpen(true)} />

      <AppearanceDialog open={appearanceOpen} onClose={() => setAppearanceOpen(false)} />

      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        counts={counts}
        total={entries.length}
        status={statusFilter}
        view={viewFilter}
        viewCounts={viewCounts}
        kind={kindFilter}
        sort={sort}
        visibleCount={visible.length}
        onStatus={setStatusFilter}
        onView={(next) => setViewFilter((current) => (current === next ? '' : next))}
        onKind={setKindFilter}
        onSort={setSort}
        onReset={resetFilters}
      />
    </>
  )
}
