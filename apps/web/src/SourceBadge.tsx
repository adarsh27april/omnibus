/** Where a work's metadata came from, as returned by the search API. */
const SOURCE_LABELS: Record<string, string> = {
  tmdb: 'TMDB',
  anilist: 'AniList',
  openlibrary: 'Open Library',
}

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source
}

export function SourceBadge({ source }: { source: string }) {
  return (
    <span className="source-badge" title={`Metadata from ${sourceLabel(source)}`}>
      {sourceLabel(source)}
    </span>
  )
}
