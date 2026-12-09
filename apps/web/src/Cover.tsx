import { useState } from 'react'
import type { TitleCandidate } from './contract'
import { initials, isBookKind, kindLabel } from './format'

type CoverTitle = Pick<TitleCandidate, 'title' | 'posterUrl' | 'kind'>

type CoverProps = {
  title: CoverTitle
  size?: 'card' | 'result' | 'mini'
}

export function Cover({ title: item, size = 'card' }: CoverProps) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const book = isBookKind(item.kind)
  const base = size === 'result' ? 'res-cover' : size === 'mini' ? 'mini-cover' : 'cover'
  const showImage = Boolean(item.posterUrl) && !failed

  return (
    <div className={`${base}${book ? ' is-book' : ''}`}>
      {showImage ? (
        <img
          src={item.posterUrl ?? undefined}
          alt=""
          loading="lazy"
          className={loaded ? 'is-loaded' : undefined}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="cover-fallback" aria-hidden="true">
          {initials(item.title)}
        </span>
      )}
      {size !== 'mini' && <span className="kind">{kindLabel(item.kind)}</span>}
    </div>
  )
}
