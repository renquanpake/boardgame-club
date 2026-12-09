import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { LiarScene } from '@/games/LiarScene'
import { PlayingCard } from '@/components/PlayingCard'
import { createDirector, type PresentationDirector } from '@/presentation/PresentationDirector'
import { LIAR_CHALLENGE, LIAR_CHOREOGRAPHY, LIAR_TRIGGER } from '@/presentation/choreography/liar'
import { createParticleFactory } from '@/presentation/particles'

declare global {
  interface Window {
    __presentationProbe?: {
      dispatch: (name: string, payload?: Record<string, unknown>) => Promise<unknown>
      playHit: () => Promise<unknown>
      playMiss: () => Promise<unknown>
      skip: () => void
    }
  }
}

/**
 * 演出性能探针（仅开发构建可用）：无账号/房间依赖地挂载舞台，
 * 供 tests/e2e/presentation-gates.spec.ts 实测投影跟随、粒子预算与帧率。
 */
export function PresentationProbe() {
  const { game } = useParams<{ game: string }>()
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null)
  const directorRef = useRef<PresentationDirector | null>(null)
  const seq = useRef(0)

  const director = useMemo(() => {
    if (!stageEl || game !== 'liar') return null
    const created = createDirector({
      scene: 'liar',
      root: stageEl,
      cameraRoot: stageEl,
      particleLayer: stageEl.querySelector<HTMLElement>('[data-presentation="particles"]'),
      choreography: LIAR_CHOREOGRAPHY,
      timeline: undefined,
    })
    directorRef.current = created
    return created
  }, [stageEl, game])

  useEffect(() => {
    return () => {
      directorRef.current?.dispose()
      directorRef.current = null
    }
  }, [])

  const dispatch = useCallback(
    async (name: string, payload: Record<string, unknown> = {}) => {
      if (!director) return { accepted: false, reason: 'no-director' }
      seq.current += 1
      return await director.dispatch({ id: `seq:${seq.current}`, name, payload })
    },
    [director],
  )

  useEffect(() => {
    if (!director) return
    const layer = stageEl?.querySelector<HTMLElement>('[data-presentation="particles"]') ?? null
    if (!layer) return
    window.__presentationProbe = {
      dispatch,
      playHit: () => dispatch(LIAR_TRIGGER, { bulletHit: true, cards: new Array(5).fill({}) }),
      playMiss: () => dispatch(LIAR_TRIGGER, { bulletHit: false }),
      skip: () => director.skip(),
    }
    const params = new URLSearchParams(window.location.search)
    if (params.get('auto') === 'hit') void window.__presentationProbe.playHit()
    if (params.get('auto') === 'miss') void window.__presentationProbe.playMiss()
    if (params.get('auto') === 'challenge') void dispatch(LIAR_CHALLENGE, { cards: new Array(8).fill({}) })
    void layer
    return () => {
      delete window.__presentationProbe
    }
  }, [director, dispatch, stageEl])

  if (!import.meta.env.DEV) return <Navigate to="/" replace />
  if (game !== 'liar') return <div className="p-6 text-club-parchment">探针仅支持 liar 场景</div>

  return (
    <LiarScene
      registerStage={setStageEl}
      onStageClick={() => directorRef.current?.skip()}
      playersBar={
        <div className="flex gap-3">
          {['p0', 'p1', 'p2'].map((id) => (
            <div key={id} className="rounded px-2 py-1 text-xs text-club-parchment">
              {id}
            </div>
          ))}
        </div>
      }
      claimArea={<div className="text-sm text-club-parchment">声明 K</div>}
      revolverDisplay={<div className="text-xs text-club-parchment">弹巢 6</div>}
    >
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((rank) => (
          <PlayingCard key={rank} card={{ rank: String(rank), suit: '♠' }} presentationTag="card" />
        ))}
      </div>
    </LiarScene>
  )
}

export function probeParticleFactory() {
  return createParticleFactory()
}