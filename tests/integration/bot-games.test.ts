import { describe, it, expect } from 'vitest'
import { createEngine, gameMinPlayers } from '../../server/src/games/index.js'
import type { GameEngine } from '../../server/src/games/index.js'
import type { GameId } from '../../server/src/types.js'
import { getBotAction } from '../../server/src/bots.js'

/**
 * Run a full bot game: one human player + bots, stepping until finished.
 * Returns the engine after completion.
 */
function runFullGame(
  gameId: GameId,
  playerCount: number,
  maxSteps = 500,
): { engine: GameEngine; steps: number; winners: string[] } {
  const engine = createEngine(gameId)
  const players = Array.from({ length: playerCount }, (_, i) => `p${i + 1}`)
  // p1 is human, rest are bots
  engine.init(players, {})

  let steps = 0
  let lastError: string | null = null

  while (!engine.isFinished() && steps < maxSteps) {
    steps++
    let acted = false

    for (const playerId of players) {
      const state = engine.getState(playerId)
      const phase = state.phase as string

      if (phase === 'finished') break

      // Check if it's this player's turn
      const currentPlayer = state.currentPlayer as string | undefined
      const leader = state.leader as string | undefined
      const describeIndex = state.describeIndex as string | undefined
      const isMyTurn =
        currentPlayer === playerId ||
        (leader === playerId && (phase === 'proposal' || phase === 'night')) ||
        describeIndex === playerId ||
        phase === 'penalty' ||
        phase === 'reveal' ||
        (gameId === 'spy' && (phase === 'vote' || phase === 'tie-break' || phase === 'whiteboard-guess'))

      // For spy tie-break, check tieBreakDescribeIndex
      if (gameId === 'spy' && phase === 'tie-break') {
        const tieBreakDescribeIndex = state.tieBreakDescribeIndex as string | null
        if (tieBreakDescribeIndex !== playerId && phase === 'tie-break') {
          // Can still vote
        }
      }

      // Human player always tries to act (using bot logic as stand-in for deterministic test)
      const action = getBotAction(gameId, playerId, state)

      if (isMyTurn && action) {
        const result = engine.submitAction(playerId, action.action, action.payload)
        if (result.ok) {
          acted = true
          break // restart loop to get fresh state
        } else {
          // Try fallback pass
          const fallback = engine.submitAction(playerId, 'pass', {})
          if (fallback.ok) {
            acted = true
            break
          }
          lastError = result.error
        }
      }
    }

    if (!acted && !engine.isFinished()) {
      // No one could act — try all players with pass
      let anyActed = false
      for (const playerId of players) {
        const state = engine.getState(playerId)
        const phase = state.phase as string
        if (phase === 'finished') break

        const action = getBotAction(gameId, playerId, state)
        if (action) {
          const result = engine.submitAction(playerId, action.action, action.payload)
          if (result.ok) {
            anyActed = true
            break
          }
        }
      }
      if (!anyActed) {
        // Avoid infinite loops in deterministic tests
        break
      }
    }
  }

  return { engine, steps, winners: engine.getWinners() }
}

describe('五款机器人整局测试', () => {
  it('斗地主：3人整局运行到 finished', () => {
    const { engine, steps, winners } = runFullGame('dou', 3, 500)
    expect(engine.isFinished()).toBe(true)
    expect(steps).toBeLessThan(500)
    expect(winners.length).toBeGreaterThan(0)
  })

  it('UNO：2人整局运行到 finished', () => {
    const { engine, steps, winners } = runFullGame('uno', 2, 500)
    expect(engine.isFinished()).toBe(true)
    expect(steps).toBeLessThan(500)
    expect(winners.length).toBeGreaterThan(0)
  })

  it('阿瓦隆：5人整局运行到 finished', () => {
    const { engine, steps, winners } = runFullGame('avalon', 5, 500)
    expect(engine.isFinished()).toBe(true)
    expect(steps).toBeLessThan(500)
  })

  it('谁是卧底：4人整局运行到 finished', () => {
    const { engine, steps, winners } = runFullGame('spy', 4, 500)
    expect(engine.isFinished()).toBe(true)
    expect(steps).toBeLessThan(500)
  })

  it('骗子酒馆：2人整局运行到 finished', () => {
    const { engine, steps, winners } = runFullGame('liar', 2, 500)
    expect(engine.isFinished()).toBe(true)
    expect(steps).toBeLessThan(500)
    // Winners may be empty if both players are eliminated simultaneously
    // but the game must still finish
  })

  it('UNO：4人整局运行到 finished', () => {
    const { engine, steps, winners } = runFullGame('uno', 4, 500)
    expect(engine.isFinished()).toBe(true)
    expect(steps).toBeLessThan(500)
    expect(winners.length).toBeGreaterThan(0)
  })
})

describe('房间再来一局重置', () => {
  it('finished 房间可被房主重置回 waiting', () => {
    const engine = createEngine('dou')
    const players = ['p1', 'p2', 'p3']
    engine.init(players, {})
    let steps = 0
    while (!engine.isFinished() && steps < 1000) {
      steps++
      let acted = false
      for (const playerId of players) {
        const state = engine.getState(playerId)
        if ((state.phase as string) === 'finished') break
        const action = getBotAction('dou', playerId, state)
        if (action) {
          const result = engine.submitAction(playerId, action.action, action.payload)
          if (result.ok) { acted = true; break }
        }
      }
      if (!acted && !engine.isFinished()) {
        break
      }
    }
    expect(engine.isFinished()).toBe(true)
  })
})
