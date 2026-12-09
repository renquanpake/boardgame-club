import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

export interface StageLayersProps {
  children: ReactNode
  className?: string
  registerRoot?: (el: HTMLDivElement | null) => void
}

export function StageLayers({ children, className, registerRoot }: StageLayersProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const particleRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!registerRoot) return
    registerRoot(rootRef.current)
  }, [registerRoot])

  return (
    <div ref={rootRef} className={className} data-presentation-root="true">
      {children}
      <div className="presentation-layer" aria-hidden>
        <div className="presentation-dim" data-presentation="darken" />
        <div className="presentation-vignette" data-presentation="vignette" />
        <div className="presentation-flash" data-presentation="flash" />
      </div>
      <div ref={particleRef} className="presentation-particles" data-presentation="particles" aria-hidden />
    </div>
  )
}