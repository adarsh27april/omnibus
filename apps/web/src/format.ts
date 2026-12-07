import type { Entry, EntryStatus, WorkCandidate, WorkKind } from './contract'

export const STATUS_LABELS: Record<EntryStatus, string> = {
  planned: 'Planned',
  watching: 'Watching',
  reading: 'Reading',
  completed: 'Completed',
  on_hold: 'On hold',
  dropped: 'Dropped',
}

export const KIND_LABELS: Record<WorkKind, string> = {
  movie: 'Film',
  series: 'Series',
  anime: 'Anime',
  book: 'Book',
  manga: 'Manga',
}

export const KIND_OPTIONS: WorkKind[] = ['movie', 'series', 'anime', 'book', 'manga']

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


const COUNTRY_LABELS: Record<string, string> = {
  us: 'US',
  gb: 'UK',
  jp: 'Japan',
  kr: 'Korea',
  cn: 'China',
  tw: 'Taiwan',
  hk: 'Hong Kong',
  in: 'India',
  fr: 'France',
  de: 'Germany',
  es: 'Spain',
  it: 'Italy',
  ca: 'Canada',
  au: 'Australia',
  nz: 'New Zealand',
  br: 'Brazil',
  mx: 'Mexico',
  ar: 'Argentina',
  tr: 'Türkiye',
  th: 'Thailand',
  ru: 'Russia',
  se: 'Sweden',
  no: 'Norway',
  dk: 'Denmark',
  nl: 'Netherlands',
  ie: 'Ireland',
  za: 'South Africa',
}

export function kindLabel(kind: string): string {
  return KIND_LABELS[kind as WorkKind] ?? kind
}

export function statusLabel(status: EntryStatus): string {
  return STATUS_LABELS[status]
}

export function countryLabel(code: string | null | undefined): string {
  if (!code) return ''
  return COUNTRY_LABELS[code.toLowerCase()] ?? code.toUpperCase()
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

export function isBookKind(kind: WorkKind): boolean {
  return kind === 'book' || kind === 'manga'
}

export function workLength(work: WorkCandidate): string | null {
  if (work.episodes && work.episodes > 0) {
    return `${work.episodes} ${work.episodes === 1 ? 'episode' : 'episodes'}`
  }
  if (work.totalPages && work.totalPages > 0) {
    return `${work.totalPages} pages`
  }
  if (work.runtimeMinutes && work.runtimeMinutes > 0) {
    return `${work.runtimeMinutes} min`
  }
  return null
}

export function progressInfo(entry: Entry): { label: string; percent: number | null } {
  const kind = entry.work.kind
  const total = isBookKind(kind) ? entry.work.totalPages : entry.work.episodes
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
  return new Set(entries.map((entry) => entry.work.kind)).size
}
