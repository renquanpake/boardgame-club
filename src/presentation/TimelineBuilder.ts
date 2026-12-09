import { gsap } from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { Flip } from 'gsap/Flip'
import type { CameraOptions, MotionScript, MotionStep, ParticleStep } from './types'
import {
  DEAL,
  EASING,
  HOVER,
  PARTICLE_BUDGET,
  clampParticleCount,
  hitstopFor,
} from './juice'
import { CameraRig, shakePlanFor } from './CameraRig'
import { AudioDirector } from './AudioDirector'
import { vibrate } from './haptics'

export interface TimelineDeps {
  audio: AudioDirector
  scene: string
  camera: CameraRig | null
  root: Document | HTMLElement
  reduceMotion: boolean
  particleLayer?: HTMLElement | null
  particleFactory?: (step: ParticleStep, origin: { x: number; y: number }) => HTMLElement[] | null
}

export interface PlayResult {
  played: boolean
  skippedVisualSteps: number
  durationMs: number
}

let easesRegistered = false

export function registerEases(): void {
  if (easesRegistered) return
  gsap.registerPlugin(CustomEase, Flip)
  if (!CustomEase.get('clubHit')) {
    CustomEase.create('clubHit', '0.2, 0.9, 0.1, 1')
  }
  if (!CustomEase.get('cameraEase')) {
    CustomEase.create('cameraEase', '0.65, 0, 0.35, 1')
  }
  easesRegistered = true
}

const VISUAL_OPS = new Set(['shake', 'animate', 'fly', 'flip', 'particles', 'camera'])

export class TimelineBuilder {
  private deps: TimelineDeps
  private activeGroups = 0
  private active: gsap.core.Timeline | null = null

  constructor(deps: TimelineDeps) {
    this.deps = deps
    registerEases()
  }

  setReduceMotion(reduceMotion: boolean): void {
    this.deps = { ...this.deps, reduceMotion }
  }

  skip(): void {
    if (!this.active) return
    this.active.progress(1)
  }

  private resolveTarget(selector: string): Element | null {
    const scope = this.deps.root
    if (!selector) return null
    if ((scope as HTMLElement).matches?.(selector)) return scope as Element
    if (typeof (scope as Document).querySelector !== 'function') return null
    return (scope as Document).querySelector(selector)
  }

  private emitParticles(step: ParticleStep): void {
    const count = clampParticleCount(step.count)
    if (count <= 0) return
    if (this.activeGroups >= PARTICLE_BUDGET.groupsOnScreenMax) return
    const layer = this.deps.particleLayer
    if (!layer || !this.deps.particleFactory) return
    const origin = step.origin ?? { x: 0, y: 0 }
    const nodes = this.deps.particleFactory({ ...step, count }, origin)
    if (!nodes || nodes.length === 0) return
    this.activeGroups += 1
    for (const node of nodes) layer.appendChild(node)
    gsap.to(nodes, {
      opacity: 0,
      scale: 0.4,
      duration: (step.durationMs ?? 700) / 1000,
      ease: EASING.resolve,
      stagger: { each: 0.012, from: 'random' },
      onComplete: () => {
        for (const node of nodes) node.remove()
        this.activeGroups = Math.max(0, this.activeGroups - 1)
      },
    })
  }

  private runStep(step: MotionStep, tl: gsap.core.Timeline): boolean {
    const reduce = this.deps.reduceMotion
    switch (step.op) {
      case 'hitstop': {
        const ms = step.ms ?? hitstopFor('resolve')
        tl.to({}, { duration: ms / 1000 })
        return true
      }
      case 'shake': {
        if (reduce) return false
        const plan = shakePlanFor(step.tier, step.durationRatio ?? 0.5)
        const target = this.deps.root as HTMLElement
        tl.to(target, {
          keyframes: [
            { x: plan.amplitudePx, duration: plan.durationMs / 2000 },
            { x: -plan.amplitudePx, duration: plan.durationMs / 2000 },
            { x: 0, duration: plan.durationMs / 2000, ease: 'power2.out' },
          ],
          ease: 'none',
        })
        return true
      }
      case 'haptic': {
        vibrate(step.pattern, !reduce)
        return true
      }
      case 'cue': {
        this.deps.audio.cue(this.deps.scene, step.name, { duckBed: step.duckBed })
        return true
      }
      case 'camera': {
        if (reduce || !this.deps.camera) return false
        this.applyCamera(step.step.action, step.step.target, step.step.options ?? {})
        return true
      }
      case 'animate': {
        if (reduce) return false
        const el = this.resolveTarget(step.target.selector)
        if (!el) return false
        tl.fromTo(
          el,
          { ...(step.target.from ?? {}), transformOrigin: 'center center' },
          {
            ...(step.target.to ?? {}),
            duration: (step.target.durationMs ?? 220) / 1000,
            ease: step.target.ease ?? EASING.play,
            stagger: (step.target.staggerMs ?? 0) / 1000,
            overwrite: 'auto',
          },
        )
        return true
      }
      case 'fly': {
        if (reduce) return false
        const el = this.resolveTarget(step.target.selector)
        if (!el) return false
        const to = step.target.to ?? {}
        tl.fromTo(
          el,
          { x: 0, y: step.arcY ?? DEAL.arcY, rotation: step.spinDeg ?? DEAL.spinDeg, opacity: 1, transformOrigin: 'center center' },
          {
            ...to,
            x: Number(to.x ?? 0),
            y: Number(to.y ?? 0),
            duration: (step.target.durationMs ?? 320) / 1000,
            ease: step.target.ease ?? EASING.play,
            overwrite: 'auto',
          },
        )
        return true
      }
      case 'flip': {
        if (reduce) return false
        const el = this.resolveTarget(step.target)
        if (!el) return false
        tl.to(el, {
          rotateY: step.faceDown === false ? 0 : 180,
          duration: (step.durationMs ?? HOVER.durationMs) / 1000,
          ease: 'power2.inOut',
          transformOrigin: 'center center',
        })
        return true
      }
      case 'reflow': {
        if (reduce) return false
        const els = step.selectors
          .map((selector) => this.resolveTarget(selector))
          .filter((el): el is Element => Boolean(el))
        if (els.length === 0) return false
        const state = Flip.getState(els)
        tl.add(() => {
          Flip.from(state, { duration: (step.durationMs ?? 320) / 1000, ease: EASING.play, absolute: true })
        })
        return true
      }
      case 'particles': {
        if (reduce) return false
        this.emitParticles(step.step)
        return true
      }
      case 'wait': {
        tl.to({}, { duration: Math.max(step.ms, 0) / 1000 })
        return true
      }
      case 'invoke': {
        tl.add(() => step.run())
        return true
      }
      default:
        return false
    }
  }

  private applyCamera(action: string, target: string | undefined, options: CameraOptions): void {
    const camera = this.deps.camera
    if (!camera) return
    if (action === 'reset') {
      camera.reset()
      return
    }
    if (action === 'push') {
      camera.push(options.amplitude ?? 160)
      return
    }
    if (action === 'pull') {
      camera.pull()
      return
    }
    if (action === 'tilt') {
      camera.tilt(options.amplitude ?? 6, options.strength ?? 10)
      return
    }
    if (action === 'shake') {
      const plan = shakePlanFor('ultimate', 0.5)
      camera.apply({ x: plan.amplitudePx })
      return
    }
    if (action === 'focus') {
      const el = target ? this.resolveTarget(target) : null
      if (!el) return
      camera.focusRect((el as HTMLElement).getBoundingClientRect(), { strength: options.strength ?? 1 })
    }
  }

  play(script: MotionScript): Promise<PlayResult> {
    if (!script || script.steps.length === 0) return Promise.resolve({ played: false, skippedVisualSteps: 0, durationMs: 0 })
    const tl = gsap.timeline()
    this.active = tl
    let skipped = 0
    for (const step of script.steps) {
      const visual = VISUAL_OPS.has(step.op)
      if (this.deps.reduceMotion && visual) {
        skipped += 1
        continue
      }
      this.runStep(step, tl)
    }
    return new Promise<PlayResult>((resolve) => {
      const settle = () => {
        if (this.active === tl) this.active = null
        resolve({ played: true, skippedVisualSteps: skipped, durationMs: tl.duration() * 1000 })
      }
      tl.eventCallback('onComplete', settle)
      if (tl.duration() === 0) {
        tl.eventCallback('onComplete', null)
        settle()
      }
    })
  }
}

export { DEAL, HOVER }