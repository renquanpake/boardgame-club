import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import '@/presentation/playingCard.css'

export interface PlayingCardProps {
  card: Record<string, unknown>
  selected?: boolean
  small?: boolean
  faceDown?: boolean
  paperVariant?: 'linen' | 'felt' | 'oak'
  presentationTag?: string
  onFlipEnd?: () => void
}

export function PlayingCard({
  card,
  selected = false,
  small = false,
  faceDown = false,
  paperVariant = 'linen',
  presentationTag,
  onFlipEnd,
}: PlayingCardProps) {
  const [flipped, setFlipped] = useState(faceDown)
  const lastFaceDown = useRef(faceDown)

  useEffect(() => {
    if (lastFaceDown.current === faceDown) return
    lastFaceDown.current = faceDown
    setFlipped(faceDown)
    if (onFlipEnd) onFlipEnd()
  }, [faceDown, onFlipEnd])

  const rank = String(card.rank ?? card.value ?? '?')
  const suit = String(card.suit ?? '')
  const red = suit === '♥' || suit === '♦' || suit === 'hearts' || suit === 'diamonds'
  const faceColor: CSSProperties = { color: red ? '#bd3038' : '#20242a' }

  const classes = [
    'playing-card',
    'pc3d',
    small ? 'playing-card-small' : '',
    selected ? 'playing-card-selected' : '',
    `pc3d-paper-${paperVariant}`,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={classes}
      data-presentation={presentationTag}
      data-flipped={flipped ? 'true' : 'false'}
      style={{ ['--pc3d-rotate' as string]: flipped ? '180deg' : '0deg' }}
    >
      <div className="pc3d-inner">
        <div className="pc3d-face pc3d-front" style={faceColor}>
          <span className="playing-card-index">
            {rank}
            <small>{suit}</small>
          </span>
          <span className="playing-card-suit">{suit || '♠'}</span>
          <span className="playing-card-index playing-card-index-bottom">
            {rank}
            <small>{suit}</small>
          </span>
        </div>
        <div className="pc3d-face pc3d-back" aria-hidden />
      </div>
    </div>
  )
}