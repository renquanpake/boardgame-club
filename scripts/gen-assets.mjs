#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outRoot = path.join(root, 'public/assets/generated')
const sampleRate = 22050
const bedRate = 16000
let activeRate = sampleRate

function writeWav(filePath, samples, rate = activeRate) {
  const dataSize = samples.length * 2
  const buffer = Buffer.alloc(44 + dataSize)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(rate, 24)
  buffer.writeUInt32LE(rate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataSize, 40)
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2)
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, buffer)
}

function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0xffffffff
  }
}

function envelope(t, durMs, attackRatio = 0.01, releaseRatio = 0.6) {
  const total = durMs / 1000
  const attack = Math.max(total * attackRatio, 0.001)
  const releaseStart = total - total * releaseRatio
  if (t < attack) return t / attack
  if (t < releaseStart) return 1
  return Math.max(0, 1 - (t - releaseStart) / Math.max(total - releaseStart, 0.001))
}

function tone({ freq, freqEnd, durMs, gain = 0.6, wave = 'sine', attackRatio = 0.01, releaseRatio = 0.6, detune = 0, delay = 0 }) {
  const pitch = Math.pow(2, detune / 1200)
  const count = Math.floor((delay / 1000) * sampleRate) + Math.floor((durMs / 1000) * sampleRate)
  const out = new Float32Array(count)
  const start = Math.floor((delay / 1000) * sampleRate)
  let phase = 0
  for (let i = 0; i < count; i++) {
    const t = i / sampleRate
    const progress = i / count
    const f = (freqEnd === undefined ? freq : freq + (freqEnd - freq) * progress) * pitch
    phase += (2 * Math.PI * f) / activeRate
    let s
    if (wave === 'square') s = Math.sign(Math.sin(phase))
    else if (wave === 'saw') s = 2 * (phase / (2 * Math.PI) % 1) - 1
    else if (wave === 'triangle') s = 2 * Math.abs(2 * (phase / (2 * Math.PI) % 1) - 1) - 1
    else s = Math.sin(phase)
    out[start + i] = s * gain * envelope(t, durMs, attackRatio, releaseRatio)
  }
  return out
}

function noise({ durMs, gain = 0.5, lowpass = 0.35, seed = 7, attackRatio = 0.002, releaseRatio = 0.9 }) {
  const count = Math.floor((durMs / 1000) * activeRate)
  const rand = seededRandom(seed)
  const out = new Float32Array(count)
  let last = 0
  for (let i = 0; i < count; i++) {
    const t = i / sampleRate
    const white = rand() * 2 - 1
    last = last + lowpass * (white - last)
    out[i] = last * gain * envelope(t, durMs, attackRatio, releaseRatio)
  }
  return out
}

function mix(...layers) {
  const length = Math.max(...layers.map((l) => l.length))
  const out = new Float32Array(length)
  for (const layer of layers) {
    for (let i = 0; i < layer.length; i++) out[i] += layer[i]
  }
  const peak = Math.max(...out.map(Math.abs), 0.001)
  if (peak > 0.98) {
    for (let i = 0; i < out.length; i++) out[i] = (out[i] / peak) * 0.98
  }
  return out
}

function heartbeat({ bpm = 70, durMs = 4000 }) {
  const beatMs = 60000 / bpm
  const count = Math.floor((durMs / 1000) * activeRate)
  const out = new Float32Array(count)
  for (let t = 0; t < durMs; t += beatMs) {
    const thump = tone({ freq: 62, freqEnd: 44, durMs: 170, gain: 0.7, releaseRatio: 0.85 })
    const offset = Math.floor((t / 1000) * activeRate)
    for (let i = 0; i < thump.length; i++) {
      if (offset + i < count) out[offset + i] += thump[i]
    }
  }
  return out
}

const AUDIO_SPECS = {
  liar: {
    heartbeat: () => heartbeat({ bpm: 70, durMs: 4000 }),
    cylinderRattle: () => mix(noise({ durMs: 620, gain: 0.42, lowpass: 0.5, seed: 21 }), tone({ freq: 190, freqEnd: 150, durMs: 520, wave: 'triangle', gain: 0.3 })),
    gunshot: () => mix(noise({ durMs: 420, gain: 0.75, lowpass: 0.72, seed: 33 }), tone({ freq: 170, freqEnd: 42, durMs: 380, wave: 'saw', gain: 0.55 }), tone({ freq: 2400, freqEnd: 900, durMs: 180, wave: 'square', gain: 0.14 })),
    dryClick: () => mix(noise({ durMs: 90, gain: 0.5, lowpass: 0.8, seed: 44 }), tone({ freq: 900, freqEnd: 500, durMs: 70, wave: 'square', gain: 0.2 })),
  },
  dou: {
    cardSlap: () => mix(noise({ durMs: 130, gain: 0.5, lowpass: 0.55, seed: 12 }), tone({ freq: 620, freqEnd: 380, durMs: 110, wave: 'triangle', gain: 0.35 })),
    bombBoom: () => mix(tone({ freq: 130, freqEnd: 38, durMs: 700, wave: 'saw', gain: 0.6 }), noise({ durMs: 520, gain: 0.5, lowpass: 0.62, seed: 5 })),
    gong: () => mix(tone({ freq: 196, durMs: 1400, wave: 'sine', gain: 0.5, releaseRatio: 0.85 }), tone({ freq: 294, durMs: 1200, wave: 'sine', gain: 0.22, detune: 4 })),
    landlordStamp: () => mix(tone({ freq: 170, freqEnd: 78, durMs: 320, wave: 'sine', gain: 0.65 }), noise({ durMs: 200, gain: 0.35, lowpass: 0.3, seed: 9 })),
  },
  uno: {
    plasticClick: () => mix(tone({ freq: 920, freqEnd: 640, durMs: 60, wave: 'square', gain: 0.34 }), noise({ durMs: 50, gain: 0.22, lowpass: 0.85, seed: 3 })),
    drawCard: () => mix(noise({ durMs: 180, gain: 0.34, lowpass: 0.62, seed: 17 }), tone({ freq: 240, freqEnd: 330, durMs: 150, wave: 'saw', gain: 0.18 })),
    colorBurst: () => mix(tone({ freq: 520, freqEnd: 1080, durMs: 340, wave: 'square', gain: 0.3 }), tone({ freq: 780, durMs: 420, wave: 'sine', gain: 0.18, delay: 60 })),
    reverseChirp: () => tone({ freq: 660, freqEnd: 520, durMs: 260, wave: 'triangle', gain: 0.34, releaseRatio: 0.4 }),
  },
  avalon: {
    bell: () => mix(tone({ freq: 440, durMs: 1100, wave: 'sine', gain: 0.42, releaseRatio: 0.88 }), tone({ freq: 1320, durMs: 620, wave: 'sine', gain: 0.12 })),
    choirSwell: () => mix(tone({ freq: 392, durMs: 1600, wave: 'sine', gain: 0.34, attackRatio: 0.28, releaseRatio: 0.5 }), tone({ freq: 523, durMs: 1500, wave: 'sine', gain: 0.2, attackRatio: 0.34, releaseRatio: 0.5 })),
    bladeSting: () => mix(tone({ freq: 1900, freqEnd: 620, durMs: 300, wave: 'square', gain: 0.3 }), noise({ durMs: 260, gain: 0.34, lowpass: 0.9, seed: 27 })),
    missionFail: () => tone({ freq: 190, freqEnd: 84, durMs: 620, wave: 'saw', gain: 0.42, releaseRatio: 0.7 }),
  },
  spy: {
    drumHit: () => mix(tone({ freq: 96, freqEnd: 52, durMs: 380, wave: 'sine', gain: 0.7 }), noise({ durMs: 220, gain: 0.32, lowpass: 0.4, seed: 31 })),
    crowdRoll: () => noise({ durMs: 1400, gain: 0.3, lowpass: 0.28, seed: 41, attackRatio: 0.2, releaseRatio: 0.4 }),
    revealSting: () => mix(tone({ freq: 330, freqEnd: 990, durMs: 620, wave: 'triangle', gain: 0.4 }), tone({ freq: 660, durMs: 500, wave: 'sine', gain: 0.2, attackRatio: 0.1 })),
    undercoverHit: () => mix(tone({ freq: 74, freqEnd: 38, durMs: 820, wave: 'saw', gain: 0.7 }), noise({ durMs: 520, gain: 0.5, lowpass: 0.5, seed: 53 })),
  },
}

const BED_CUES = new Set(['heartbeat'])

const TEXTURE_SPECS = {
  liar: { base: '#2a1a12', accent: '#7a4a24', pattern: 'wood', seed: 11 },
  dou: { base: '#1d3b2a', accent: '#c8a45c', pattern: 'felt', seed: 23 },
  uno: { base: '#12283f', accent: '#e2694a', pattern: 'weave', seed: 37 },
  avalon: { base: '#20182c', accent: '#b9a4d8', pattern: 'stone', seed: 41 },
  spy: { base: '#3a1420', accent: '#e8b4b4', pattern: 'velvet', seed: 53 },
}

function textureSvg({ base, accent, pattern, seed }) {
  const rand = seededRandom(seed)
  let overlay = ''
  if (pattern === 'wood') {
    const lines = Array.from({ length: 22 }, (_, i) => {
      const y = (i / 22) * 512 + rand() * 6
      const wobble = 6 + rand() * 10
      return `<path d="M0 ${y.toFixed(1)} Q 128 ${(y + wobble).toFixed(1)} 256 ${y.toFixed(1)} T 512 ${(y - wobble).toFixed(1)}" stroke="${accent}" stroke-opacity="0.16" fill="none" stroke-width="${(0.8 + rand() * 1.6).toFixed(2)}"/>`
    }).join('')
    overlay = lines
  } else if (pattern === 'felt' || pattern === 'velvet') {
    const dots = Array.from({ length: 260 }, () => {
      const x = rand() * 512
      const y = rand() * 512
      const r = 0.6 + rand() * 1.5
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${accent}" fill-opacity="0.10"/>`
    }).join('')
    overlay = dots
  } else if (pattern === 'weave') {
    const stripes = Array.from({ length: 32 }, (_, i) => {
      const x = i * 16 + rand() * 3
      return `<rect x="${x.toFixed(1)}" y="0" width="1.6" height="512" fill="${accent}" fill-opacity="0.12"/>`
    }).join('')
    overlay = stripes
  } else {
    const blocks = Array.from({ length: 40 }, () => {
      const x = Math.floor(rand() * 8) * 64
      const y = Math.floor(rand() * 8) * 64
      return `<rect x="${x}" y="${y}" width="64" height="64" fill="${accent}" fill-opacity="${(0.03 + rand() * 0.05).toFixed(3)}"/>`
    }).join('')
    overlay = blocks
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="${seed}" result="n"/>
      <feColorMatrix in="n" type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.16"/></feComponentTransfer>
    </filter>
    <radialGradient id="vign" cx="50%" cy="46%" r="72%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.07"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.42"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="${base}"/>
  ${overlay}
  <rect width="512" height="512" filter="url(#grain)"/>
  <rect width="512" height="512" fill="url(#vign)"/>
</svg>
`
}

function cardBackSvg({ base, accent, seed }) {
  const rand = seededRandom(seed + 7)
  const lattice = Array.from({ length: 16 }, (_, row) =>
    Array.from({ length: 16 }, (_, col) => {
      const x = col * 32 + (row % 2 === 0 ? 0 : 16)
      const y = row * 32
      return `<circle cx="${x}" cy="${y}" r="${(3 + rand() * 4).toFixed(1)}" fill="${accent}" fill-opacity="0.22"/>`
    }).join(''),
  ).join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="358" viewBox="0 0 256 358">
  <defs>
    <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="${seed}"/><feComponentTransfer><feFuncA type="linear" slope="0.12"/></feComponentTransfer></filter>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.16"/>
      <stop offset="55%" stop-color="#ffffff" stop-opacity="0.02"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.28"/>
    </linearGradient>
  </defs>
  <rect width="256" height="358" rx="18" fill="${base}"/>
  <g>${lattice}</g>
  <rect x="10" y="10" width="236" height="338" rx="12" fill="none" stroke="${accent}" stroke-opacity="0.5" stroke-width="2"/>
  <rect x="20" y="20" width="216" height="318" rx="8" fill="none" stroke="${accent}" stroke-opacity="0.22"/>
  <circle cx="128" cy="179" r="34" fill="none" stroke="${accent}" stroke-opacity="0.6" stroke-width="2"/>
  <circle cx="128" cy="179" r="12" fill="${accent}" fill-opacity="0.35"/>
  <rect width="256" height="358" rx="18" fill="url(#sheen)"/>
  <rect width="256" height="358" filter="url(#paper)"/>
</svg>
`
}

function main() {
  const manifest = {
    generator: 'scripts/gen-assets.mjs',
    license: 'original-generated',
    note: '全部素材由本脚本确定性合成，禁止引入商业游戏资产',
    sampleRate,
    bedRate,
    textures: {},
    audio: {},
  }

  for (const [game, spec] of Object.entries(TEXTURE_SPECS)) {
    const tablePath = path.join(outRoot, 'textures', `${game}-table.svg`)
    fs.mkdirSync(path.dirname(tablePath), { recursive: true })
    fs.writeFileSync(tablePath, textureSvg(spec))
    const backPath = path.join(outRoot, 'textures', `${game}-card-back.svg`)
    fs.writeFileSync(backPath, cardBackSvg(spec))
    manifest.textures[game] = {
      table: `assets/generated/textures/${game}-table.svg`,
      cardBack: `assets/generated/textures/${game}-card-back.svg`,
    }
  }

  for (const [game, specs] of Object.entries(AUDIO_SPECS)) {
    manifest.audio[game] = {}
    for (const [cueName, build] of Object.entries(specs)) {
      const file = `assets/generated/audio/${game}-${cueName}.wav`
      const target = path.join(root, 'public', file)
      activeRate = BED_CUES.has(cueName) ? bedRate : sampleRate
      writeWav(target, build(), activeRate)
      manifest.audio[game][cueName] = { file, bytes: fs.statSync(target).size, sampleRate: activeRate }
    }
  }

  fs.writeFileSync(path.join(outRoot, 'ASSET-MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  const wavCount = Object.values(manifest.audio).reduce((sum, cues) => sum + Object.keys(cues).length, 0)
  console.log(`generated textures=${Object.keys(manifest.textures).length * 2} audio=${wavCount} -> public/assets/generated`)
}

main()