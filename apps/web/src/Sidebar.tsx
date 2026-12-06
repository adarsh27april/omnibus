import { ENTRY_STATUSES, type EntryStatus } from './contract'
import { HalfCircleIcon } from './icons'
import { STATUS_LABELS, initialsFromEmail } from './format'

type SidebarProps = {
  route: string
  email: string
  counts: Record<EntryStatus, number>
  statusFilter: EntryStatus | ''
  onStatus: (status: EntryStatus) => void
  onOpenAppearance: () => void
  onLogout: () => void
}

const LIST_ROUTE = '#/'

export function Sidebar({
  route,
  email,
  counts,
  statusFilter,
  onStatus,
  onOpenAppearance,
  onLogout,
}: SidebarProps) {
  const onList = route === LIST_ROUTE || route === ''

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

      <div className="side-group side-group--status">
        <h2>Status</h2>
        {ENTRY_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            className="side-link"
            aria-pressed={statusFilter === status}
            onClick={() => onStatus(status)}
          >
            <span className={`dot dot--${status}`} aria-hidden="true" />
            <span>{STATUS_LABELS[status]}</span>
            <span className="count">{counts[status]}</span>
          </button>
        ))}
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
