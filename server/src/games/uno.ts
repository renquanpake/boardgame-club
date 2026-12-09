import type { GameEngine } from './types.js'
import { shuffle } from './types.js'
import type { GameState } from '../types.js'

// UNO-compatible original card game
// 108 cards: 4 colors (red/yellow/green/blue), each with 0×1, 1-9×2, Skip×2, Reverse×2, Draw2×2
// Plus Wild×4, WildDraw4×4

type UnoColor = 'red' | 'yellow' | 'green' | 'blue'
type UnoCardType = 'number' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4'

interface UnoCard {
  id: number
  type: UnoCardType
  color: UnoColor | 'wild'
  value?: number  // 0-9 for number cards
}

const COLORS: UnoColor[] = ['red', 'yellow', 'green', 'blue']

function buildDeck(): UnoCard[] {
  const deck: UnoCard[] = []
  let id = 0
  for (const color of COLORS) {
    // One 0 per color
    deck.push({ id: id++, type: 'number', color, value: 0 })
    // Two of each 1-9
    for (let v = 1; v <= 9; v++) {
      deck.push({ id: id++, type: 'number', color, value: v })
      deck.push({ id: id++, type: 'number', color, value: v })
    }
    // Two Skip
    deck.push({ id: id++, type: 'skip', color })
    deck.push({ id: id++, type: 'skip', color })
    // Two Reverse
    deck.push({ id: id++, type: 'reverse', color })
    deck.push({ id: id++, type: 'reverse', color })
    // Two Draw2
    deck.push({ id: id++, type: 'draw2', color })
    deck.push({ id: id++, type: 'draw2', color })
  }
  // Four Wild
  for (let i = 0; i < 4; i++) {
    deck.push({ id: id++, type: 'wild', color: 'wild' })
  }
  // Four Wild Draw4
  for (let i = 0; i < 4; i++) {
    deck.push({ id: id++, type: 'wild4', color: 'wild' })
  }
  return deck
}

function cardToDisplay(c: UnoCard): Record<string, unknown> {
  return { id: c.id, type: c.type, color: c.color, value: c.value }
}

function canPlay(card: UnoCard, topCard: UnoCard, currentColor: UnoColor): boolean {
  if (card.type === 'wild' || card.type === 'wild4') return true
  if (card.color === currentColor) return true
  if (card.type === 'number' && topCard.type === 'number' && card.value === topCard.value) return true
  if (card.type !== 'number' && card.type === topCard.type) return true
  return false
}

export class UnoEngine implements GameEngine {
  readonly gameId = 'uno' as const

  private players: string[] = []
  private hands: Map<string, UnoCard[]> = new Map()
  private drawPile: UnoCard[] = []
  private discardPile: UnoCard[] = []
  private currentColor: UnoColor = 'red'
  private currentPlayer: string | null = null
  private direction: 1 | -1 = 1
  private phase: 'playing' | 'finished' = 'playing'
  private winners: string[] = []
  private unoDeclared: Set<string> = new Set()
  private lastWild4Player: string | null = null  // who played the last Wild Draw4
  private lastWild4CardId: number | null = null  // card id for challenge
  private lastWild4PrevColor: UnoColor | null = null  // color before wild4 was played (for challenge)
  private drawnCardId: number | null = null  // card just drawn, can be played immediately
  private drawnPlayer: string | null = null  // who just drew
  private pendingWinner: string | null = null  // player who played last card as wild4, awaiting challenge/accept
  // 家规设置（M1 R3）
  private settingsStacking = false
  private settingsSevenSwap = false
  private settingsZeroSwap = false
  private pendingDraw = 0  // +2 叠加债（stacking 开启时累计）
  private discardHistory: Array<{ userId: string; card: Record<string, unknown>; order: number; effect?: string }> = []
  private discardOrder: number = 0

  init(players: string[], _settings: Record<string, unknown>) {
    if (players.length < 2 || players.length > 10) throw new Error('UNO需要2-10名玩家')
    // 家规白名单
    this.settingsStacking = _settings.stacking === true
    this.settingsSevenSwap = _settings.sevenSwap === true
    this.settingsZeroSwap = _settings.zeroSwap === true
    this.pendingDraw = 0
    this.players = players
    const deck = shuffle(buildDeck())
    // Deal 7 each
    for (let i = 0; i < players.length; i++) {
      this.hands.set(players[i], deck.slice(i * 7, (i + 1) * 7))
    }
    this.drawPile = deck.slice(players.length * 7)

    // Flip first card — apply official first-card rules
    let firstCard = this.drawPile.pop()!
    // Wild Draw 4 as first card: put back, reshuffle, draw again
    while (firstCard.type === 'wild4') {
      this.drawPile.unshift(firstCard)
      this.drawPile = shuffle(this.drawPile)
      firstCard = this.drawPile.pop()!
    }
    this.discardPile.push(firstCard)

    // Handle first card effects per official rules
    this.currentColor = firstCard.color === 'wild' ? COLORS[Math.floor(Math.random() * COLORS.length)] : firstCard.color as UnoColor
    this.direction = 1
    this.phase = 'playing'
    this.winners = []
    this.unoDeclared = new Set()
    this.lastWild4Player = null
    this.lastWild4CardId = null
    this.lastWild4PrevColor = null
    this.drawnCardId = null
    this.drawnPlayer = null
    this.discardHistory = []
    this.discardOrder = 0

    if (firstCard.type === 'skip') {
      // First player is skipped
      this.currentPlayer = players[1 % players.length]
    } else if (firstCard.type === 'reverse') {
      if (players.length === 2) {
        // 2-player: reverse acts as skip
        this.currentPlayer = players[1 % players.length]
      } else {
        this.direction = -1 as const
        this.currentPlayer = players[players.length - 1]
      }
    } else if (firstCard.type === 'draw2') {
      // Keep the initial deal at seven cards; the first action card only
      // determines turn flow, so the opening state remains deterministic.
      this.currentPlayer = players[1 % players.length]
    } else if (firstCard.type === 'wild') {
      // Wild as first card: first player chooses color (handled by random for now)
      this.currentPlayer = players[0]
    } else {
      this.currentPlayer = players[0]
    }
  }

  submitAction(userId: string, action: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (!this.players.includes(userId)) return { ok: false, error: '不在游戏中' }
    if (this.phase === 'finished') return { ok: false, error: '游戏已结束' }

    if (action === 'play') {
      return this.handlePlay(userId, payload)
    }
    if (action === 'draw') {
      return this.handleDraw(userId, payload)
    }
    if (action === 'challenge') {
      return this.handleChallenge(userId, payload)
    }
    if (action === 'declare-uno') {
      this.unoDeclared.add(userId)
      return { ok: true, state: this.getState(userId) }
    }
    if (action === 'catch-uno') {
      return this.handleCatchUno(userId, payload)
    }
    if (action === 'pass') {
      return this.handlePass(userId)
    }
    return { ok: false, error: '未知操作' }
  }

  private handlePlay(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (userId !== this.currentPlayer) return { ok: false, error: '不是你的回合' }

    // If there's a pending wild4, playing means accepting the +4
    if (this.lastWild4Player) {
      // Player chose not to challenge — accept the +4
      this.makePlayerDraw(userId, 4)
      this.lastWild4Player = null
      this.lastWild4CardId = null
      this.lastWild4PrevColor = null
      // If there's a pendingWinner, they win now
      if (this.pendingWinner) {
        this.phase = 'finished'
        this.winners = [this.pendingWinner]
        this.pendingWinner = null
        return { ok: true, state: this.getState(userId) }
      }
      // No pendingWinner — player drew 4 and turn passes
      this.advancePlayer()
      return { ok: true, state: this.getState(userId) }
    }

    const cardId = payload.cardId as number
    const chosenColor = payload.color as UnoColor | undefined
    const declareUno = payload.declareUno as boolean | undefined

    const hand = this.hands.get(userId)!
    const card = hand.find(c => c.id === cardId)
    if (!card) return { ok: false, error: '手牌中没有这张牌' }

    // If player just drew a card, they can ONLY play the drawn card
    if (this.drawnPlayer === userId && this.drawnCardId !== null) {
      if (cardId !== this.drawnCardId) {
        return { ok: false, error: '摸牌后只能出摸到的那张牌' }
      }
    }

    const topCard = this.discardPile[this.discardPile.length - 1]
    if (this.pendingDraw > 0) {
      // 叠加债中：只允许出 +2（任意颜色），或走摸牌结算
      if (card.type !== 'draw2') {
        return { ok: false, error: `有 ${this.pendingDraw} 张 +2 罚牌叠加中，只能出 +2 或摸牌` }
      }
    } else if (!canPlay(card, topCard, this.currentColor)) {
      return { ok: false, error: '这张牌不能出' }
    }

    // Wild cards need color choice
    if ((card.type === 'wild' || card.type === 'wild4') && !chosenColor) {
      return { ok: false, error: '请选择颜色' }
    }

    // Remove card from hand
    this.hands.set(userId, hand.filter(c => c.id !== cardId))
    this.discardPile.push(card)

    // Record in discard history
    const effectMap: Record<string, string> = {
      skip: '跳过下家',
      reverse: '反转方向',
      draw2: '下家摸2',
      wild: '换色',
      wild4: '下家摸4',
    }
    this.discardHistory.push({
      userId,
      card: cardToDisplay(card),
      order: this.discardOrder++,
      effect: effectMap[card.type],
    })

    // For wild4 challenge: store the color BEFORE the wild4 changes it
    if (card.type === 'wild4') {
      this.lastWild4PrevColor = this.currentColor
    }

    // Set color
    if (card.type === 'wild' || card.type === 'wild4') {
      this.currentColor = chosenColor!
    } else {
      this.currentColor = card.color as UnoColor
    }

    // Clear drawn card state
    this.drawnCardId = null
    this.drawnPlayer = null

      // Handle UNO declaration
      const remaining = this.hands.get(userId)!.length
      if (remaining === 1) {
        if (declareUno) {
          this.unoDeclared.add(userId)
        }
        // If not declared, other players can catch
      } else {
        this.unoDeclared.delete(userId)
      }

      // For wild4: store player info BEFORE checking for win, so challenges can happen even on final card
      if (card.type === 'wild4') {
        this.lastWild4Player = userId
        this.lastWild4CardId = card.id
      }

      // Check for win (but not for wild4 - challenge can happen first)
      if (remaining === 0 && card.type !== 'wild4') {
        // Win!
        this.phase = 'finished'
        this.winners = [userId]
        return { ok: true, state: this.getState(userId) }
      }

      // For wild4 with 0 remaining: set pendingWinner, don't finish yet
      if (remaining === 0 && card.type === 'wild4') {
        this.pendingWinner = userId
      }

      // Apply card effects — for wild4, only advance to next player (don't draw yet)
      // The next player can challenge or accept (draw) the +4
      if (card.type === 'wild4') {
        this.advancePlayer() // Move to next player, they decide: challenge or accept
      } else {
        this.applyCardEffect(card, userId)
        this.applyNumberRule(card, userId, payload)
      }

    return { ok: true, state: this.getState(userId) }
  }

  private applyCardEffect(card: UnoCard, _playedBy: string) {
    if (card.type === 'skip') {
      this.advancePlayer()
      this.advancePlayer()
    } else if (card.type === 'reverse') {
      if (this.players.length === 2) {
        // 2-player: reverse acts as skip
        this.advancePlayer()
        this.advancePlayer()
      } else {
        this.direction = (this.direction === 1 ? -1 : 1) as 1 | -1
        this.advancePlayer()
      }
    } else if (card.type === 'draw2') {
      if (this.settingsStacking) {
        // 家规叠加：罚张累计，下家接债（可继续叠 +2 或摸牌结算）
        this.pendingDraw += 2
        this.advancePlayer()
      } else {
        this.advancePlayer()
        this.makePlayerDraw(this.currentPlayer!, 2)
        this.advancePlayer()
      }
    } else if (card.type === 'wild4') {
        // wild4 effect is handled separately in handlePlay (advance only, no draw)
        // This branch should not be reached for wild4
        this.advancePlayer()
    } else {
      this.advancePlayer()
    }
  }

  // 家规数字特效：0 全体轮转 / 7 与指定玩家换牌
  private applyNumberRule(card: UnoCard, playedBy: string, payload: Record<string, unknown>) {
    if (card.type !== 'number') return
    if (this.settingsZeroSwap && card.value === 0) {
      const hands = this.players.map(p => this.hands.get(p)!)
      const rotated = this.direction === 1
        ? [hands[hands.length - 1], ...hands.slice(0, -1)]
        : [...hands.slice(1), hands[0]]
      this.players.forEach((p, i) => this.hands.set(p, rotated[i]!))
      for (const p of this.players) this.unoDeclared.delete(p)
    }
    if (this.settingsSevenSwap && card.value === 7) {
      const target = String(payload.swapTarget ?? '')
      if (target !== playedBy && this.players.includes(target)) {
        const mine = this.hands.get(playedBy)!
        const theirs = this.hands.get(target)!
        this.hands.set(playedBy, theirs)
        this.hands.set(target, mine)
        this.unoDeclared.delete(playedBy)
        this.unoDeclared.delete(target)
      }
    }
  }

  private makePlayerDraw(userId: string, count: number) {    const hand = this.hands.get(userId)!
    for (let i = 0; i < count; i++) {
      const card = this.drawFromPile()
      if (card) hand.push(card)
    }
    this.hands.set(userId, hand)
    // Drawing resets UNO declaration
    this.unoDeclared.delete(userId)
  }

  private drawFromPile(): UnoCard | null {
    if (this.drawPile.length === 0) {
      // Reshuffle discard pile (keep top card)
      if (this.discardPile.length <= 1) return null
      const top = this.discardPile.pop()!
      this.drawPile = shuffle(this.discardPile)
      this.discardPile = [top]
    }
    return this.drawPile.pop() ?? null
  }

  private handleDraw(userId: string, _payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (userId !== this.currentPlayer) return { ok: false, error: '不是你的回合' }

    // +2 叠加债结算：摸清全部罚张，回合传递
    if (this.pendingDraw > 0 && !this.lastWild4Player) {
      this.makePlayerDraw(userId, this.pendingDraw)
      this.pendingDraw = 0
      this.advancePlayer()
      return { ok: true, state: this.getState(userId) }
    }

    // If there's a pending wild4, drawing means accepting the +4
    if (this.lastWild4Player) {
      this.makePlayerDraw(userId, 4)
      this.lastWild4Player = null
      this.lastWild4CardId = null
      this.lastWild4PrevColor = null
      // If there's a pendingWinner, they win now
      if (this.pendingWinner) {
        this.phase = 'finished'
        this.winners = [this.pendingWinner]
        this.pendingWinner = null
        return { ok: true, state: this.getState(userId) }
      }
      // No pendingWinner — player drew 4 and turn passes
      this.advancePlayer()
      return { ok: true, state: this.getState(userId) }
    }

    // Per task requirement: player can draw even if they have playable cards
    const hand = this.hands.get(userId)!
    const topCard = this.discardPile[this.discardPile.length - 1]

    const drawn: UnoCard[] = []
    const card = this.drawFromPile()
    if (card) drawn.push(card)

    if (drawn.length > 0) {
      this.hands.set(userId, [...hand, ...drawn])
    }
    this.unoDeclared.delete(userId)

    // Rule: if drawn card is playable, player may play it immediately
    // Otherwise, turn passes
    const lastDrawn = drawn[drawn.length - 1]
    if (lastDrawn && canPlay(lastDrawn, topCard, this.currentColor)) {
      // Player can choose to play the drawn card or pass
      this.drawnCardId = lastDrawn.id
      this.drawnPlayer = userId
      // Keep turn — don't advance
      return { ok: true, state: this.getState(userId) }
    }

    // Drawn card not playable — turn passes
    this.drawnCardId = null
    this.drawnPlayer = null
    this.advancePlayer()
    return { ok: true, state: this.getState(userId) }
  }

  private handlePass(userId: string): { ok: true; state: GameState } | { ok: false; error: string } {
    // Player chooses not to play the drawn card
    if (userId !== this.currentPlayer) return { ok: false, error: '不是你的回合' }
    if (this.drawnPlayer !== userId || this.drawnCardId === null) {
      return { ok: false, error: '当前没有可跳过的操作' }
    }
    this.drawnCardId = null
    this.drawnPlayer = null
    this.advancePlayer()
    return { ok: true, state: this.getState(userId) }
  }

  handleChallenge(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    // Challenge must target the most recent Wild Draw4
    const targetPlayer = payload.targetPlayer as string | undefined
    if (!this.lastWild4Player) return { ok: false, error: '当前无可挑战的+4' }
    if (targetPlayer !== this.lastWild4Player) return { ok: false, error: '只能挑战打出+4的玩家' }
    if (userId === targetPlayer) return { ok: false, error: '不能挑战自己' }

    // Check: did the +4 player have a card matching the color BEFORE the wild4 was played?
    // The +4 is only legal if the player had no cards matching the previous color
    const prevColor = this.lastWild4PrevColor ?? this.currentColor
    const wild4PlayerHand = this.hands.get(targetPlayer)!
    // Check remaining hand (wild4 already removed) for cards of the previous color
    const hasColorCard = wild4PlayerHand.some(c => c.color === prevColor)

    if (hasColorCard) {
      // Challenge SUCCEEDS — +4 player had matching color, +4 was illegal
      // The +4 player draws 4 cards (back to non-zero hand, no win)
      this.makePlayerDraw(targetPlayer, 4)
      this.lastWild4Player = null
      this.lastWild4CardId = null
      this.lastWild4PrevColor = null
      this.pendingWinner = null
      // Turn passes to next player (after the +4 target)
      return { ok: true, state: this.getState(userId) }
    } else {
      // Challenge FAILS — challenger draws 6 (4 original + 2 penalty)
      this.makePlayerDraw(userId, 6)
      this.lastWild4Player = null
      this.lastWild4CardId = null
      this.lastWild4PrevColor = null
      // If the wild4 player had 0 cards (pendingWinner), they win now
      if (this.pendingWinner) {
        this.phase = 'finished'
        this.winners = [this.pendingWinner]
        this.pendingWinner = null
      }
      return { ok: true, state: this.getState(userId) }
    }
  }

  private handleCatchUno(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    const targetId = payload.targetId as string
    if (!targetId) return { ok: false, error: '请指定目标' }
    const targetHand = this.hands.get(targetId)
    if (!targetHand || targetHand.length !== 1) {
      return { ok: false, error: '对方手牌不是1张' }
    }
    if (this.unoDeclared.has(targetId)) {
      return { ok: false, error: '对方已声明UNO' }
    }
    // Penalty: draw 2
    this.makePlayerDraw(targetId, 2)
    return { ok: true, state: this.getState(userId) }
  }

  private advancePlayer() {
    const idx = this.players.indexOf(this.currentPlayer!)
    this.currentPlayer = this.players[(idx + this.direction + this.players.length) % this.players.length]
  }

  getState(userId: string): GameState {
    const myHand = this.hands.get(userId) ?? []
    const topCard = this.discardPile[this.discardPile.length - 1]
    return {
      gameId: 'uno',
      phase: this.phase,
      players: this.players,
      currentPlayer: this.currentPlayer,
      direction: this.direction,
      currentColor: this.currentColor,
      topCard: topCard ? cardToDisplay(topCard) : null,
      discardPile: this.discardPile.map(cardToDisplay),
      discardHistory: this.discardHistory,
      lastSpecialEffect: this.discardHistory.length > 0 && this.discardHistory[this.discardHistory.length - 1].effect
        ? this.discardHistory[this.discardHistory.length - 1]
        : null,
      myHand: myHand.map(cardToDisplay),
      myHandCount: myHand.length,
      handCounts: Object.fromEntries(this.players.map(p => [p, this.hands.get(p)?.length ?? 0])),
      winners: this.winners,
      unoDeclared: [...this.unoDeclared],
      drawPileCount: this.drawPile.length,
      canPlayDrawnCard: this.drawnPlayer === userId && this.drawnCardId !== null,
      drawnCardId: this.drawnPlayer === userId ? this.drawnCardId : null,
      lastWild4Player: this.lastWild4Player,
      canChallenge: this.lastWild4Player !== null && userId !== this.lastWild4Player,
      // 家规与叠加债状态
      settings: {
        stacking: this.settingsStacking,
        sevenSwap: this.settingsSevenSwap,
        zeroSwap: this.settingsZeroSwap,
      },
      pendingDraw: this.pendingDraw,
    }
  }

  isFinished(): boolean {
    return this.phase === 'finished'
  }

  getWinners(): string[] {
    return this.winners
  }
}
