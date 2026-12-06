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
