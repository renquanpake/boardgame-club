import type { GameEngine } from './games/index.js'
import type { GameState } from './types.js'
import type { GameId } from './types.js'

// ---------- Bot action selection per game ----------

interface BotAction {
  action: string
  payload: Record<string, unknown>
}

const BOT_NAMES = ['机器人小明', '机器人小红', '机器人小刚', '机器人小丽', '机器人小强', '机器人小芳', '机器人小伟', '机器人小燕', '机器人小李', '机器人小周']

export function getBotName(index: number): string {
  return BOT_NAMES[index % BOT_NAMES.length]
}

export function getBotAvatar(index: number): string {
  const avatars = ['cat', 'fox', 'owl', 'bear', 'rabbit', 'panda', 'tiger', 'penguin']
  return avatars[index % avatars.length]
}

// ---------- Dou Dizhu bot ----------

function douBotAction(state: GameState): BotAction | null {
  const phase = state.phase as string
  const myHand = (state.myHand as Array<{ id: number; rank: string }>) ?? []
  const currentPlayer = state.currentPlayer as string | null
  const lastPlay = state.lastPlay as { userId: string; cards: Array<{ id: number; rank: string }>; type: string } | null

  if (phase === 'bidding') {
    // Simple strategy: bid 1 if we have any big cards, otherwise pass
    const hasBigCard = myHand.some(c => c.rank === '大王' || c.rank === '小王' || c.rank === '2')
    const currentBid = state.currentBid as number | null
    if (hasBigCard && (currentBid === null || currentBid < 3)) {
      const score = currentBid ? currentBid + 1 : 1
      return { action: 'bid', payload: { score: Math.min(score, 3) } }
    }
    return { action: 'pass', payload: {} }
  }

  if (phase === 'playing') {
    // If it's our turn and no last play (we're leading), play smallest single
    if (!lastPlay || lastPlay.userId === currentPlayer) {
      // Play smallest single
      if (myHand.length > 0) {
        return { action: 'play', payload: { cards: [myHand[0].id] } }
      }
    }

    // Try to beat last play with smallest valid
    if (lastPlay && lastPlay.type === 'single' && myHand.length > 0) {
      const lastCard = lastPlay.cards[0]
      const rankOrder = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王']
      const lastIdx = rankOrder.indexOf(lastCard.rank)
      for (const card of myHand) {
        const cardIdx = rankOrder.indexOf(card.rank)
        if (cardIdx > lastIdx) {
          return { action: 'play', payload: { cards: [card.id] } }
        }
      }
    }

    // Try pairs
    if (lastPlay && lastPlay.type === 'pair') {
      const rankCounts: Map<string, number[]> = new Map()
      for (const card of myHand) {
        if (!rankCounts.has(card.rank)) rankCounts.set(card.rank, [])
        rankCounts.get(card.rank)!.push(card.id)
      }
      const lastRank = lastPlay.cards[0].rank
      const rankOrder = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王']
      const lastIdx = rankOrder.indexOf(lastRank)
      for (const [rank, ids] of rankCounts) {
        if (ids.length >= 2 && rankOrder.indexOf(rank) > lastIdx) {
          return { action: 'play', payload: { cards: ids.slice(0, 2) } }
        }
      }
    }

    // Can't beat, pass
    return { action: 'pass', payload: {} }
  }

  return null
}

// ---------- UNO bot ----------

function unoBotAction(state: GameState): BotAction | null {
  const myHand = (state.myHand as Array<{ id: number; type: string; color: string; value?: number }>) ?? []
  const topCard = state.topCard as { type: string; color: string; value?: number } | null
  const currentColor = state.currentColor as string
  const canPlayDrawnCard = state.canPlayDrawnCard as boolean
  const drawnCardId = state.drawnCardId as number | null

  // If we just drew a card and can play it
  if (canPlayDrawnCard && drawnCardId !== null) {
    const drawnCard = myHand.find(c => c.id === drawnCardId)
    if (drawnCard) {
      const payload: Record<string, unknown> = { cardId: drawnCard.id }
      if (drawnCard.type === 'wild' || drawnCard.type === 'wild4') {
        const colorCounts: Record<string, number> = { red: 0, yellow: 0, green: 0, blue: 0 }
        for (const card of myHand) {
          if (card.color !== 'wild' && card.id !== drawnCard.id) colorCounts[card.color]++
        }
        payload.color = Object.entries(colorCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'red'
      }
      if (myHand.length === 2) payload.declareUno = true
      return { action: 'play', payload }
    }
    // Can't play drawn card — pass
    return { action: 'pass', payload: {} }
  }

  // Find playable card
  const playable = myHand.find(card => {
    if (card.type === 'wild' || card.type === 'wild4') return true
    if (card.color === currentColor) return true
    if (card.type === 'number' && topCard?.type === 'number' && card.value === topCard.value) return true
    if (card.type !== 'number' && card.type === topCard?.type) return true
    return false
  })

  if (playable) {
    const payload: Record<string, unknown> = { cardId: playable.id }
    if (playable.type === 'wild' || playable.type === 'wild4') {
      const colorCounts: Record<string, number> = { red: 0, yellow: 0, green: 0, blue: 0 }
      for (const card of myHand) {
        if (card.color !== 'wild' && card.id !== playable.id) colorCounts[card.color]++
      }
      payload.color = Object.entries(colorCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'red'
    }
    // Declare UNO if we'll have 1 card left
    if (myHand.length === 2) {
      payload.declareUno = true
    }
    return { action: 'play', payload }
  }

  // No playable card, draw
  return { action: 'draw', payload: {} }
}

// ---------- Avalon bot ----------

function avalonBotAction(userId: string, state: GameState): BotAction | null {
  const phase = state.phase as string
  const myRole = state.myRole as string
  const leader = state.leader as string
  const players = state.players as string[]
  const missionSizes = state.missionSizes as number[]
  const mission = state.mission as number
  const proposal = state.proposal as { team: string[]; voteCount: number; totalPlayers: number } | null

  const isEvil = ['assassin', 'minion', 'morgana', 'mordred', 'oberon'].includes(myRole)

  if (phase === 'night') {
    return { action: 'start', payload: {} }
  }

  if (phase === 'proposal' && leader === userId) {
    const teamSize = missionSizes[mission] ?? 2
    // Simple strategy: pick first N players (including self if possible)
    const team = players.slice(0, teamSize)
    if (!team.includes(userId) && players.length > teamSize) {
      team[0] = userId
    }
    return { action: 'propose', payload: { team } }
  }

  if (phase === 'vote') {
    // Evil votes against teams that don't include them; good votes yes
    if (isEvil && proposal && !proposal.team.includes(userId)) {
      return { action: 'vote', payload: { approve: false } }
    }
    return { action: 'vote', payload: { approve: true } }
  }

  if (phase === 'mission') {
    // Good always succeeds; evil fails
    if (isEvil) {
      return { action: 'mission', payload: { success: false } }
    }
    return { action: 'mission', payload: { success: true } }
  }

  if (phase === 'assassin' && myRole === 'assassin') {
    // Pick a random non-evil player (just pick first player that's not us)
    const target = players.find(p => p !== userId)
    if (target) {
      return { action: 'assassinate', payload: { targetId: target } }
    }
  }

  return null
}

// ---------- Spy bot ----------

function spyBotAction(userId: string, state: GameState): BotAction | null {
  const phase = state.phase as string
  const myWord = state.myWord as string | null
  const players = state.players as string[]
  const eliminated = state.eliminated as string[]
  const describeIndex = state.describeIndex as string
  const alive = players.filter(p => !eliminated.includes(p))

  if (phase === 'describe' && describeIndex === userId) {
    // Generate a simple description
    if (myWord) {
      const descriptions = [
        `这是一种常见的东西`,
        `我在生活中经常见到`,
        `它有一定的用途`,
        `大家应该都接触过`,
        `说起来挺有意思的`,
      ]
      const desc = descriptions[Math.floor(Math.random() * descriptions.length)]
      return { action: 'describe', payload: { text: desc } }
    } else {
      return { action: 'describe', payload: { text: '我不太确定，让我想想' } }
    }
  }

  if (phase === 'vote') {
    // Vote for a random alive player (not self)
    const candidates = alive.filter(p => p !== userId)
    if (candidates.length > 0) {
      const target = candidates[Math.floor(Math.random() * candidates.length)]
      return { action: 'vote', payload: { targetId: target } }
    }
  }

  if (phase === 'tie-break') {
    const tieBreakCandidates = state.tieBreakCandidates as string[]
    const tieBreakDescribeIndex = state.tieBreakDescribeIndex as string
    const tieBreakDescriptions = state.tieBreakDescriptions as Array<{ userId: string; text: string }> | undefined

    // Check if we still need to describe (haven't described yet and it's our turn)
    const hasDescribed = tieBreakDescriptions?.some(d => d.userId === userId)
    const allDescribed = (tieBreakDescriptions?.length ?? 0) >= tieBreakCandidates.length

    // If it's our turn to describe (and we're a candidate, and we haven't described yet)
    if (!hasDescribed && tieBreakDescribeIndex === userId && tieBreakCandidates.includes(userId)) {
      const descriptions = [
        `我再补充一下`,
        `刚才说得不够清楚`,
        `让我再描述一下`,
      ]
      const desc = descriptions[Math.floor(Math.random() * descriptions.length)]
      return { action: 'describe', payload: { text: desc } }
    }

    // Vote for a random candidate (not self) — only after all candidates have described
    if (allDescribed && !eliminated.includes(userId)) {
      const candidates = tieBreakCandidates.filter(p => p !== userId)
      if (candidates.length > 0) {
        const target = candidates[Math.floor(Math.random() * candidates.length)]
        return { action: 'vote', payload: { targetId: target } }
      }
    }
  }

  if (phase === 'reveal') {
    return { action: 'next-round', payload: {} }
  }

  if (phase === 'whiteboard-guess') {
    // Whiteboard bot guesses a common word
    return { action: 'guess-word', payload: { word: '东西' } }
  }

  return null
}

// ---------- Liar bot ----------

function liarBotAction(userId: string, state: GameState): BotAction | null {
  const phase = state.phase as string
  const myHand = (state.myHand as Array<{ id: number; rank: string }>) ?? []
  const currentPlayer = state.currentPlayer as string
  const targetFace = state.targetFace as string
  const pile = state.pile as Array<{ userId: string; cardCount: number; claim: string }> | null

  // Penalty phase — trigger immediately
  if (phase === 'penalty') {
    return { action: 'pull-trigger', payload: {} }
  }

  // Reveal phase — go to next round
  if (phase === 'reveal') {
    return { action: 'next-round', payload: {} }
  }

  if (phase !== 'play') return null
  if (currentPlayer !== userId) return null

  // If we have no cards, must challenge
  if (myHand.length === 0) {
    return { action: 'challenge', payload: {} }
  }

  // Simple strategy: if last play seems suspicious, challenge
  if (pile && pile.length > 0) {
    const hasMatching = myHand.some(c => c.rank === targetFace || c.rank === 'Joker')
    if (!hasMatching && Math.random() < 0.4) {
      return { action: 'challenge', payload: {} }
    }
  }

  // Play 1-2 cards (prefer matching ones)
  const matching = myHand.filter(c => c.rank === targetFace || c.rank === 'Joker')
  const toPlay = matching.length > 0
    ? matching.slice(0, Math.min(matching.length, 2))
    : myHand.slice(0, Math.min(myHand.length, 2))

  return { action: 'play', payload: { cardIds: toPlay.map(c => c.id) } }
}

// ---------- Main bot action dispatcher ----------

export function getBotAction(gameId: GameId, userId: string, state: GameState): BotAction | null {
  switch (gameId) {
    case 'dou': return douBotAction(state)
    case 'uno': return unoBotAction(state)
    case 'avalon': return avalonBotAction(userId, state)
    case 'spy': return spyBotAction(userId, state)
    case 'liar': return liarBotAction(userId, state)
    default: return null
  }
}

// ---------- Bot action scheduler ----------

export class BotScheduler {
  private timers: Map<string, NodeJS.Timeout> = new Map()
  private botDelay: number

  constructor(delayMs?: number) {
    this.botDelay = delayMs ?? (process.env.BOT_DELAY ? parseInt(process.env.BOT_DELAY) : 600)
  }

  scheduleBots(
    sessionId: string,
    gameId: GameId,
    botIds: string[],
    engine: GameEngine,
    onAction: (botId: string, action: string, payload: Record<string, unknown>) => void,
    maxSteps = 100,
  ) {
    this.cancel(sessionId)
    if (botIds.length === 0) return

    let stepCount = 0
    const runStep = () => {
      if (stepCount >= maxSteps) return
      stepCount++

      // Find which bot's turn it is
      let acted = false
      for (const botId of botIds) {
        const state = engine.getState(botId)
        const currentPlayer = state.currentPlayer as string | undefined
        const phase = state.phase as string

        // Check if it's this bot's turn based on game type
        const isMyTurn = currentPlayer === botId ||
          state.describeIndex === botId ||
          (state.leader === botId && (phase === 'proposal' || phase === 'night')) ||
          phase === 'penalty' ||  // Any bot can trigger penalty
          phase === 'reveal'      // Any bot can advance to next round
        if (gameId === 'spy') {
          const tieBreakDescribeIndex = state.tieBreakDescribeIndex as string | null
          if (phase === 'tie-break' && tieBreakDescribeIndex === botId) {
            const botAction = getBotAction(gameId, botId, state)
            if (botAction) {
              onAction(botId, botAction.action, botAction.payload)
              const timer = setTimeout(runStep, this.botDelay)
              this.timers.set(sessionId, timer)
              return
            }
          }
          if (phase === 'tie-break' || phase === 'whiteboard-guess') {
            const botAction = getBotAction(gameId, botId, state)
            if (botAction) {
              onAction(botId, botAction.action, botAction.payload)
              const timer = setTimeout(runStep, this.botDelay)
              this.timers.set(sessionId, timer)
              return
            }
          }
        }

        if (isMyTurn && phase !== 'finished') {
          const botAction = getBotAction(gameId, botId, state)
          if (botAction) {
            onAction(botId, botAction.action, botAction.payload)
            // Schedule next step after action is processed
            const timer = setTimeout(runStep, this.botDelay)
            this.timers.set(sessionId, timer)
            acted = true
            return
          }
        }
      }

      // If no bot acted but game isn't finished, schedule another check
      if (!acted && stepCount < maxSteps) {
        const state = engine.getState(botIds[0])
        const phase = state.phase as string
        if (phase !== 'finished') {
          const timer = setTimeout(runStep, this.botDelay)
          this.timers.set(sessionId, timer)
        }
      }
    }

    const timer = setTimeout(runStep, this.botDelay)
    this.timers.set(sessionId, timer)
  }

  cancel(sessionId: string) {
    const timer = this.timers.get(sessionId)
    if (timer) {
      clearTimeout(timer)
      this.timers.delete(sessionId)
    }
  }

  cancelAll() {
    for (const timer of this.timers.values()) {
      clearTimeout(timer)
    }
    this.timers.clear()
  }
}
