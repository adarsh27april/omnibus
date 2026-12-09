import { useEffect, useRef } from 'react'
import { ENTRY_STATUSES, type EntryStatus, type TitleKind } from './contract'
import {
  KIND_LABELS,
  KIND_OPTIONS,
  SHELF_VIEWS,
  SHELF_VIEW_LABELS,
  SORT_LABELS,
  STATUS_LABELS,
  type EntrySort,
  type ShelfView,
  type ShelfViewCounts,
} from './format'
import { ShelfViewIcon } from './icons'

type FilterSheetProps = {
  open: boolean
  onClose: () => void
  counts: Record<EntryStatus, number>
  total: number
  status: EntryStatus | ''
  view: ShelfView | ''
  viewCounts: ShelfViewCounts
  kind: TitleKind | ''
  sort: EntrySort
  visibleCount: number
  onStatus: (status: EntryStatus | '') => void
  onView: (view: ShelfView) => void
  onKind: (kind: TitleKind | '') => void
  onSort: (sort: EntrySort) => void
  onReset: () => void
}

export function FilterSheet({
  open,
  onClose,
  counts,
  total,
  status,
  view,
  viewCounts,
  kind,
  sort,
  visibleCount,
  onStatus,
  onView,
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
          <p>Narrow the shelf by view, status, medium or order.</p>
        </div>
        <button type="button" className="appearance-close" aria-label="Close filters" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="sheet-body">
        <div className="sheet-group">
          <h3 className="sheet-subhead">Views</h3>
          <div className="filter-list">
            {SHELF_VIEWS.map((value) => (
              <button key={value} type="button" aria-pressed={view === value} onClick={() => onView(value)}>
                <ShelfViewIcon view={value} className="side-ico" />
                <span>{SHELF_VIEW_LABELS[value]}</span>
                <span className="n">{viewCounts[value]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="sheet-group">
          <h3 className="sheet-subhead">Status</h3>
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
        </div>

        <div className="sheet-row">
          <label className="select-wrap">
            <span className="sr-only">Medium</span>
            <select value={kind} onChange={(event) => onKind(event.target.value as TitleKind | '')}>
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
