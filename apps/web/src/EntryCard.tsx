import { ENTRY_STATUSES, type Entry, type EntryStatus } from './contract'
import { Cover } from './Cover'
import { SourceBadge } from './SourceBadge'
import { STATUS_LABELS, countryLabel, progressInfo } from './format'

type EntryCardProps = {
  entry: Entry
  onStatusChange: (id: string, status: EntryStatus) => void
  onDelete: (id: string) => void
}

export function EntryCard({ entry, onStatusChange, onDelete }: EntryCardProps) {
  const { work } = entry
  const country = countryLabel(work.countries[0])
  const progress = progressInfo(entry)

  return (
    <article className="card" id={`entry-${entry.id}`}>
      <Cover work={work} />
      <button
        type="button"
        className="remove"
        aria-label={`Remove ${work.title} from my list`}
        title="Remove from my list"
        onClick={() => onDelete(entry.id)}
      >
        ×
      </button>

      <div className="card-body">
        <h3 title={work.title}>{work.title}</h3>
        <p className="meta">
          <span>{work.year ?? '—'}</span>
          {country && (
            <>
              <span className="sep" />
              <span>{country}</span>
            </>
          )}
          <span className="sep" />
          <SourceBadge source={work.source} />
        </p>

        <div className="card-row">
          <span className={`status status--${entry.status}`}>
            <span className="dot" aria-hidden="true" />
            <select
              aria-label={`Status for ${work.title}`}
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
              aria-label={`Progress for ${work.title}`}
            >
              <span style={{ width: `${progress.percent}%` }} />
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
