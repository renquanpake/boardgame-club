import type { MotionScript, MotionStep } from '../types'
import { DEAL, EASING, SHAKE_AMPLITUDE_PX, hitstopFor } from '../juice'

export const LIAR_TRIGGER = 'liar.trigger'
export const LIAR_CHALLENGE = 'liar.challenge'
export const LIAR_CARD_FLIP = 'liar.cardFlip'
export const LIAR_PASS = 'liar.pass'

const CYLINDER = '[data-presentation="cylinder"]'
const FLASH = '[data-presentation="flash"]'
const VIGNETTE = '[data-presentation="vignette"]'
const DARKEN = '[data-presentation="darken"]'
const AVATARS = '[data-presentation="avatars"]'
const CLAIM = '[data-presentation="claim"]'

function step(steps: MotionStep[]): MotionStep[] {
  return steps
}

function fadeIn(selector: string, durationMs: number, to = 1): MotionStep {
  return { op: 'animate', target: { selector, from: { opacity: 0 }, to: { opacity: to }, durationMs } }
}

function fadeOut(selector: string, durationMs: number): MotionStep {
  return { op: 'animate', target: { selector, from: { opacity: 1 }, to: { opacity: 0 }, durationMs } }
}

/**
 * 骗子酒馆·扣扳机 分镜（design.md Signature 分镜第一节拍表，节拍时间轴 0 / 0.6 / 1.3 / 1.38s）
 */
export function buildTriggerScript(payload: Record<string, unknown>): MotionScript {
  const hit = payload.bulletHit === true
  const beats: MotionStep[] = []

  beats.push({ op: 'camera', step: { action: 'focus', target: CYLINDER, options: { strength: 1.4 } } })
  beats.push({ op: 'cue', name: 'rattle', duckBed: true })
  beats.push({ op: 'haptic', pattern: [30, 20, 30] })

  beats.push({ op: 'wait', ms: 600 })
  beats.push({
    op: 'animate',
    target: {
      selector: CYLINDER,
      from: { rotation: 0, scale: 1 },
      to: { rotation: 720, scale: 1 },
      durationMs: 700,
      ease: EASING.play,
    },
  })
  beats.push({ op: 'cue', name: 'pass' })
  beats.push({ op: 'haptic', pattern: 10 })

  beats.push({ op: 'wait', ms: 0 })
  beats.push({ op: 'hitstop', ms: hitstopFor('trigger') })
  beats.push(fadeIn(DARKEN, 120, hit ? 0.85 : 0.6))

  if (hit) {
    beats.push({ op: 'wait', ms: 60 })
    beats.push(fadeIn(FLASH, 60, 1))
    beats.push(fadeOut(FLASH, 120))
    beats.push({ op: 'cue', name: 'trigger', duckBed: true })
    beats.push({ op: 'shake', tier: 'elimination', durationRatio: 0.75 })
    beats.push(fadeIn(VIGNETTE, 200, 1))
    beats.push({
      op: 'animate',
      target: { selector: AVATARS, to: { filter: 'grayscale(1) brightness(0.7)' }, durationMs: 260, ease: 'power2.out' },
    })
    beats.push({ op: 'wait', ms: 520 })
    beats.push(fadeOut(VIGNETTE, 320))
    beats.push(fadeOut(DARKEN, 320))
    beats.push({ op: 'camera', step: { action: 'reset' } })
  } else {
    beats.push({ op: 'cue', name: 'pass' })
    beats.push({ op: 'shake', tier: 'normal', durationRatio: 0.3 })
    beats.push({ op: 'wait', ms: 800 })
    beats.push(fadeOut(DARKEN, 360))
    beats.push({ op: 'camera', step: { action: 'pull' } })
  }

  beats.push({ op: 'wait', ms: 120 })

  return { name: hit ? 'liar.trigger.hit' : 'liar.trigger.miss', scene: 'liar', steps: step(beats) }
}

export function buildChallengeScript(payload: Record<string, unknown>): MotionScript {
  const cards = Array.isArray(payload.cards) ? (payload.cards as unknown[]).length : 0
  const steps: MotionStep[] = [
    { op: 'camera', step: { action: 'focus', target: CLAIM, options: { strength: 0.8 } } },
    { op: 'cue', name: 'challenge' },
    { op: 'haptic', pattern: [30, 20, 30] },
    {
      op: 'animate',
      target: { selector: CLAIM, from: { scale: 1 }, to: { scale: 1.12 }, durationMs: 260, ease: EASING.play },
    },
    { op: 'wait', ms: 200 },
    { op: 'animate', target: { selector: CLAIM, to: { scale: 1 }, durationMs: 320, ease: 'power2.out' } },
  ]
  if (cards > 0) {
    steps.push({ op: 'particles', step: { count: Math.min(cards * 12, 96), preset: 'shards', durationMs: 620 } })
  }
  steps.push({ op: 'camera', step: { action: 'reset' } })
  return { name: 'liar.challenge', scene: 'liar', steps }
}

export function buildCardFlipScript(payload: Record<string, unknown>): MotionScript {
  const count = typeof payload.count === 'number' ? payload.count : 1
  return {
    name: 'liar.cardFlip',
    scene: 'liar',
    steps: [
      { op: 'cue', name: 'flip' },
      { op: 'haptic', pattern: 10 },
      {
        op: 'animate',
        target: {
          selector: '[data-presentation="card"]',
          from: { rotateY: 0 },
          to: { rotateY: 180 },
          durationMs: 220,
          ease: 'power2.inOut',
          staggerMs: DEAL.staggerMs,
        },
      },
      { op: 'wait', ms: 120 * Math.max(1, count) },
    ],
  }
}

export function buildPassScript(): MotionScript {
  return {
    name: LIAR_PASS,
    scene: 'liar',
    steps: [
      { op: 'cue', name: 'pass' },
      {
        op: 'animate',
        target: { selector: CLAIM, from: { opacity: 0.4, x: -12 }, to: { opacity: 1, x: 0 }, durationMs: 220, ease: EASING.play },
      },
    ],
  }
}

export const LIAR_CHOREOGRAPHY: Record<string, (payload: Record<string, unknown>) => MotionScript> = {
  [LIAR_TRIGGER]: buildTriggerScript,
  [LIAR_CHALLENGE]: buildChallengeScript,
  [LIAR_CARD_FLIP]: buildCardFlipScript,
  [LIAR_PASS]: () => buildPassScript(),
}

export const LIAR_SHAKE_AMPLITUDE = SHAKE_AMPLITUDE_PX.elimination