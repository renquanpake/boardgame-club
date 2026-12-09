import type { ReactNode } from 'react'
import { LandlordPlaque } from '@/components/WagonProps'

export function DouScene({
  children,
  leftOpponent,
  rightOpponent,
  leftName,
  rightName,
  leftCount,
  rightCount,
  isLandlord,
  landlordName,
  showBottomCards,
}: {
  children: ReactNode
  leftOpponent?: ReactNode
  rightOpponent?: ReactNode
  leftName?: string
  rightName?: string
  leftCount?: number
  rightCount?: number
  isLandlord?: boolean
  landlordName?: string
  showBottomCards?: boolean
}) {
  return (
    <div className="game-scene scene-dou">
      <div className="scene-dou-bg" aria-hidden />
      <div className="scene-overlay" aria-hidden />
      <div className="scene-vignette" aria-hidden />
      <div className="game-scene-content">
        {/* ponytail: spatial layout — opponents flank the table, landlord badge centered above */}
        <div className="dou-table-space">
          {/* Top bar: left opponent · bottom cards · right opponent */}
          <div className="dou-opponents-row">
            <div className="game-seat dou-seat dou-seat-left">
              {leftOpponent ?? (
                <div className="dou-seat-inner">
                  <div className="dou-seat-avatar" aria-hidden>
                    {leftName?.[0] ?? '?'}
                  </div>
                  <div className="dou-seat-info">
                    <p className="dou-seat-name">{leftName ?? '等待中'}</p>
                    {leftCount !== undefined && <p className="dou-seat-count">{leftCount}张</p>}
                  </div>
                  {/* Card back stack */}
                  {leftCount !== undefined && leftCount > 0 && (
                    <div className="dou-opp-cards" aria-hidden>
                      {Array.from({ length: Math.min(leftCount, 4) }, (_, i) => (
                        <div key={i} className="card-back-mini" style={{ marginLeft: i === 0 ? 0 : -10 }} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {showBottomCards && (
              <div className="dou-bottom-cards">
                <div className="card-back" />
                <div className="card-back" />
                <div className="card-back" />
              </div>
            )}

            <div className="game-seat dou-seat dou-seat-right">
              {rightOpponent ?? (
                <div className="dou-seat-inner dou-seat-inner-right">
                  {rightCount !== undefined && rightCount > 0 && (
                    <div className="dou-opp-cards" aria-hidden>
                      {Array.from({ length: Math.min(rightCount, 4) }, (_, i) => (
                        <div key={i} className="card-back-mini" style={{ marginRight: i === 0 ? 0 : -10 }} />
                      ))}
                    </div>
                  )}
                  <div className="dou-seat-info dou-seat-info-right">
                    <p className="dou-seat-name">{rightName ?? '等待中'}</p>
                    {rightCount !== undefined && <p className="dou-seat-count">{rightCount}张</p>}
                  </div>
                  <div className="dou-seat-avatar" aria-hidden>
                    {rightName?.[0] ?? '?'}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Landlord indicator — wooden plaque with warm lamp glow */}
          {isLandlord && landlordName && (
            <div className="dou-landlord-badge">
              <div className="dou-landlord-prop">
                <LandlordPlaque />
                <span>地主 · {landlordName}</span>
              </div>
              <div className="dou-landlord-lamp" aria-hidden />
            </div>
          )}

          {/* Central play area — green felt table */}
          <div className="flex-1 table-dou dou-play-surface p-4 space-y-3">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
