import { describe, expect, it } from 'vitest'
import {
  AUDIO_DUCKING,
  DEAL,
  EASING,
  HAPTICS_PATTERNS,
  PARTICLE_BUDGET,
  SHAKE_AMPLITUDE_PX,
  clampParticleCount,
  hitstopFor,
  needsBreathing,
  pitchJitterFor,
  shakeDurationFor,
  tempoScaleForCountdown,
} from '@/presentation/juice'

describe('Game Feel 参数基线（M2 R6）', () => {
  it('J-01: hitstop 落在 60±20ms', () => {
    expect(hitstopFor('resolve', 0)).toBe(60)
    expect(hitstopFor('resolve', 1)).toBe(80)
    expect(hitstopFor('resolve', -1)).toBe(40)
  })

  it('J-02: 屏震幅度按演出等级 2/4/6px', () => {
    expect(SHAKE_AMPLITUDE_PX.normal).toBe(2)
    expect(SHAKE_AMPLITUDE_PX.ultimate).toBe(4)
    expect(SHAKE_AMPLITUDE_PX.elimination).toBe(6)
    expect(shakeDurationFor('normal', 0)).toBe(200)
    expect(shakeDurationFor('normal', 1)).toBe(400)
  })

  it('J-03: haptics 节奏符合设计表', () => {
    expect(HAPTICS_PATTERNS.play).toBe(10)
    expect([...HAPTICS_PATTERNS.accuse]).toEqual([30, 20, 30])
    expect([...HAPTICS_PATTERNS.eliminate]).toEqual([60, 40, 80])
  })

  it('J-04: 粒子预算上限 120/3 组', () => {
    expect(PARTICLE_BUDGET.perSceneMax).toBe(120)
    expect(clampParticleCount(500)).toBe(120)
    expect(clampParticleCount(-3)).toBe(0)
    expect(clampParticleCount(Number.NaN)).toBe(0)
  })

  it('J-05: 发牌参数 70ms stagger、arc -40、自转 8°、pitch 0.9-1.1', () => {
    expect(DEAL.staggerMs).toBe(70)
    expect(DEAL.arcY).toBe(-40)
    expect(DEAL.spinDeg).toBe(8)
    expect(pitchJitterFor(0)).toBeCloseTo(0.9, 5)
    expect(pitchJitterFor(1)).toBeCloseTo(1.1, 5)
  })

  it('J-06: 缓动库四原语齐备', () => {
    expect(EASING.play).toBe('back.out(1.4)')
    expect(EASING.resolve).toBe('power4.in')
    expect(EASING.win).toBe('elastic.out(1, 0.5)')
    expect(EASING.camera).toBe('power3.inOut')
  })

  it('J-07: 静止超 3s 呼吸浮动，reduced-motion 全关', () => {
    expect(needsBreathing(2999, false)).toBe(false)
    expect(needsBreathing(3000, false)).toBe(true)
    expect(needsBreathing(99999, true)).toBe(false)
  })

  it('J-08: 倒计时最后 5s 音床提速', () => {
    expect(tempoScaleForCountdown(10)).toBe(1)
    expect(tempoScaleForCountdown(5)).toBe(1)
    expect(tempoScaleForCountdown(4)).toBeGreaterThan(1)
    expect(tempoScaleForCountdown(0)).toBeGreaterThan(tempoScaleForCountdown(3))
  })

  it('J-09: Signature cue 期间音床 -12dB，attack/release 50/400ms', () => {
    expect(AUDIO_DUCKING.bedGainDb).toBe(-12)
    expect(AUDIO_DUCKING.attackMs).toBe(50)
    expect(AUDIO_DUCKING.releaseMs).toBe(400)
  })
})