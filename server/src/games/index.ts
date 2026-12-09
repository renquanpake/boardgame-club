import type { GameEngine } from './types.js'
import { DouEngine } from './dou.js'
import { UnoEngine } from './uno.js'
import { AvalonEngine } from './avalon.js'
import { SpyEngine } from './spy.js'
import { LiarEngine } from './liar.js'
import type { GameId } from '../types.js'

export type { GameEngine } from './types.js'

const registry: Record<GameId, () => GameEngine> = {
  dou: () => new DouEngine(),
  uno: () => new UnoEngine(),
  avalon: () => new AvalonEngine(),
  spy: () => new SpyEngine(),
  liar: () => new LiarEngine(),
}

export function createEngine(gameId: GameId): GameEngine {
  const factory = registry[gameId]
  if (!factory) throw new Error(`未知的游戏: ${gameId}`)
  return factory()
}

export const gameMinPlayers: Record<GameId, number> = {
  dou: 3,
  uno: 2,
  avalon: 5,
  spy: 4,
  liar: 2,
}
