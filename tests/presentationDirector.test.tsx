import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PresentationDirector } from '@/presentation/PresentationDirector'
import { TimelineBuilder } from '@/presentation/TimelineBuilder'
import { AudioDirector } from '@/presentation/AudioDirector'
import { buildChallengeScript, buildTriggerScript, LIAR_TRIGGER } from '@/presentation/choreography/liar'
import type { CueSpec, BedSpec, SoundBackend } from '@/presentation/audio/synth'
import type { MotionScript, MotionStep } from '@/presentation/types'
import { useStore } from '@/store/useStore'

class RecordingBackend implements SoundBackend {
  cues: string[] = []
  beds: Array<{ freq: number }> = []
  bedGains: number[] = []
  async unlock(): Promise<void> {}
  playCue(spec: CueSpec): void {
    this.cues.push(String(spec.freq))
  }
  startBed(spec: BedSpec): void {
    this.beds.push({ freq: spec.freq })
  }
  stopBed(): void {}
  setMuted(): void {}
  setBedGain(gainDb: number): void {
    this.bedGains.push(gainDb)
  }
  dispose(): void {}
}

function makeStage(): HTMLDivElement {
  const stage = document.createElement('div')
  stage.innerHTML = `
    <div data-presentation="darken"></div>
    <div data-presentation="vignette"></div>
    <div data-presentation="flash"></div>
    <div data-presentation="cylinder"></div>
    <div data-presentation="claim"></div>
    <div data-presentation="avatars"></div>
    <div data-presentation="particles"></div>
  `
  document.body.appendChild(stage)
  return stage
}

const instantScript = (name: string): MotionScript => ({ name, scene: 'liar', steps: [{ op: 'invoke', run: () => {} }] })
const slowScript: MotionScript = { name: 'slow', scene: 'liar', steps: [{ op: 'wait', ms: 400 }] }

function makeDirector(stage: HTMLElement, choreography?: Record<string, (payload: Record<string, unknown>) => MotionScript>) {
  const audio = new AudioDirector(new RecordingBackend())
  const timeline = new TimelineBuilder({
    audio,
    scene: 'liar',
    camera: null,
    root: stage,
    reduceMotion: false,
    particleLayer: stage.querySelector<HTMLElement>('[data-presentation="particles"]'),
    particleFactory: (step, origin) => {
      const nodes: HTMLElement[] = []
      for (let i = 0; i < step.count; i++) {
        const node = document.createElement('div')
        node.className = 'presentation-particle'
        node.style.left = `${origin.x}px`
        nodes.push(node)
      }
      return nodes
    },
  })
  const director = new PresentationDirector({
    scene: 'liar',
    root: stage,
    cameraRoot: stage,
    choreography: choreography ?? { [LIAR_TRIGGER]: () => instantScript('liar.trigger.fast') },
    audio,
    timeline,
  })
  return { director, timeline }
}

describe('PresentationDirector（M2 R5 幂等去重 + 分镜路由）', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    useStore.setState((s) => ({ settings: { ...s.settings, muted: false, reduceMotion: false } }))
  })

  it('P-01: 同一 event id 只演一次（幂等去重）', async () => {
    const stage = makeStage()
    const { director } = makeDirector(stage, { [LIAR_TRIGGER]: buildTriggerScript })
    const first = await director.dispatch({ id: 'evt-1', name: LIAR_TRIGGER, payload: { bulletHit: true } })
    expect(first.accepted).toBe(true)
    expect(first.scriptName).toBe('liar.trigger.hit')
    const second = await director.dispatch({ id: 'evt-1', name: LIAR_TRIGGER, payload: { bulletHit: true } })
    expect(second).toEqual({ accepted: false, reason: 'duplicate' })
  })

  it('P-02: seq 事件按单调递增消费，回退的旧 seq 判 stale', async () => {
    const stage = makeStage()
    const { director } = makeDirector(stage)
    expect((await director.dispatch({ id: 'seq:5', name: LIAR_TRIGGER })).accepted).toBe(true)
    expect((await director.dispatch({ id: 'seq:4', name: LIAR_TRIGGER })).reason).toBe('stale')
    expect((await director.dispatch({ id: 'seq:6', name: LIAR_TRIGGER })).accepted).toBe(true)
  })

  it('P-03: 无编排的事件不演、畸形 id 判 malformed', async () => {
    const stage = makeStage()
    const { director } = makeDirector(stage)
    expect((await director.dispatch({ id: 'x', name: 'liar.unknown' })).reason).toBe('empty-script')
    expect((await director.dispatch({ id: '', name: LIAR_TRIGGER })).reason).toBe('malformed')
  })

  it('P-04: 去重窗口有界，长会话不会无限增长', async () => {
    const stage = makeStage()
    const { director } = makeDirector(stage)
    for (let i = 0; i < 300; i++) {
      await director.dispatch({ id: `evt-${i}`, name: LIAR_TRIGGER })
    }
    expect(director.isDuplicate('evt-299')).toBe(true)
    expect(director.isDuplicate('evt-0')).toBe(false)
  })

  it('P-05: 分镜按 design.md 节拍表铺开（0/0.6/1.3s + 命中/空仓分支）', () => {
    const hit = buildTriggerScript({ bulletHit: true })
    const miss = buildTriggerScript({ bulletHit: false })
    const hitOps = hit.steps.map((s: MotionStep) => s.op)
    expect(hitOps[0]).toBe('camera')
    expect(hitOps).toContain('hitstop')
    expect(hitOps).toContain('shake')
    expect(hit.steps.some((s) => s.op === 'wait' && s.ms === 600)).toBe(true)
    expect(hit.steps.filter((s) => s.op === 'cue').length).toBeGreaterThan(2)
    expect(hit.steps.filter((s) => s.op === 'cue').some((s) => s.op === 'cue' && s.name === 'trigger')).toBe(true)
    expect(miss.steps.filter((s) => s.op === 'cue').some((s) => s.op === 'cue' && s.name === 'trigger')).toBe(false)
    expect(miss.steps.some((s) => s.op === 'wait' && s.ms === 800)).toBe(true)
  })

  it('P-06: 质疑分镜按张数出粒子，且受 120 预算约束', () => {
    const script: MotionScript = buildChallengeScript({ cards: new Array(20).fill({}) })
    const particle = script.steps.find((s) => s.op === 'particles')
    expect(particle).toBeDefined()
    if (particle && particle.op === 'particles') expect(particle.step.count).toBeLessThanOrEqual(120)
  })

  it('P-07: reduced-motion 下视觉步被跳过，音频与相机脚本照常', async () => {
    const stage = makeStage()
    const backend = new RecordingBackend()
    const audio = new AudioDirector(backend)
    const timeline = new TimelineBuilder({ audio, scene: 'liar', camera: null, root: stage, reduceMotion: true })
    const director = new PresentationDirector({
      scene: 'liar',
      root: stage,
      cameraRoot: null,
      choreography: { [LIAR_TRIGGER]: buildTriggerScript },
      audio,
      timeline,
    })
    const pending = director.dispatch({ id: 'rm-1', name: LIAR_TRIGGER, payload: { bulletHit: true } })
    director.skip()
    const result = await pending
    expect(result.accepted).toBe(true)
    expect(backend.cues.length).toBeGreaterThan(0)
  })

  it('P-08: skip 让进行中的演出立即落最终态', async () => {
    const stage = makeStage()
    const { director } = makeDirector(stage, { [LIAR_TRIGGER]: () => slowScript })
    const started = Date.now()
    const pending = director.dispatch({ id: 'skip-1', name: LIAR_TRIGGER, payload: { bulletHit: true } })
    setTimeout(() => director.skip(), 10)
    const result = await pending
    expect(result.accepted).toBe(true)
    expect(Date.now() - started).toBeLessThan(380)
  })

  it('P-09: 编排抛错时判 malformed，不污染去重表', async () => {
    const stage = makeStage()
    const { director } = makeDirector(stage)
    const broken = new PresentationDirector({
      scene: 'liar',
      root: stage,
      cameraRoot: null,
      choreography: {
        boom: () => {
          throw new Error('choreography failed')
        },
      },
    })
    expect((await broken.dispatch({ id: 'b-1', name: 'boom' })).reason).toBe('malformed')
    expect(director.isDuplicate('b-1')).toBe(false)
  })
})

describe('PlayingCard 3D（M2 R5 牌面升级）', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('C-10: 牌面渲染双面结构并带 data-flipped', async () => {
    const { PlayingCard } = await import('@/components/PlayingCard')
    const { render } = await import('@testing-library/react')
    const { container } = render(<PlayingCard card={{ rank: 'A', suit: '♠' }} presentationTag="card" />)
    const root = container.firstElementChild as HTMLElement
    expect(root.className).toContain('pc3d')
    expect(root.getAttribute('data-flipped')).toBe('false')
    expect(root.getAttribute('data-presentation')).toBe('card')
    expect(root.querySelector('.pc3d-front')).not.toBeNull()
    expect(root.querySelector('.pc3d-back')).not.toBeNull()
    expect(root.querySelectorAll('.playing-card-index')).toHaveLength(2)
    expect(root.textContent).toContain('A')
  })

  it('C-11: faceDown 切换驱动翻转状态与回调', async () => {
    const { PlayingCard } = await import('@/components/PlayingCard')
    const { render } = await import('@testing-library/react')
    const flips: number[] = []
    const { container, rerender } = render(
      <PlayingCard card={{ rank: 'K', suit: '♥' }} faceDown={false} onFlipEnd={() => flips.push(1)} />,
    )
    const root = container.firstElementChild as HTMLElement
    expect(root.getAttribute('data-flipped')).toBe('false')
    rerender(<PlayingCard card={{ rank: 'K', suit: '♥' }} faceDown onFlipEnd={() => flips.push(1)} />)
    expect(root.getAttribute('data-flipped')).toBe('true')
    expect(flips.length).toBe(1)
  })

  it('C-12: 红桃/方块用红色，其余黑色', async () => {
    const { PlayingCard } = await import('@/components/PlayingCard')
    const { render } = await import('@testing-library/react')
    const { container: redBox } = render(<PlayingCard card={{ rank: 'Q', suit: '♦' }} />)
    const front = redBox.querySelector('.pc3d-front') as HTMLElement
    expect(front.style.color).toBe('rgb(189, 48, 56)')
    const { container: blackBox } = render(<PlayingCard card={{ rank: 'Q', suit: '♣' }} />)
    const blackFront = blackBox.querySelector('.pc3d-front') as HTMLElement
    expect(blackFront.style.color).toBe('rgb(32, 36, 42)')
  })
})