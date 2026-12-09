import type { DispatchResult, MotionScript, PresentationEvent } from './types'
import { TimelineBuilder } from './TimelineBuilder'
import { AudioDirector } from './AudioDirector'
import { CameraRig } from './CameraRig'
import { LIAR_CHOREOGRAPHY } from './choreography/liar'
import { readPrefs, subscribePrefs } from './prefs'

export type ChoreographyBuilder = (payload: Record<string, unknown>) => MotionScript | null

export interface DirectorOptions {
  scene: string
  root: HTMLElement | Document
  cameraRoot?: HTMLElement | null
  particleLayer?: HTMLElement | null
  choreography: Record<string, ChoreographyBuilder>
  audio?: AudioDirector
  timeline?: TimelineBuilder
  dedupeWindow?: number
}

export class PresentationDirector {
  readonly scene: string
  private opts: DirectorOptions
  private timeline: TimelineBuilder
  private audio: AudioDirector
  private camera: CameraRig | null
  private seenIds: string[] = []
  private seenSet = new Set<string>()
  private dedupeWindow: number
  private lastSeq = -1
  private unsubscribe: (() => void) | null = null
  private playing: Promise<{ played: boolean; skippedVisualSteps: number; durationMs: number }> | null = null

  constructor(options: DirectorOptions) {
    this.opts = options
    this.scene = options.scene
    this.dedupeWindow = options.dedupeWindow ?? 256
    this.audio = options.audio ?? new AudioDirector()
    this.camera = options.cameraRoot ? new CameraRig(options.cameraRoot) : null
    this.timeline =
      options.timeline ??
      new TimelineBuilder({
        audio: this.audio,
        scene: options.scene,
        camera: this.camera,
        root: options.root,
        reduceMotion: readPrefs().reduceMotion,
        particleLayer: options.particleLayer ?? null,
      })
    this.audio.setScene(options.scene)
  }

  attach(): void {
    this.audio.attach()
    if (this.unsubscribe) return
    this.unsubscribe = subscribePrefs((prefs) => {
      this.timeline.setReduceMotion(prefs.reduceMotion)
      this.audio.setMuted(prefs.muted)
    })
  }

  detach(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    this.audio.detach()
  }

  setScene(scene: string): void {
    if (scene === this.scene) return
    this.audio.setScene(scene)
  }

  isDuplicate(id: string): boolean {
    return this.seenSet.has(id)
  }

  private remember(id: string): void {
    this.seenSet.add(id)
    this.seenIds.push(id)
    while (this.seenIds.length > this.dedupeWindow) {
      const dropped = this.seenIds.shift()
      if (dropped !== undefined) this.seenSet.delete(dropped)
    }
  }

  async dispatch(evt: PresentationEvent): Promise<DispatchResult> {
    if (!evt || typeof evt.id !== 'string' || evt.id.length === 0) {
      return { accepted: false, reason: 'malformed' }
    }
    if (evt.id.startsWith('seq:')) {
      const seq = Number(evt.id.slice(4))
      if (Number.isFinite(seq)) {
        if (seq <= this.lastSeq) return { accepted: false, reason: 'stale' }
        this.lastSeq = seq
      }
    }
    if (this.isDuplicate(evt.id)) return { accepted: false, reason: 'duplicate' }

    const builder = this.opts.choreography[evt.name]
    if (!builder) return { accepted: false, reason: 'empty-script' }

    let script: MotionScript | null
    try {
      script = builder(evt.payload ?? {})
    } catch {
      return { accepted: false, reason: 'malformed' }
    }
    if (!script || script.steps.length === 0) return { accepted: false, reason: 'empty-script' }

    this.remember(evt.id)
    this.playing = this.timeline.play(script)
    await this.playing
    return { accepted: true, scriptName: script.name, stepCount: script.steps.length }
  }

  skip(): void {
    this.timeline.skip()
  }

  unlockAudio(): Promise<void> {
    return this.audio.unlock()
  }

  getAudio(): AudioDirector {
    return this.audio
  }

  getCamera(): CameraRig | null {
    return this.camera
  }

  isPlaying(): boolean {
    return this.playing !== null
  }

  dispose(): void {
    this.detach()
    this.audio.dispose()
    this.seenIds = []
    this.seenSet.clear()
  }
}

export function createDirector(options: Omit<DirectorOptions, 'choreography'> & { choreography?: Record<string, ChoreographyBuilder> }): PresentationDirector {
  return new PresentationDirector({
    ...options,
    choreography: options.choreography ?? LIAR_CHOREOGRAPHY,
  })
}