import { useState } from 'react'
import type { WorkCandidate } from './contract'
import { initials, isBookKind, kindLabel } from './format'

type CoverWork = Pick<WorkCandidate, 'title' | 'posterUrl' | 'kind'>

type CoverProps = {
  work: CoverWork
  size?: 'card' | 'result' | 'mini'
}

export function Cover({ work, size = 'card' }: CoverProps) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const book = isBookKind(work.kind)
  const base = size === 'result' ? 'res-cover' : size === 'mini' ? 'mini-cover' : 'cover'
  const showImage = Boolean(work.posterUrl) && !failed

  return (
    <div className={`${base}${book ? ' is-book' : ''}`}>
      {showImage ? (
        <img
          src={work.posterUrl ?? undefined}
          alt=""
          loading="lazy"
          className={loaded ? 'is-loaded' : undefined}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="cover-fallback" aria-hidden="true">
          {initials(work.title)}
        </span>
      )}
      {size !== 'mini' && <span className="kind">{kindLabel(work.kind)}</span>}
    </div>
  )
}
