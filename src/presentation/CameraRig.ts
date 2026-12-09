import { EASING, SHAKE_AMPLITUDE_PX, shakeDurationFor, type ShakeTier } from './juice'
import type { CameraOptions, CameraTransform } from './types'

export interface CameraState extends CameraTransform {
  perspective: number
  scale: number
  brightness: number
  blurPx: number
}

export const CAMERA_BASE: CameraState = {
  x: 0,
  y: 0,
  z: 0,
  rotateX: 0,
  rotateY: 0,
  perspective: 1200,
  scale: 1,
  brightness: 1,
  blurPx: 0,
}

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

export function cssVarsFor(state: CameraState): Record<string, string> {
  return {
    '--cam-perspective': `${state.perspective}px`,
    '--cam-x': `${state.x}px`,
    '--cam-y': `${state.y}px`,
    '--cam-z': `${state.z}px`,
    '--cam-rotate-x': `${state.rotateX}deg`,
    '--cam-rotate-y': `${state.rotateY}deg`,
    '--cam-scale': `${state.scale}`,
    '--cam-brightness': `${state.brightness}`,
    '--cam-blur': `${state.blurPx}px`,
  }
}

export function focusTransformFor(target: Rect, root: Rect, strength = 1): Partial<CameraState> {
  const clamped = Math.max(0, Math.min(1.5, strength))
  const centerX = target.left + target.width / 2
  const centerY = target.top + target.height / 2
  const rootCenterX = root.left + root.width / 2
  const rootCenterY = root.top + root.height / 2
  return {
    x: (rootCenterX - centerX) * clamped,
    y: (rootCenterY - centerY) * clamped,
    scale: 1 + 0.06 * clamped,
    blurPx: Math.max(0, root.width / 400) * clamped,
  }
}

export function pushTransformFor(distancePx: number): Partial<CameraState> {
  return { z: -Math.abs(distancePx), scale: 1 + Math.abs(distancePx) / 2400 }
}

export function pullTransformFor(): Partial<CameraState> {
  return { z: 0, scale: 1 }
}

export function tiltTransformFor(rotateXDeg: number, rotateYDeg: number): Partial<CameraState> {
  return { rotateX: rotateXDeg, rotateY: rotateYDeg }
}

export function shakeOffsetsFor(
  tier: ShakeTier,
  elapsedMs: number,
  durationMs: number,
  rand: () => number = Math.random,
): { x: number; y: number; rotateZ: number } {
  const amplitude = SHAKE_AMPLITUDE_PX[tier]
  const duration = Math.max(durationMs, 1)
  const progress = Math.max(0, Math.min(1, elapsedMs / duration))
  const decay = 1 - progress
  const angle = rand() * Math.PI * 2
  const radial = amplitude * decay * decay
  return {
    x: Math.cos(angle) * radial,
    y: Math.sin(angle) * radial * 0.6,
    rotateZ: ((rand() - 0.5) * 2 * amplitude * decay) / 4,
  }
}

export function shakePlanFor(tier: ShakeTier, durationRatio = 0.5): { durationMs: number; amplitudePx: number } {
  return { durationMs: shakeDurationFor(tier, durationRatio), amplitudePx: SHAKE_AMPLITUDE_PX[tier] }
}

export class CameraRig {
  private state: CameraState
  private readonly root: HTMLElement

  constructor(root: HTMLElement, base: CameraState = CAMERA_BASE) {
    this.root = root
    this.state = { ...base }
    this.apply({})
  }

  get(): CameraState {
    return { ...this.state }
  }

  apply(partial: Partial<CameraState>): CameraState {
    this.state = { ...this.state, ...partial }
    const vars = cssVarsFor(this.state)
    for (const [key, value] of Object.entries(vars)) this.root.style.setProperty(key, value)
    return this.get()
  }

  focusRect(target: Rect, options: CameraOptions = {}): CameraState {
    const rect = this.root.getBoundingClientRect()
    const width = rect.width || this.root.clientWidth || 1
    const height = rect.height || this.root.clientHeight || 1
    const strength = options.strength ?? 1
    return this.apply({
      ...focusTransformFor(target, { left: 0, top: 0, width, height }, strength),
      brightness: 1 - 0.12 * Math.max(0, Math.min(1, strength)),
    })
  }

  push(distancePx: number): CameraState {
    return this.apply(pushTransformFor(distancePx))
  }

  pull(): CameraState {
    return this.apply(pullTransformFor())
  }

  tilt(rotateXDeg: number, rotateYDeg: number): CameraState {
    return this.apply(tiltTransformFor(rotateXDeg, rotateYDeg))
  }

  shakeOffsets(tier: ShakeTier, elapsedMs: number, durationMs: number, rand?: () => number) {
    return shakeOffsetsFor(tier, elapsedMs, durationMs, rand)
  }

  reset(): CameraState {
    return this.apply({ ...CAMERA_BASE })
  }

  static ease(): string {
    return EASING.camera
  }
}