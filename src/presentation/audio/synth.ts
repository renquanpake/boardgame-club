export interface CueSpec {
  wave: OscillatorType
  freq: number
  freqEnd?: number
  durMs: number
  gain: number
  attackMs?: number
  noiseAmount?: number
  noiseHz?: number
  detuneCents?: number
  vibratoHz?: number
}

export interface BedSpec {
  wave: OscillatorType
  freq: number
  gain: number
  detuneCents?: number
  lfoHz?: number
  lfoDepth?: number
}

export interface SoundBackend {
  unlock(): Promise<void>
  playCue(spec: CueSpec, whenMs?: number): void
  startBed(spec: BedSpec): void
  stopBed(): void
  setMuted(muted: boolean): void
  setBedGain(gainDb: number, rampMs: number): void
  dispose(): void
}

type Ctx = AudioContext & { webkitAudioContext?: never }

function createContext(): Ctx | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  return new Ctor() as Ctx
}

export class ProceduralSynthBackend implements SoundBackend {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private bedGain: GainNode | null = null
  private bedNodes: Array<OscillatorNode | GainNode> = []
  private noiseBuffer: AudioBuffer | null = null
  private muted = false
  private disposed = false

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null
    if (this.ctx) return this.ctx
    const ctx = createContext()
    if (!ctx) return null
    this.ctx = ctx
    const master = ctx.createGain()
    master.gain.value = this.muted ? 0 : 1
    master.connect(ctx.destination)
    this.master = master
    return ctx
  }

  private ensureNoise(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer
    const length = Math.floor(ctx.sampleRate * 0.5)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 0x2f6e2b1
    for (let i = 0; i < length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      data[i] = (seed / 0x3fffffff) - 1
    }
    this.noiseBuffer = buffer
    return buffer
  }

  async unlock(): Promise<void> {
    const ctx = this.ensureContext()
    if (!ctx) return
    if (ctx.state === 'suspended') await ctx.resume()
  }

  playCue(spec: CueSpec, whenMs = 0): void {
    const ctx = this.ensureContext()
    if (!ctx || !this.master || this.muted) return
    const t0 = ctx.currentTime + whenMs / 1000
    const attack = (spec.attackMs ?? 8) / 1000
    const dur = Math.max(spec.durMs, 20) / 1000

    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.exponentialRampToValueAtTime(Math.max(spec.gain, 0.0002), t0 + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    env.connect(this.master)

    const osc = ctx.createOscillator()
    osc.type = spec.wave
    osc.frequency.setValueAtTime(spec.freq, t0)
    if (spec.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(spec.freqEnd, 1), t0 + dur)
    }
    if (spec.detuneCents) osc.detune.setValueAtTime(spec.detuneCents, t0)
    if (spec.vibratoHz) {
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = spec.vibratoHz
      lfoGain.gain.value = Math.max(spec.freq * 0.02, 1)
      lfo.connect(lfoGain)
      lfoGain.connect(osc.frequency)
      lfo.start(t0)
      lfo.stop(t0 + dur)
    }
    osc.connect(env)
    osc.start(t0)
    osc.stop(t0 + dur + 0.02)

    if (spec.noiseAmount && spec.noiseAmount > 0) {
      const src = ctx.createBufferSource()
      src.buffer = this.ensureNoise(ctx)
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = spec.noiseHz ?? 1200
      filter.Q.value = 0.9
      const noiseGain = ctx.createGain()
      const noiseDur = Math.min(dur, 0.35)
      noiseGain.gain.setValueAtTime(spec.noiseAmount, t0)
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + noiseDur)
      src.connect(filter)
      filter.connect(noiseGain)
      noiseGain.connect(this.master)
      src.start(t0)
      src.stop(t0 + noiseDur + 0.02)
    }
  }

  startBed(spec: BedSpec): void {
    const ctx = this.ensureContext()
    if (!ctx || !this.master) return
    this.stopBed()
    const bed = ctx.createGain()
    bed.gain.value = 0.0001
    bed.connect(this.master)
    this.bedGain = bed

    const osc = ctx.createOscillator()
    osc.type = spec.wave
    osc.frequency.value = spec.freq
    if (spec.detuneCents) osc.detune.setValueAtTime(spec.detuneCents, ctx.currentTime)
    const oscGain = ctx.createGain()
    oscGain.gain.value = spec.gain
    osc.connect(oscGain)
    oscGain.connect(bed)
    osc.start()

    this.bedNodes.push(osc, oscGain)

    if (spec.lfoHz) {
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = spec.lfoHz
      lfoGain.gain.value = spec.lfoDepth ?? 0.02
      lfo.connect(lfoGain)
      lfoGain.connect(oscGain.gain)
      lfo.start()
      this.bedNodes.push(lfo, lfoGain)
    }
  }

  stopBed(): void {
    for (const node of this.bedNodes) {
      try {
        if ('stop' in node && typeof node.stop === 'function') node.stop()
        node.disconnect()
      } catch {
        /* node already stopped */
      }
    }
    this.bedNodes = []
    if (this.bedGain) {
      try { this.bedGain.disconnect() } catch { /* already detached */ }
      this.bedGain = null
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    const ctx = this.ctx
    if (!ctx || !this.master) return
    this.master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02)
  }

  setBedGain(gainDb: number, rampMs: number): void {
    const ctx = this.ctx
    if (!ctx || !this.bedGain) return
    const linear = Math.pow(10, gainDb / 20)
    this.bedGain.gain.setTargetAtTime(Math.max(linear, 0.0001), ctx.currentTime, Math.max(rampMs, 1) / 3000)
  }

  dispose(): void {
    this.stopBed()
    if (this.ctx) void this.ctx.close()
    this.ctx = null
    this.master = null
    this.noiseBuffer = null
    this.disposed = true
  }
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20)
}