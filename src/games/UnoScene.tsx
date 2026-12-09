import type { CSSProperties, ReactNode } from 'react'
import { RotateCw } from 'lucide-react'
import { UnoColorRing } from '@/components/WagonProps'

export function UnoScene({
  children,
  topRight,
  topLeft,
  rightPlayers,
  leftPlayers,
  colorRingColor,
  direction,
}: {
  children: ReactNode
  topRight?: ReactNode
  topLeft?: ReactNode
  rightPlayers?: ReactNode
  leftPlayers?: ReactNode
  colorRingColor?: string
  direction?: 'clockwise' | 'counter-clockwise'
}) {
  return (
    <div className="game-scene scene-uno">
      <div className="scene-uno-bg" aria-hidden />
      <div className="scene-overlay" aria-hidden />
      <div className="scene-vignette" aria-hidden />
      <div className="game-scene-content">
        <div className="uno-table-space">
          {/* Top row — other players around the round table */}
          <div className="uno-top-players">
            {topLeft}
            {topRight}
          </div>

          {/* Middle row: side players + center round table */}
          <div className="uno-table-row">
            <div className="uno-side-players uno-side-left">
              {leftPlayers}
            </div>

            {/* Round table center — enlarged visual focus */}
            <div className="table-uno uno-table-center flex flex-col items-center justify-center p-5 relative">
              {/* Color ring — central disc showing current color */}
              {colorRingColor && (
                <div className="uno-color-ring" style={{ '--uno-current-color': colorRingColor } as CSSProperties} aria-label="当前颜色">
                  <UnoColorRing />
                </div>
              )}

              {/* Direction indicator */}
              {direction && (
                <div className="uno-direction text-club-parchment-dim" aria-label={`出牌方向：${direction === 'clockwise' ? '顺时针' : '逆时针'}`}>
                  <RotateCw className="w-5 h-5" style={{ transform: direction === 'clockwise' ? 'none' : 'scaleX(-1)' }} aria-hidden />
                </div>
              )}

              {children}
            </div>

            <div className="uno-side-players uno-side-right">
              {rightPlayers}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
