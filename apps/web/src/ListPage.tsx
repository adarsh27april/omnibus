import { ENTRY_STATUSES, type Entry, type EntryStatus, type TitleKind } from './contract'
import type { View } from './appearance'
import { EntryCard } from './EntryCard'
import { Cover } from './Cover'
import {
  KIND_LABELS,
  KIND_OPTIONS,
  SHELF_VIEW_LABELS,
  SORT_LABELS,
  STATUS_LABELS,
  mediaCount,
  progressInfo,
  type EntrySort,
  type ShelfView,
} from './format'
import { ArrowRightIcon, GridIcon, ListIcon } from './icons'

type ListPageProps = {
  entries: Entry[]
  visible: Entry[]
  counts: Record<EntryStatus, number>
  continueEntries: Entry[]
  loading: boolean
  error: string | null
  statusFilter: EntryStatus | ''
  viewFilter: ShelfView | ''
  kindFilter: TitleKind | ''
  sort: EntrySort
  view: View
  onStatusFilter: (status: EntryStatus | '') => void
  onClearView: () => void
  onKindFilter: (kind: TitleKind | '') => void
  onSort: (sort: EntrySort) => void
  onView: (view: View) => void
  onStatusChange: (id: string, status: EntryStatus) => void
  onDelete: (id: string) => void
  onOpenFilters: () => void
  onResetFilters: () => void
  onFocusEntry: (id: string) => void
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function ContinueCard({ entry, onFocus }: { entry: Entry; onFocus: (id: string) => void }) {
  const progress = progressInfo(entry)
  return (
    <button type="button" className="continue-card" onClick={() => onFocus(entry.id)}>
      <Cover title={entry.title} size="mini" />
      <span className="cont">
        <span className="cont-title">{entry.title.title}</span>
        <span className="cont-meta">{progress.label}</span>
        {progress.percent !== null && (
          <span className="track" aria-hidden="true">
            <span style={{ width: `${progress.percent}%` }} />
          </span>
        )}
      </span>
      <span className="go" aria-hidden="true">
        <ArrowRightIcon />
      </span>
    </button>
  )
}

function SkeletonGrid() {
  return (
    <>
      <div className="skeleton-grid" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => (
          <div className="skeleton-card" key={index}>
            <div className="sk skeleton-cover" />
            <div className="sk skeleton-line" />
            <div className="sk skeleton-line short" />
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Loading your list…
      </p>
    </>
  )
}

export function ListPage({
  entries,
  visible,
  counts,
  continueEntries,
  loading,
  error,
  statusFilter,
  viewFilter,
  kindFilter,
  sort,
  view,
  onStatusFilter,
  onClearView,
  onKindFilter,
  onSort,
  onView,
  onStatusChange,
  onDelete,
  onOpenFilters,
  onResetFilters,
  onFocusEntry,
}: ListPageProps) {
  const kinds = mediaCount(entries)
  const subtitle =
    entries.length === 0
      ? 'Your shelf is empty. Add your first title from Discover.'
      : `${entries.length} ${entries.length === 1 ? 'title' : 'titles'} on your shelf, across ${kinds} ${
          kinds === 1 ? 'medium' : 'media'
        }. ${counts.completed} finished.`

  const activeLabel = statusFilter
    ? STATUS_LABELS[statusFilter]
    : viewFilter
      ? SHELF_VIEW_LABELS[viewFilter]
      : 'All titles'
  const activeDot = statusFilter ? `dot--${statusFilter}` : 'dot--all'

  return (
    <section className="list-page">
      <div className="page-head">
        <div>
          <p className="hello">{greeting()}</p>
          <h1>My list</h1>
          <p className="sub">{subtitle}</p>
        </div>
        <div className="head-actions">
          <a className="btn" href="#/import">
            Import
          </a>
          <a className="btn btn-primary" href="#/search">
            + Add title
          </a>
        </div>
      </div>

      {continueEntries.length > 0 && (
        <section className="continue" aria-labelledby="continue-title">
          <div className="section-head">
            <h2 id="continue-title">Pick up where you left off</h2>
            <button
              type="button"
              className="linkish"
              onClick={() => {
                onResetFilters()
                document.getElementById('shelf')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
            >
              See all
            </button>
          </div>
          <div className="continue-grid">
            {continueEntries.map((entry) => (
              <ContinueCard key={entry.id} entry={entry} onFocus={onFocusEntry} />
            ))}
          </div>
        </section>
      )}

      <div className="filters" aria-label="Filters">
        {viewFilter && (
          <button
            type="button"
            className="pill pill--view"
            onClick={onClearView}
            aria-label={`Clear the ${SHELF_VIEW_LABELS[viewFilter]} view`}
          >
            {SHELF_VIEW_LABELS[viewFilter]} <span className="x" aria-hidden="true">×</span>
          </button>
        )}
        <button type="button" className="pill" aria-pressed={statusFilter === ''} onClick={() => onStatusFilter('')}>
          All <span className="n">{entries.length}</span>
        </button>
        {ENTRY_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            className="pill"
            aria-pressed={statusFilter === status}
            onClick={() => onStatusFilter(status)}
          >
            {STATUS_LABELS[status]} <span className="n">{counts[status]}</span>
          </button>
        ))}

        <div className="shelf-tools">
          <div className="view-toggle" role="group" aria-label="Shelf density">
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={view === 'grid'}
              onClick={() => onView('grid')}
            >
              <GridIcon />
            </button>
            <button
              type="button"
              aria-label="Compact view"
              aria-pressed={view === 'compact'}
              onClick={() => onView('compact')}
            >
              <ListIcon />
            </button>
          </div>
          <label className="select-wrap">
            <span className="sr-only">Sort order</span>
            <select value={sort} onChange={(event) => onSort(event.target.value as EntrySort)}>
              {(Object.keys(SORT_LABELS) as EntrySort[]).map((value) => (
                <option key={value} value={value}>
                  {SORT_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="select-wrap">
            <span className="sr-only">Medium</span>
            <select value={kindFilter} onChange={(event) => onKindFilter(event.target.value as TitleKind | '')}>
              <option value="">All kinds</option>
              {KIND_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {KIND_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mobile-toolbar">
        <button type="button" className="mobile-filter-btn" onClick={onOpenFilters}>
          <span className={`dot ${activeDot}`} aria-hidden="true" />
          <span>{activeLabel}</span>
          <span className="count">{visible.length}</span>
        </button>
        <div className="view-toggle" role="group" aria-label="Shelf density">
          <button type="button" aria-label="Grid view" aria-pressed={view === 'grid'} onClick={() => onView('grid')}>
            <GridIcon />
          </button>
          <button
            type="button"
            aria-label="Compact view"
            aria-pressed={view === 'compact'}
            onClick={() => onView('compact')}
          >
            <ListIcon />
          </button>
        </div>
      </div>

      {error && (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      )}

      {loading && entries.length === 0 && <SkeletonGrid />}

      {!loading && entries.length === 0 && (
        <div className="filter-empty">
          <h3>Your shelf is empty</h3>
          <p>Find a film, series, anime, book or manga in Discover and add it here.</p>
          <a className="btn btn-primary" href="#/search">
            Discover titles
          </a>
        </div>
      )}

      {!loading && entries.length > 0 && visible.length === 0 && (
        <div className="filter-empty">
          <h3>Nothing matches these filters</h3>
          <p>Try another status, view or medium, or reset the filters to see your whole shelf.</p>
          <button type="button" className="btn" onClick={onResetFilters}>
            Reset filters
          </button>
        </div>
      )}

      {visible.length > 0 && (
        <div id="shelf" className={`shelf${view === 'compact' ? ' is-compact' : ''}`}>
          {visible.map((entry) => (
            <EntryCard key={entry.id} entry={entry} onStatusChange={onStatusChange} onDelete={onDelete} />
          ))}
        </div>
      )}
    </section>
  )
}
