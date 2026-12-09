import { ENTRY_STATUSES, type Entry, type EntryStatus } from './contract'
import { Cover } from './Cover'
import { SourceBadge } from './SourceBadge'
import { STATUS_LABELS, progressInfo } from './format'

type EntryCardProps = {
  entry: Entry
  onStatusChange: (id: string, status: EntryStatus) => void
  onDelete: (id: string) => void
}

export function EntryCard({ entry, onStatusChange, onDelete }: EntryCardProps) {
  const item = entry.title
  const progress = progressInfo(entry)

  return (
    <article className="card" id={`entry-${entry.id}`}>
      <Cover title={item} />
      <button
        type="button"
        className="remove"
        aria-label={`Remove ${item.title} from my list`}
        title="Remove from my list"
        onClick={() => onDelete(entry.id)}
      >
        ×
      </button>

      <div className="card-body">
        <h3 title={item.title}>{item.title}</h3>
        <p className="meta">
          <span className="meta-year">{item.year ?? '—'}</span>
          <span className="sep" />
          <SourceBadge source={item.source} />
        </p>

        <div className="card-row">
          <span className={`status status--${entry.status}`}>
            <span className="dot" aria-hidden="true" />
            <select
              aria-label={`Status for ${item.title}`}
              value={entry.status}
              onChange={(event) => onStatusChange(entry.id, event.target.value as EntryStatus)}
            >
              {ENTRY_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </span>
          {entry.rating ? (
            <span className="rating">
              {entry.rating}
              <small>/10</small>
            </span>
          ) : (
            <span className="rating rating--empty" aria-label="Not rated">
              —
            </span>
          )}
        </div>

        <div className="progress">
          <div className="progress-label">
            <span>{progress.label}</span>
            {progress.percent !== null && <span>{progress.percent}%</span>}
          </div>
          {progress.percent !== null && (
            <div
              className="track"
              role="progressbar"
              aria-valuenow={progress.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Progress for ${item.title}`}
            >
              <span style={{ width: `${progress.percent}%` }} />
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
