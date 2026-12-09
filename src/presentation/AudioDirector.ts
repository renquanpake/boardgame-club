import { AUDIO_DUCKING } from './juice'
import { bedForScene, cuesForScene } from './audio/cues'
import { ProceduralSynthBackend, type SoundBackend } from './audio/synth'
import { readPrefs, subscribePrefs } from './prefs'

export interface CueOptions {
  duckBed?: boolean
  delayMs?: number
}

export class AudioDirector {
  private backend: SoundBackend
  private scene: string | null = null
  private muted: boolean
  private unsubscribe: (() => void) | null = null
  private duckTimer: ReturnType<typeof setTimeout> | null = null
  private readonly played = new Set<string>()

  constructor(backend?: SoundBackend) {
    this.backend = backend ?? new ProceduralSynthBackend()
    this.muted = readPrefs().muted
    this.backend.setMuted(this.muted)
  }

  attach(): void {
    if (this.unsubscribe) return
    this.unsubscribe = subscribePrefs((prefs) => {
      if (prefs.muted !== this.muted) this.setMuted(prefs.muted)
    })
  }

  detach(): void {
    if (!this.unsubscribe) return
    this.unsubscribe()
    this.unsubscribe = null
  }

  async unlock(): Promise<void> {
    await this.backend.unlock()
  }

  setScene(scene: string | null): void {
    if (this.scene === scene) return
    this.scene = scene
    if (!scene) {
      this.backend.stopBed()
      return
    }
    const bed = bedForScene(scene)
    if (bed) this.backend.startBed(bed)
    else this.backend.stopBed()
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    this.backend.setMuted(muted)
  }

  isMuted(): boolean {
    return this.muted
  }

  cue(scene: string, name: string, options: CueOptions = {}): boolean {
    if (this.muted) return false
    const spec = cuesForScene(scene)[name]
    if (!spec) return false
    if (options.duckBed) this.duckBed(true)
    this.backend.playCue(spec, options.delayMs ?? 0)
    this.played.add(`${scene}:${name}`)
    return true
  }

  cueOnce(scene: string, name: string, token: string, options: CueOptions = {}): boolean {
    const key = `${scene}:${name}:${token}`
    if (this.played.has(key)) return false
    this.played.add(key)
    return this.cue(scene, name, options)
  }

  duckBed(on: boolean): void {
    if (this.duckTimer) {
      clearTimeout(this.duckTimer)
      this.duckTimer = null
    }
    this.backend.setBedGain(on ? AUDIO_DUCKING.bedGainDb : 0, on ? AUDIO_DUCKING.attackMs : AUDIO_DUCKING.releaseMs)
    if (on) {
      this.duckTimer = setTimeout(() => {
        this.duckTimer = null
        this.backend.setBedGain(0, AUDIO_DUCKING.releaseMs)
      }, 1200)
    }
  }

  dispose(): void {
    this.detach()
    if (this.duckTimer) clearTimeout(this.duckTimer)
    this.duckTimer = null
    this.backend.dispose()
  }
}

let shared: AudioDirector | null = null

export function getAudioDirector(): AudioDirector {
  if (!shared) {
    shared = new AudioDirector()
    shared.attach()
  }
  return shared
}

export function resetAudioDirector(): void {
  if (!shared) return
  shared.dispose()
  shared = null
}