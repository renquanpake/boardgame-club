import type { ReactNode } from 'react'

export function AvalonScene({
  children,
  leaderBadge,
  playersAround,
}: {
  children: ReactNode
  leaderBadge?: ReactNode
  playersAround?: ReactNode
}) {
  return (
    <div className="game-scene scene-avalon">
      <div className="scene-avalon-bg" aria-hidden />
      <div className="scene-overlay" aria-hidden />
      <div className="scene-vignette" aria-hidden />
      <div className="game-scene-content">
        <div className="avalon-table-space">
          {/* Leader badge — crown moves along seats */}
          {leaderBadge && (
            <div className="avalon-leader-row">
              <img className="avalon-crown-prop" src="/assets/boardgame/props/avalon-crown-v1.webp" alt="" />
              {leaderBadge}
            </div>
          )}

          {/* Players around the round stone table */}
          {playersAround && (
            <div className="avalon-players-ring">
              {playersAround}
            </div>
          )}

          {/* Round stone table — central ritual area */}
          <div className="flex-1 table-avalon avalon-ritual-area flex flex-col items-center justify-center p-5 relative">
            <img className="avalon-envelope-prop" src="/assets/boardgame/props/avalon-envelope-v1.webp" alt="" />
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
