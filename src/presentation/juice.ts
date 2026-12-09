/**
 * Game Feel 参数基线 —— 唯一真源，所有演出代码只允许引用本文件的常量。
 * 参数值与依据见 .monkeycode/specs/flagship-gameplay-presentation/design.md 的「Game Feel 规范」。
 */

export type ShakeTier = 'normal' | 'ultimate' | 'elimination'
export type HitstopKind = 'resolve' | 'collide' | 'trigger'

export const HITSTOP_BASE_MS = 60
export const HITSTOP_JITTER_MS = 20

export const SHAKE_AMPLITUDE_PX: Record<ShakeTier, number> = {
  normal: 2,
  ultimate: 4,
  elimination: 6,
}

export const SHAKE_DURATION_RANGE_MS = { min: 200, max: 400 } as const

export const HAPTICS_PATTERNS = {
  play: 10,
  accuse: [30, 20, 30],
  eliminate: [60, 40, 80],
} as const

export const DRAG = {
  lerp: 0.2,
  scale: 1.05,
  shadowDeepen: 0.4,
  dropZonePulseHz: 1.2,
} as const

export const DEAL = {
  staggerMs: 70,
  arcY: -40,
  spinDeg: 8,
  pitchJitter: { min: 0.9, max: 1.1 },
} as const

export const HOVER = {
  liftPx: 6,
  tiltDeg: 4,
  durationMs: 200,
  ease: 'power2.out',
} as const

export const EASING = {
  play: 'back.out(1.4)',
  resolve: 'power4.in',
  win: 'elastic.out(1, 0.5)',
  camera: 'power3.inOut',
} as const

export const PARTICLE_BUDGET = {
  perSceneMax: 120,
  groupsOnScreenMax: 3,
} as const

export const AUDIO_DUCKING = {
  bedGainDb: -12,
  attackMs: 50,
  releaseMs: 400,
} as const

export const IDLE_BREATH = {
  idleThresholdMs: 3000,
  amplitudePx: 1.5,
} as const

export const COUNTDOWN_TEMPO_RAMP_LAST_SECONDS = 5

export function hitstopFor(kind: HitstopKind, jitterSign: number = 1): number {
  const clamped = Math.max(-1, Math.min(1, jitterSign))
  return Math.round(HITSTOP_BASE_MS + HITSTOP_JITTER_MS * clamped)
}

export function shakeDurationFor(tier: ShakeTier, ratio: number): number {
  const clamped = Math.max(0, Math.min(1, ratio))
  const { min, max } = SHAKE_DURATION_RANGE_MS
  return Math.round(min + (max - min) * clamped)
}

export function clampParticleCount(count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0
  return Math.min(Math.floor(count), PARTICLE_BUDGET.perSceneMax)
}

export function pitchJitterFor(rand: number): number {
  const r = Math.max(0, Math.min(1, rand))
  const { min, max } = DEAL.pitchJitter
  return min + (max - min) * r
}

export function needsBreathing(idleMs: number, reduceMotion: boolean): boolean {
  if (reduceMotion) return false
  return idleMs >= IDLE_BREATH.idleThresholdMs
}

export function tempoScaleForCountdown(remainingSeconds: number): number {
  if (remainingSeconds > COUNTDOWN_TEMPO_RAMP_LAST_SECONDS) return 1
  const clamped = Math.max(0, Math.min(COUNTDOWN_TEMPO_RAMP_LAST_SECONDS, remainingSeconds))
  return 1 + (COUNTDOWN_TEMPO_RAMP_LAST_SECONDS - clamped) * 0.04
}