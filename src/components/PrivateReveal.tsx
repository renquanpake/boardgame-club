import { useState, useCallback, useEffect, useRef } from 'react'
import { Lock } from 'lucide-react'

/**
 * 按住查看私密信息组件
 * 松手、窗口失焦、切换标签页时立即遮盖
 */
export function PrivateReveal({
  label,
  children,
  revealText = '按住查看',
}: {
  label: string
  children: React.ReactNode
  revealText?: string
}) {
  const [revealed, setRevealed] = useState(false)
  const timerRef = useRef<number | null>(null)

  const hide = useCallback(() => {
    setRevealed(false)
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const show = useCallback(() => {
    timerRef.current = window.setTimeout(() => setRevealed(true), 200)
  }, [])

  // 窗口失焦或切换标签页时立即遮盖
  useEffect(() => {
    const handleBlur = () => hide()
    const handleVisibilityChange = () => {
      if (document.hidden) hide()
    }
    window.addEventListener('blur', handleBlur)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      window.removeEventListener('blur', handleBlur)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [hide])

  return (
    <div
      className="relative select-none"
      onMouseDown={show}
      onMouseUp={hide}
      onMouseLeave={hide}
      onTouchStart={show}
      onTouchEnd={hide}
      onTouchCancel={hide}
      role="button"
      tabIndex={0}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          setRevealed(true)
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          hide()
        }
      }}
      onFocus={() => show()}
      onBlur={() => hide()}
    >
      {revealed ? (
        <div className="parchment-panel px-4 py-3 animate-fade-in">
          {children}
        </div>
      ) : (
        <div className="rounded-lg border border-club-stone/30 bg-club-ink/60 px-4 py-3 text-center cursor-pointer hover:border-club-brass/20 transition-colors">
          <span className="text-sm text-club-parchment-dim inline-flex items-center gap-1.5">
            <Lock size={14} /> {revealText}
          </span>
        </div>
      )}
    </div>
  )
}
