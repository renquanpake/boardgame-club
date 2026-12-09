import type { ReactNode } from 'react'
import { SpyBallotBox } from '@/components/WagonProps'

export function SpyScene({
  children,
  speakerBadge,
  playersList,
}: {
  children: ReactNode
  speakerBadge?: ReactNode
  playersList?: ReactNode
}) {
  return (
    <div className="game-scene scene-spy">
      <div className="scene-spy-bg" aria-hidden />
      <div className="scene-overlay" aria-hidden />
      <div className="scene-vignette" aria-hidden />
      <div className="game-scene-content">
        <div className="spy-table-space">
          {/* Speaker indicator — current speaker gets spotlight */}
          {speakerBadge && (
            <div className="spy-speaker-row">
              {speakerBadge}
            </div>
          )}

          {/* Players in observation circle */}
          {playersList && (
            <div className="spy-players-ring">
              {playersList}
            </div>
          )}

          {/* Central podium table */}
          <div className="flex-1 table-spy spy-podium p-4 space-y-3">
            <SpyBallotBox className="spy-ballot-prop" />
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
