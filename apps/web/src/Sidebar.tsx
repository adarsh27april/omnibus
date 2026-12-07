import type { CSSProperties } from 'react'
import {
  SHELF_VIEWS,
  SHELF_VIEW_LABELS,
  initialsFromEmail,
  type ShelfView,
  type ShelfViewCounts,
} from './format'
import { HalfCircleIcon, ShelfViewIcon } from './icons'

export type ShelfYearStats = {
  finished: number
  total: number
  inProgress: number
  rated: number
  pagesRead: number
}

type SidebarProps = {
  route: string
  email: string
  viewCounts: ShelfViewCounts
  yearStats: ShelfYearStats
  viewFilter: ShelfView | ''
  onView: (view: ShelfView) => void
  onOpenAppearance: () => void
  onLogout: () => void
}

const LIST_ROUTE = '#/'

export function Sidebar({
  route,
  email,
  viewCounts,
  yearStats,
  viewFilter,
  onView,
  onOpenAppearance,
  onLogout,
}: SidebarProps) {
  const onList = route === LIST_ROUTE || route === ''
  const percent = yearStats.total > 0 ? Math.round((yearStats.finished / yearStats.total) * 100) : 0

  return (
    <aside className="sidebar" aria-label="Primary">
      <a className="brand" href={LIST_ROUTE}>
        <span className="logo" aria-hidden="true">
          O
        </span>
        <span className="name">Omnibus</span>
      </a>

      <div className="side-group side-group--primary">
        <h2>Browse</h2>
        <a className="side-link" href={LIST_ROUTE} aria-current={onList ? 'page' : undefined}>
          My list
        </a>
        <a className="side-link" href="#/search" aria-current={route === '#/search' ? 'page' : undefined}>
          Discover
        </a>
        <a className="side-link" href="#/wrapped" aria-current={route === '#/wrapped' ? 'page' : undefined}>
          Wrapped
        </a>
      </div>

      <div className="side-group side-group--views">
        <h2>Views</h2>
        {SHELF_VIEWS.map((view) => (
          <button
            key={view}
            type="button"
            className="side-link"
            aria-pressed={viewFilter === view}
            onClick={() => onView(view)}
          >
            <ShelfViewIcon view={view} className="side-ico" />
            <span>{SHELF_VIEW_LABELS[view]}</span>
            <span className="count">{viewCounts[view]}</span>
          </button>
        ))}
      </div>

      <div className="side-group side-group--stats">
        <h2>This year</h2>
        <div className="side-stat-card">
          <div
            className="stat-ring"
            style={{ '--pct': percent } as CSSProperties}
            role="img"
            aria-label={`${yearStats.finished} of ${yearStats.total} titles finished this year`}
          >
            <span aria-hidden="true">{yearStats.finished}</span>
          </div>
          <p className="stat-title" aria-hidden="true">
            finished
          </p>
          <dl className="stat-list">
            <div>
              <dt>In progress</dt>
              <dd>{yearStats.inProgress}</dd>
            </div>
            <div>
              <dt>Rated</dt>
              <dd>{yearStats.rated}</dd>
            </div>
            <div>
              <dt>Pages read</dt>
              <dd>{yearStats.pagesRead.toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="side-group side-group--tools">
        <h2>Tools</h2>
        <a className="side-link" href="#/import" aria-current={route === '#/import' ? 'page' : undefined}>
          Import a list
        </a>
      </div>

      <div className="side-foot">
        <button type="button" className="theme-btn" onClick={onOpenAppearance}>
          Appearance
        </button>
        <div className="side-user">
          <span className="avatar" aria-hidden="true">
            {initialsFromEmail(email)}
          </span>
          <span className="email" title={email}>
            {email}
          </span>
          <button type="button" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </div>

      <button type="button" className="appearance-trigger" aria-label="Appearance" onClick={onOpenAppearance}>
        <HalfCircleIcon />
      </button>
    </aside>
  )
}
