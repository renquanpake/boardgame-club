import type { BedSpec, CueSpec } from './synth'

export interface SceneSounds {
  bed: BedSpec
  cues: Record<string, CueSpec>
}

export const SCENE_SOUNDS: Record<string, SceneSounds> = {
  liar: {
    bed: { wave: 'sine', freq: 62, gain: 0.05, detuneCents: 8, lfoHz: 0.18, lfoDepth: 0.02 },
    cues: {
      flip: { wave: 'sine', freq: 420, freqEnd: 300, durMs: 60, gain: 0.28, noiseAmount: 0.12, noiseHz: 1800 },
      rattle: { wave: 'triangle', freq: 180, durMs: 260, gain: 0.24, vibratoHz: 22, noiseAmount: 0.18, noiseHz: 2400 },
      trigger: { wave: 'sawtooth', freq: 160, freqEnd: 48, durMs: 420, gain: 0.5, noiseAmount: 0.35, noiseHz: 700 },
      challenge: { wave: 'square', freq: 520, freqEnd: 780, durMs: 180, gain: 0.26 },
      lie: { wave: 'sawtooth', freq: 340, freqEnd: 160, durMs: 260, gain: 0.3, noiseAmount: 0.08, noiseHz: 1200 },
      pass: { wave: 'sine', freq: 300, durMs: 70, gain: 0.22 },
    },
  },
  dou: {
    bed: { wave: 'square', freq: 110, gain: 0.03, lfoHz: 0.5, lfoDepth: 0.01 },
    cues: {
      play: { wave: 'triangle', freq: 660, durMs: 70, gain: 0.26, noiseAmount: 0.1, noiseHz: 900 },
      bomb: { wave: 'sawtooth', freq: 120, freqEnd: 40, durMs: 500, gain: 0.55, noiseAmount: 0.4, noiseHz: 500 },
      landlordStamp: { wave: 'sine', freq: 180, freqEnd: 90, durMs: 240, gain: 0.45, noiseAmount: 0.2, noiseHz: 300 },
      win: { wave: 'square', freq: 660, freqEnd: 880, durMs: 200, gain: 0.3 },
      spring: { wave: 'sine', freq: 1200, freqEnd: 1800, durMs: 300, gain: 0.25, vibratoHz: 30 },
    },
  },
  uno: {
    bed: { wave: 'triangle', freq: 196, gain: 0.04, lfoHz: 0.8, lfoDepth: 0.015 },
    cues: {
      play: { wave: 'square', freq: 880, durMs: 45, gain: 0.24, noiseAmount: 0.06, noiseHz: 3000 },
      draw: { wave: 'sawtooth', freq: 240, freqEnd: 320, durMs: 80, gain: 0.2, noiseAmount: 0.1, noiseHz: 1600 },
      colorBurst: { wave: 'square', freq: 520, freqEnd: 1040, durMs: 260, gain: 0.3 },
      reverse: { wave: 'square', freq: 700, durMs: 200, gain: 0.24, vibratoHz: 18 },
      chain: { wave: 'square', freq: 660, freqEnd: 990, durMs: 120, gain: 0.24 },
    },
  },
  avalon: {
    bed: { wave: 'sine', freq: 87, gain: 0.05, lfoHz: 0.12, lfoDepth: 0.025 },
    cues: {
      vote: { wave: 'sine', freq: 440, durMs: 500, gain: 0.3, detuneCents: 6, noiseAmount: 0.05, noiseHz: 2400 },
      missionPass: { wave: 'sine', freq: 392, durMs: 700, gain: 0.26, detuneCents: -8 },
      missionFail: { wave: 'sawtooth', freq: 180, freqEnd: 90, durMs: 400, gain: 0.3 },
      assassinate: { wave: 'square', freq: 1800, freqEnd: 600, durMs: 260, gain: 0.35, noiseAmount: 0.3, noiseHz: 4000 },
      win: { wave: 'sine', freq: 523, durMs: 900, gain: 0.3, detuneCents: 4 },
    },
  },
  spy: {
    bed: { wave: 'triangle', freq: 147, gain: 0.04, lfoHz: 1.4, lfoDepth: 0.02 },
    cues: {
      describe: { wave: 'square', freq: 1046, durMs: 60, gain: 0.2 },
      vote: { wave: 'triangle', freq: 300, durMs: 300, gain: 0.22, noiseAmount: 0.22, noiseHz: 500 },
      reveal: { wave: 'sine', freq: 90, freqEnd: 55, durMs: 300, gain: 0.5, noiseAmount: 0.3, noiseHz: 400 },
      voteOut: { wave: 'triangle', freq: 200, freqEnd: 120, durMs: 180, gain: 0.3 },
      undercoverHit: { wave: 'sawtooth', freq: 70, freqEnd: 40, durMs: 600, gain: 0.55, noiseAmount: 0.45, noiseHz: 300 },
    },
  },
}

export function cuesForScene(scene: string): Record<string, CueSpec> {
  return SCENE_SOUNDS[scene]?.cues ?? {}
}

export function bedForScene(scene: string): BedSpec | null {
  return SCENE_SOUNDS[scene]?.bed ?? null
}