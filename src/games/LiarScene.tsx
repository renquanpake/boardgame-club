import { useEffect, useRef, type ReactNode } from 'react'
import '@/presentation/stageLayers.css'
import { LiarCylinder } from '@/components/WagonProps'

export function LiarScene({
  children,
  revolverDisplay,
  playersBar,
  claimArea,
  registerStage,
  onStageClick,
}: {
  children: ReactNode
  revolverDisplay?: ReactNode
  playersBar?: ReactNode
  claimArea?: ReactNode
  registerStage?: (el: HTMLDivElement | null) => void
  onStageClick?: () => void
}) {
  const stageRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!registerStage) return
    registerStage(stageRef.current)
  }, [registerStage])

  return (
    <div
      className="game-scene scene-liar"
      ref={stageRef}
      data-presentation-root="true"
      onClick={onStageClick}
    >
      <div className="scene-liar-bg" aria-hidden />
      <div className="scene-overlay" aria-hidden />
      <div className="scene-vignette" aria-hidden />
      <div className="presentation-layer" aria-hidden>
        <div className="presentation-dim" data-presentation="darken" />
        <div className="presentation-vignette" data-presentation="vignette" />
        <div className="presentation-flash" data-presentation="flash" />
      </div>
      <div className="presentation-particles" data-presentation="particles" aria-hidden />
      <div className="game-scene-content">
        <div className="liar-table-space">
          {/* Players bar — leather seats around the table */}
          {playersBar && (
            <div className="liar-players-bar" data-presentation="avatars">
              {playersBar}
            </div>
          )}

          {/* Central items: claim + revolver + pile */}
          <div className="liar-center-items">
            {claimArea && (
              <div className="liar-claim-row" data-presentation="claim">
                {claimArea}
              </div>
            )}
            {revolverDisplay && (
              <div className="liar-revolver-row">
                <LiarCylinder className="liar-cylinder-prop" data-presentation="cylinder" />
                {revolverDisplay}
              </div>
            )}
          </div>

          {/* Worn tavern table */}
          <div className="flex-1 table-liar liar-play-surface p-4 space-y-3">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
