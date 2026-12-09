import { describe, expect, it, vi } from 'vitest'
import { AudioDirector } from '@/presentation/AudioDirector'
import { SCENE_SOUNDS } from '@/presentation/audio/cues'
import type { BedSpec, CueSpec, SoundBackend } from '@/presentation/audio/synth'
import { CAMERA_BASE, CameraRig, cssVarsFor, focusTransformFor, shakeOffsetsFor } from '@/presentation/CameraRig'
import { useStore } from '@/store/useStore'

class FakeBackend implements SoundBackend {
  cues: Array<{ spec: CueSpec; whenMs: number }> = []
  beds: BedSpec[] = []
  bedGains: Array<{ db: number; rampMs: number }> = []
  mutedFlags: boolean[] = []
  unlocked = 0
  disposed = 0

  async unlock(): Promise<void> {
    this.unlocked += 1
  }

  playCue(spec: CueSpec, whenMs = 0): void {
    this.cues.push({ spec, whenMs })
  }

  startBed(spec: BedSpec): void {
    this.beds.push(spec)
  }

  stopBed(): void {
    this.beds = []
  }

  setMuted(muted: boolean): void {
    this.mutedFlags.push(muted)
  }

  setBedGain(gainDb: number, rampMs: number): void {
    this.bedGains.push({ db: gainDb, rampMs })
  }

  dispose(): void {
    this.disposed += 1
  }
}

describe('演出基建：音频（M2 R5）', () => {
  it('A-01: 五款游戏各有独立音床与动作音，互不复用同一套音色', () => {
    const scenes = Object.keys(SCENE_SOUNDS)
    expect(scenes.sort()).toEqual(['avalon', 'dou', 'liar', 'spy', 'uno'])
    const bedFreqs = scenes.map((s) => SCENE_SOUNDS[s].bed.freq)
    expect(new Set(bedFreqs).size).toBe(scenes.length)
    for (const scene of scenes) {
      expect(Object.keys(SCENE_SOUNDS[scene].cues).length).toBeGreaterThanOrEqual(5)
    }
    const waves = scenes.map((s) => SCENE_SOUNDS[s].bed.wave)
    expect(new Set(waves).size).toBeGreaterThan(2)
  })

  it('A-02: cue 只响应当前场景存在的名字', () => {
    const backend = new FakeBackend()
    const audio = new AudioDirector(backend)
    expect(audio.cue('dou', 'play')).toBe(true)
    expect(audio.cue('dou', 'trigger')).toBe(false)
    expect(audio.cue('nobody', 'play')).toBe(false)
    expect(backend.cues).toHaveLength(1)
  })

  it('A-03: 静音后 cue 静默但状态一致', () => {
    const backend = new FakeBackend()
    const audio = new AudioDirector(backend)
    audio.setMuted(true)
    expect(audio.isMuted()).toBe(true)
    expect(audio.cue('liar', 'trigger')).toBe(false)
    expect(backend.cues).toHaveLength(0)
    expect(backend.mutedFlags).toContain(true)
  })

  it('A-04: 场景切换起对应音床，离开停音床', () => {
    const backend = new FakeBackend()
    const audio = new AudioDirector(backend)
    audio.setScene('uno')
    expect(backend.beds).toHaveLength(1)
    expect(backend.beds[0].freq).toBe(SCENE_SOUNDS.uno.bed.freq)
    audio.setScene('liar')
    expect(backend.beds[1].freq).toBe(SCENE_SOUNDS.liar.bed.freq)
    audio.setScene(null)
    expect(backend.beds).toHaveLength(0)
  })

  it('A-05: Signature cue 触发音床 duck -12dB 并在窗口后恢复', () => {
    vi.useFakeTimers()
    const backend = new FakeBackend()
    const audio = new AudioDirector(backend)
    audio.setScene('avalon')
    audio.cue('avalon', 'assassinate', { duckBed: true })
    expect(backend.bedGains[0]).toEqual({ db: -12, rampMs: 50 })
    vi.advanceTimersByTime(1300)
    expect(backend.bedGains.some((g) => g.db === 0 && g.rampMs === 400)).toBe(true)
    vi.useRealTimers()
  })

  it('A-06: cueOnce 同一 token 只触发一次', () => {
    const backend = new FakeBackend()
    const audio = new AudioDirector(backend)
    expect(audio.cueOnce('spy', 'reveal', 'evt-7')).toBe(true)
    expect(audio.cueOnce('spy', 'reveal', 'evt-7')).toBe(false)
    expect(audio.cueOnce('spy', 'reveal', 'evt-8')).toBe(true)
    expect(backend.cues).toHaveLength(2)
  })

  it('A-07: 偏好里的静音开关驱动 AudioDirector', () => {
    useStore.setState((s) => ({ settings: { ...s.settings, muted: true } }))
    const backend = new FakeBackend()
    const audio = new AudioDirector(backend)
    audio.attach()
    expect(audio.isMuted()).toBe(true)
    useStore.setState((s) => ({ settings: { ...s.settings, muted: false } }))
    expect(audio.isMuted()).toBe(false)
    audio.detach()
  })
})

describe('演出基建：相机（M2 R5）', () => {
  it('C-01: 基准相机 perspective 1200px', () => {
    expect(CAMERA_BASE.perspective).toBe(1200)
    const vars = cssVarsFor(CAMERA_BASE)
    expect(vars['--cam-perspective']).toBe('1200px')
    expect(vars['--cam-scale']).toBe('1')
  })

  it('C-02: focus 把目标中心对齐到画面中心并轻微推近', () => {
    const t = focusTransformFor({ left: 900, top: 100, width: 100, height: 140 }, { left: 0, top: 0, width: 1000, height: 800 }, 1)
    expect(t.x).toBeCloseTo(-450, 5)
    expect(t.y).toBeCloseTo(230, 5)
    expect(t.scale).toBeGreaterThan(1)
  })

  it('C-03: 屏震随机方向 + 衰减', () => {
    const first = shakeOffsetsFor('ultimate', 0, 300, () => 0)
    const late = shakeOffsetsFor('ultimate', 290, 300, () => 0)
    expect(Math.abs(first.x)).toBeCloseTo(4, 5)
    expect(Math.abs(late.x)).toBeLessThan(Math.abs(first.x))
    expect(Math.abs(late.y)).toBeCloseTo(Math.abs(first.y) * 0.6, 5)
  })

  it('C-04: CameraRig 把状态写进 CSS 变量', () => {
    const el = document.createElement('div')
    document.body.appendChild(el)
    const rig = new CameraRig(el)
    rig.push(240)
    expect(el.style.getPropertyValue('--cam-z')).toBe('-240px')
    expect(el.style.getPropertyValue('--cam-scale')).toBe('1.1')
    rig.tilt(6, -8)
    expect(el.style.getPropertyValue('--cam-rotate-x')).toBe('6deg')
    rig.reset()
    expect(el.style.getPropertyValue('--cam-z')).toBe('0px')
    expect(rig.get().rotateY).toBe(0)
    el.remove()
  })
})