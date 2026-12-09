import type { GameId, GameState } from '../types.js'

export interface GameEngine {
  readonly gameId: GameId
  init(players: string[], settings: Record<string, unknown>): void
  submitAction(userId: string, action: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string }
  getState(userId: string): GameState
  isFinished(): boolean
  getWinners(): string[]
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
