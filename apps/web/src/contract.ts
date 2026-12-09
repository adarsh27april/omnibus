/**
 * The web app's view of the HTTP contract.
 *
 * Type-only: the browser bundle has no runtime dependency on the API. The
 * authoritative shapes live in `apps/api/src/shared` (Zod, validated on input)
 * and in `docs/product-specs/openapi.yaml`. Keep this file in step with them.
 */

export type TitleKind = 'movie' | 'series' | 'anime' | 'book' | 'manga'

export const ENTRY_STATUSES = [
  'planned',
  'watching',
  'reading',
  'completed',
  'on_hold',
  'dropped',
] as const

export type EntryStatus = (typeof ENTRY_STATUSES)[number]

export type User = {
  id: string
  email: string
  displayName?: string | null
  avatarUrl?: string | null
  emailVerifiedAt?: string | null
  createdAt: string
}

/** The normalised shape every search source returns. */
export type TitleCandidate = {
  id?: string | null
  source: string
  externalId: string
  kind: TitleKind
  title: string
  originalTitle?: string | null
  year?: number | null
  posterUrl?: string | null
  overview?: string | null
  originalLanguage?: string | null
  countries: string[]
  genres: string[]
  platforms: string[]
  runtimeMinutes?: number | null
  episodes?: number | null
  totalPages?: number | null
  externalRating?: number | null
  popularity?: number | null
}

/** A stored title: a candidate plus its database identity. */
export type Title = TitleCandidate & {
  id: string
  backdropUrl?: string | null
  updatedAt: string
}

export type Entry = {
  id: string
  title: Title
  status: EntryStatus
  progress: number
  rating: number | null
  notes: string | null
  isFavorite: boolean
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type SourceStatus = 'ok' | 'timeout' | 'error' | 'rate_limited' | 'disabled'

export type SourceReport = {
  id: string
  status: SourceStatus
  count: number
  error?: string | null
}

export type SearchResponse = {
  query: string
  page: number
  limit: number
  total: number | null
  partial: boolean
  tookMs: number
  sources: SourceReport[]
  results: TitleCandidate[]
}
