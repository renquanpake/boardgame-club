import type { ShakeTier } from './juice'

export interface CameraTransform {
  x: number
  y: number
  z: number
  rotateX: number
  rotateY: number
}

export interface CameraOptions {
  durationMs?: number
  amplitude?: number
  strength?: number
  ease?: string
}

export type CameraAction = 'focus' | 'push' | 'pull' | 'shake' | 'reset' | 'tilt'

export interface CameraStep {
  action: CameraAction
  target?: string
  options?: CameraOptions
}

export type ParticlePreset = 'sparks' | 'dust' | 'shards' | 'confetti' | 'glow'

export interface ParticleStep {
  count: number
  preset: ParticlePreset
  origin?: { x: number; y: number }
  durationMs?: number
}

export interface AnimateTarget {
  selector: string
  from?: Record<string, number | string>
  to?: Record<string, number | string>
  durationMs?: number
  ease?: string
  staggerMs?: number
}

export type MotionStep =
  | { op: 'hitstop'; ms?: number }
  | { op: 'shake'; tier: ShakeTier; durationRatio?: number }
  | { op: 'haptic'; pattern: number | number[] }
  | { op: 'cue'; name: string; duckBed?: boolean }
  | { op: 'camera'; step: CameraStep }
  | { op: 'animate'; target: AnimateTarget }
  | { op: 'fly'; target: AnimateTarget; arcY?: number; spinDeg?: number }
  | { op: 'flip'; target: string; faceDown?: boolean; durationMs?: number }
  | { op: 'reflow'; selectors: string[]; durationMs?: number }
  | { op: 'particles'; step: ParticleStep }
  | { op: 'wait'; ms: number }
  | { op: 'invoke'; run: () => void }

export interface MotionScript {
  name: string
  scene?: string
  steps: MotionStep[]
}

export interface PresentationPrefs {
  muted: boolean
  reduceMotion: boolean
}

export interface DispatchResult {
  accepted: boolean
  reason?: 'duplicate' | 'stale' | 'empty-script' | 'malformed'
  scriptName?: string
  stepCount?: number
}

export interface PresentationEvent {
  id: string
  name: string
  payload?: Record<string, unknown>
}