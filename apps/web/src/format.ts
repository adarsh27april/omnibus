import type { Entry, EntryStatus, TitleCandidate, TitleKind } from './contract'

export const STATUS_LABELS: Record<EntryStatus, string> = {
  planned: 'Planned',
  watching: 'Watching',
  reading: 'Reading',
  completed: 'Completed',
  on_hold: 'On hold',
  dropped: 'Dropped',
}

export const KIND_LABELS: Record<TitleKind, string> = {
  movie: 'Film',
  series: 'Series',
  anime: 'Anime',
  book: 'Book',
  manga: 'Manga',
}

export const KIND_OPTIONS: TitleKind[] = ['movie', 'series', 'anime', 'book', 'manga']

export type EntrySort = 'updated_desc' | 'title_asc' | 'rating_desc'

export const SORT_LABELS: Record<EntrySort, string> = {
  updated_desc: 'Recently updated',
  title_asc: 'Title A–Z',
  rating_desc: 'Rating',
}

export type ShelfView = 'continue' | 'finished_year' | 'favorites' | 'recent'

export const SHELF_VIEWS: ShelfView[] = ['continue', 'finished_year', 'favorites', 'recent']

export const SHELF_VIEW_LABELS: Record<ShelfView, string> = {
  continue: 'Continue',
  finished_year: 'Finished this year',
  favorites: 'Favourites',
  recent: 'Recently added',
}

export type ShelfViewCounts = Record<ShelfView, number>

const RECENT_DAYS = 30

/** A local calendar date as `YYYY-MM-DD`, the shape the API's date fields take. */
export function todayDate(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/**
 * The date a title was finished. `finishedAt` wins; completed entries saved
 * before the date was recorded fall back to `updatedAt`.
 */
export function finishedOn(entry: Entry): Date | null {
  const raw = entry.finishedAt ?? (entry.status === 'completed' ? entry.updatedAt : null)
  if (!raw) return null
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
  }
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date
}

export function inView(entry: Entry, view: ShelfView, now = new Date()): boolean {
  if (view === 'continue') return entry.status === 'watching' || entry.status === 'reading'
  if (view === 'favorites') return entry.isFavorite
  if (view === 'finished_year') {
    const finished = finishedOn(entry)
    return entry.status === 'completed' && finished !== null && finished.getFullYear() === now.getFullYear()
  }
  const added = new Date(entry.createdAt)
  if (Number.isNaN(added.getTime())) return false
  const days = (now.getTime() - added.getTime()) / 86_400_000
  return days >= 0 && days <= RECENT_DAYS
}

export function kindLabel(kind: string): string {
  return KIND_LABELS[kind as TitleKind] ?? kind
}

export function statusLabel(status: EntryStatus): string {
  return STATUS_LABELS[status]
}

export function initials(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

export function initialsFromEmail(email: string): string {
  const local = email.split('@')[0] ?? ''
  const letters = local.replace(/[^a-z0-9]/gi, '')
  return (letters.slice(0, 2) || '?').toUpperCase()
}

export function isBookKind(kind: TitleKind): boolean {
  return kind === 'book' || kind === 'manga'
}

export function titleLength(item: TitleCandidate): string | null {
  if (item.episodes && item.episodes > 0) {
    return `${item.episodes} ${item.episodes === 1 ? 'episode' : 'episodes'}`
  }
  if (item.totalPages && item.totalPages > 0) {
    return `${item.totalPages} pages`
  }
  if (item.runtimeMinutes && item.runtimeMinutes > 0) {
    return `${item.runtimeMinutes} min`
  }
  return null
}

export function progressInfo(entry: Entry): { label: string; percent: number | null } {
  const kind = entry.title.kind
  const total = isBookKind(kind) ? entry.title.totalPages : entry.title.episodes
  if (total && total > 0) {
    const percent = Math.min(100, Math.round((entry.progress / total) * 100))
    const unit = isBookKind(kind) ? 'pages' : 'episodes'
    return { label: `${entry.progress} / ${total} ${unit}`, percent }
  }
  if (entry.status === 'completed') {
    return { label: 'Completed', percent: 100 }
  }
  if (entry.progress > 0) {
    return { label: `Progress ${entry.progress}`, percent: null }
  }
  return { label: 'Not started', percent: null }
}

export function formatScore(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  return value.toFixed(1)
}

export function mediaCount(entries: Entry[]): number {
  return new Set(entries.map((entry) => entry.title.kind)).size
}
