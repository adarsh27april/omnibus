import { useEffect, useRef } from 'react'
import { ENTRY_STATUSES, type EntryStatus, type WorkKind } from './contract'
import { KIND_LABELS, KIND_OPTIONS, SORT_LABELS, STATUS_LABELS, type EntrySort } from './format'

type FilterSheetProps = {
  open: boolean
  onClose: () => void
  counts: Record<EntryStatus, number>
  total: number
  status: EntryStatus | ''
  kind: WorkKind | ''
  sort: EntrySort
  visibleCount: number
  onStatus: (status: EntryStatus | '') => void
  onKind: (kind: WorkKind | '') => void
  onSort: (sort: EntrySort) => void
  onReset: () => void
}

export function FilterSheet({
  open,
  onClose,
  counts,
  total,
  status,
  kind,
  sort,
  visibleCount,
  onStatus,
  onKind,
  onSort,
  onReset,
}: FilterSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="filters-sheet"
      aria-labelledby="filters-title"
      onClose={onClose}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
    >
      <div className="sheet-head">
        <div>
          <h2 id="filters-title">Filters</h2>
          <p>Narrow the shelf by status, medium or order.</p>
        </div>
        <button type="button" className="appearance-close" aria-label="Close filters" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="sheet-body">
        <div className="filter-list">
          <button
            type="button"
            aria-pressed={status === ''}
            onClick={() => {
              onStatus('')
              onClose()
            }}
          >
            <span className="dot dot--all" aria-hidden="true" />
            <span>All titles</span>
            <span className="n">{total}</span>
          </button>
          {ENTRY_STATUSES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              onClick={() => {
                onStatus(value)
                onClose()
              }}
            >
              <span className={`dot dot--${value}`} aria-hidden="true" />
              <span>{STATUS_LABELS[value]}</span>
              <span className="n">{counts[value]}</span>
            </button>
          ))}
        </div>

        <div className="sheet-row">
          <label className="select-wrap">
            <span className="sr-only">Medium</span>
            <select value={kind} onChange={(event) => onKind(event.target.value as WorkKind | '')}>
              <option value="">All kinds</option>
              {KIND_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {KIND_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="select-wrap">
            <span className="sr-only">Sort</span>
            <select value={sort} onChange={(event) => onSort(event.target.value as EntrySort)}>
              {(Object.keys(SORT_LABELS) as EntrySort[]).map((value) => (
                <option key={value} value={value}>
                  {SORT_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="sheet-foot">
        <button type="button" className="btn" onClick={onReset}>
          Reset
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Show {visibleCount} {visibleCount === 1 ? 'title' : 'titles'}
        </button>
      </div>
    </dialog>
  )
}
