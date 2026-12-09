import type { ParticleStep } from './types'
import { PARTICLE_BUDGET } from './juice'

export type ParticleFactory = (step: ParticleStep, origin: { x: number; y: number }) => HTMLElement[] | null

const PRESET_COLORS: Record<string, string> = {
  sparks: '#ffcf6b',
  shards: '#d9d2c2',
  dust: 'rgba(226,214,190,0.6)',
  confetti: '#e0b961',
  glow: 'rgba(255,236,190,0.85)',
}

export function createParticleFactory(enabled: () => boolean = () => true): ParticleFactory {
  return (step, origin) => {
    if (!enabled()) return null
    if (step.count > PARTICLE_BUDGET.perSceneMax) return null
    const nodes: HTMLElement[] = []
    for (let i = 0; i < step.count; i++) {
      const node = document.createElement('div')
      node.className = 'presentation-particle'
      node.dataset.preset = step.preset
      const angle = (Math.PI * 2 * i) / Math.max(step.count, 1) + Math.random() * 0.6
      const radius = 40 + Math.random() * 140
      node.style.left = `${origin.x + Math.cos(angle) * radius * 0.4}px`
      node.style.top = `${origin.y + Math.sin(angle) * radius * 0.4}px`
      node.style.setProperty('--particle-color', PRESET_COLORS[step.preset] ?? '#e0b961')
      node.style.transform = `translate(0, 0) rotate(${Math.random() * 180}deg)`
      nodes.push(node)
    }
    return nodes
  }
}