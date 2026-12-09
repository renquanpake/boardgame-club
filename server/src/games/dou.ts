import type { GameEngine } from './types.js'
import { shuffle } from './types.js'
import type { GameState } from '../types.js'

// 斗地主 (Dou Dizhu) — 3 players, 54 cards

// Card rank values: 3=3, 4=4, ..., 10=10, J=11, Q=12, K=13, A=14, 2=15, BJ=16, RJ=17
// Suits: 0=♠ 1=♥ 2=♦ 3=♣ (for display only, no suit comparison)

interface DouCard {
  id: number
  rank: number  // 3-17
  suit: number  // 0-3, -1 for jokers
}

const RANK_NAMES: Record<number, string> = {
  3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小王', 17: '大王',
}

function cardToDisplay(c: DouCard): { id: number; rank: string; suit: string } {
  const suitNames = ['♠', '♥', '♦', '♣']
  if (c.rank === 16) return { id: c.id, rank: '小王', suit: 'BJ' }
  if (c.rank === 17) return { id: c.id, rank: '大王', suit: 'RJ' }
  return { id: c.id, rank: RANK_NAMES[c.rank] ?? '?', suit: suitNames[c.suit] ?? '' }
}

function buildDeck(): DouCard[] {
  const deck: DouCard[] = []
  let id = 0
  // Standard 52 cards
  for (let rank = 3; rank <= 15; rank++) {
    for (let suit = 0; suit < 4; suit++) {
      deck.push({ id: id++, rank, suit })
    }
  }
  // Jokers
  deck.push({ id: id++, rank: 16, suit: -1 })
  deck.push({ id: id++, rank: 17, suit: -1 })
  return deck
}

// Card type detection
type CardType =
  | 'single' | 'pair' | 'triple'
  | 'triple-single' | 'triple-pair'
  | 'straight' | 'consecutive-pairs'
  | 'airplane' | 'airplane-single' | 'airplane-pair'
  | 'four-two' | 'four-two-pairs'
  | 'bomb' | 'rocket'

interface PlayType {
  type: CardType
  mainRank: number  // rank to compare
  length: number    // number of main cards (for straights etc.)
  cards: number[]   // card ids
}

function detectCardType(cards: DouCard[]): PlayType | null {
  if (cards.length === 0) return null
  const sorted = [...cards].sort((a, b) => a.rank - b.rank)
  const ranks = sorted.map(c => c.rank)
  const counts: Map<number, number> = new Map()
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1)

  const uniqueRanks = [...counts.keys()].sort((a, b) => a - b)
  const countValues = [...counts.values()].sort((a, b) => b - a)

  // Rocket: BJ + RJ
  if (cards.length === 2 && ranks[0] === 16 && ranks[1] === 17) {
    return { type: 'rocket', mainRank: 17, length: 2, cards: sorted.map(c => c.id) }
  }

  // Bomb: 4 same rank
  if (cards.length === 4 && countValues[0] === 4) {
    return { type: 'bomb', mainRank: uniqueRanks[0], length: 4, cards: sorted.map(c => c.id) }
  }

  // Single
  if (cards.length === 1) {
    return { type: 'single', mainRank: ranks[0], length: 1, cards: sorted.map(c => c.id) }
  }

  // Pair
  if (cards.length === 2 && countValues[0] === 2) {
    return { type: 'pair', mainRank: ranks[0], length: 2, cards: sorted.map(c => c.id) }
  }

  // Triple
  if (cards.length === 3 && countValues[0] === 3) {
    return { type: 'triple', mainRank: uniqueRanks[0], length: 3, cards: sorted.map(c => c.id) }
  }

  // Triple + single (3+1)
  if (cards.length === 4 && countValues[0] === 3 && countValues[1] === 1) {
    const tripleRank = uniqueRanks.find(r => counts.get(r) === 3)!
    return { type: 'triple-single', mainRank: tripleRank, length: 4, cards: sorted.map(c => c.id) }
  }

  // Triple + pair (3+2)
  if (cards.length === 5 && countValues[0] === 3 && countValues[1] === 2) {
    const tripleRank = uniqueRanks.find(r => counts.get(r) === 3)!
    return { type: 'triple-pair', mainRank: tripleRank, length: 5, cards: sorted.map(c => c.id) }
  }

  // Four + two singles
  if (cards.length === 6 && countValues[0] === 4 && countValues[1] === 1 && countValues[2] === 1) {
    const fourRank = uniqueRanks.find(r => counts.get(r) === 4)!
    return { type: 'four-two', mainRank: fourRank, length: 6, cards: sorted.map(c => c.id) }
  }

  // Four + two pairs
  if (cards.length === 8 && countValues[0] === 4 && countValues[1] === 2 && countValues[2] === 2) {
    const fourRank = uniqueRanks.find(r => counts.get(r) === 4)!
    return { type: 'four-two-pairs', mainRank: fourRank, length: 8, cards: sorted.map(c => c.id) }
  }

  // Straight: 5+ consecutive, no 2(15) or jokers(16,17)
  if (cards.length >= 5 && countValues.every(c => c === 1)) {
    const maxRank = uniqueRanks[uniqueRanks.length - 1]
    const minRank = uniqueRanks[0]
    if (maxRank < 15 && maxRank - minRank === uniqueRanks.length - 1) {
      return { type: 'straight', mainRank: minRank, length: cards.length, cards: sorted.map(c => c.id) }
    }
  }

  // Consecutive pairs: 3+ consecutive pairs, no 2 or jokers
  if (cards.length >= 6 && cards.length % 2 === 0 && countValues.every(c => c === 2)) {
    const maxRank = uniqueRanks[uniqueRanks.length - 1]
    const minRank = uniqueRanks[0]
    if (maxRank < 15 && maxRank - minRank === uniqueRanks.length - 1) {
      return { type: 'consecutive-pairs', mainRank: minRank, length: cards.length, cards: sorted.map(c => c.id) }
    }
  }

  // Airplane (consecutive triples, no 2 or jokers)
  // Pure airplane: 2+ consecutive triples
  if (cards.length >= 6 && cards.length % 3 === 0 && countValues.every(c => c === 3)) {
    const maxRank = uniqueRanks[uniqueRanks.length - 1]
    const minRank = uniqueRanks[0]
    if (maxRank < 15 && maxRank - minRank === uniqueRanks.length - 1) {
      return { type: 'airplane', mainRank: minRank, length: cards.length, cards: sorted.map(c => c.id) }
    }
  }

  // Airplane + singles: n triples + n singles
  const tripleRanks = uniqueRanks.filter(r => counts.get(r) === 3).sort((a, b) => a - b)
  if (tripleRanks.length >= 2) {
    const maxTR = tripleRanks[tripleRanks.length - 1]
    const minTR = tripleRanks[0]
    if (maxTR < 15 && maxTR - minTR === tripleRanks.length - 1) {
      const tripleCount = tripleRanks.length
      const tripleCardCount = tripleCount * 3
      const remaining = cards.length - tripleCardCount

      // Airplane + singles: remaining === tripleCount, all remaining are singles (count 1)
      if (remaining === tripleCount) {
        const remainingRanks = uniqueRanks.filter(r => counts.get(r) !== 3)
        if (remainingRanks.every(r => counts.get(r) === 1) || remainingRanks.length === 0) {
          return { type: 'airplane-single', mainRank: minTR, length: cards.length, cards: sorted.map(c => c.id) }
        }
      }

      // Airplane + pairs: remaining === tripleCount * 2, all remaining are pairs
      if (remaining === tripleCount * 2) {
        const remainingRanks = uniqueRanks.filter(r => counts.get(r) !== 3)
        if (remainingRanks.every(r => counts.get(r) === 2)) {
          return { type: 'airplane-pair', mainRank: minTR, length: cards.length, cards: sorted.map(c => c.id) }
        }
      }
    }
  }

  return null
}

function canBeat(current: PlayType, last: PlayType): boolean {
  // Rocket beats everything
  if (current.type === 'rocket') return true
  // Bomb beats non-bomb, non-rocket
  if (current.type === 'bomb' && last.type !== 'bomb' && last.type !== 'rocket') return true
  if (current.type === 'bomb' && last.type === 'bomb') return current.mainRank > last.mainRank
  // Same type, same length → compare main rank
  if (current.type === last.type && current.length === last.length) {
    return current.mainRank > last.mainRank
  }
  return false
}

export class DouEngine implements GameEngine {
  readonly gameId = 'dou' as const

  private players: string[] = []
  private hands: Map<string, DouCard[]> = new Map()
  private landlord: string | null = null
  private bottomCards: DouCard[] = []
  private currentPlayer: string | null = null
  private lastPlay: { userId: string; play: PlayType; cards: DouCard[] } | null = null
  private passCount: number = 0
  private phase: 'bidding' | 'playing' | 'finished' = 'bidding'
  private currentBid: number | null = null
  private bidActions: { userId: string; action: 'call' | 'pass'; score?: number }[] = []
  private bidIndex: number = 0
  private bombCount: number = 0
  private winners: string[] = []
  private playedCards: DouCard[] = [] // all cards that have been played
  private playHistory: Array<{ userId: string; type: string; cards: Array<{ id: number; rank: string; suit: string }>; isPass: boolean; order: number }> = []
  private playOrder: number = 0
  // 计分相关
  private finalBid: number = 0
  private landlordPlayedCount: number = 0 // 地主出牌次数（用于春天判定）
  private farmerPlayedCount: number = 0   // 农民出牌次数（用于反春天判定）
  private score: { landlordWin: boolean; baseScore: number; multiplier: number; finalScore: number; spring: boolean; antiSpring: boolean } | null = null
  // 家规（M1 R2）：明牌倍率 / 抢地主轮数
  private settingsMingPai = false
  private bidRoundsTotal = 1
  private mingPaiUsed = false

  init(players: string[], _settings: Record<string, unknown>) {
    if (players.length !== 3) throw new Error('斗地主需要3名玩家')
    this.settingsMingPai = _settings.mingPai === true
    this.bidRoundsTotal = _settings.bidRounds === 2 ? 2 : 1
    this.mingPaiUsed = false
    this.players = players
    const deck = shuffle(buildDeck())
    // Deal 17 each, 3 bottom
    for (let i = 0; i < 3; i++) {
      this.hands.set(players[i], deck.slice(i * 17, (i + 1) * 17).sort((a, b) => a.rank - b.rank))
    }
    this.bottomCards = deck.slice(51, 54)
    this.phase = 'bidding'
    this.bidIndex = 0
    this.currentPlayer = players[0]
    this.lastPlay = null
    this.passCount = 0
    this.bidActions = []
    this.bombCount = 0
    this.winners = []
    this.playedCards = []
    this.playHistory = []
    this.playOrder = 0
    this.finalBid = 0
    this.landlordPlayedCount = 0
    this.farmerPlayedCount = 0
    this.score = null
  }

  submitAction(userId: string, action: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (!this.players.includes(userId)) return { ok: false, error: '不在游戏中' }
    if (this.phase === 'finished') return { ok: false, error: '游戏已结束' }

    if (this.phase === 'bidding') {
      return this.handleBid(userId, action, payload)
    }
    if (action === 'reveal-hand' && this.phase === 'playing') {
      // 家规明牌：地主出牌前亮牌，倍率 ×2
      if (!this.settingsMingPai) return { ok: false, error: '本局未开启明牌' }
      if (userId !== this.landlord) return { ok: false, error: '只有地主可以明牌' }
      if (this.mingPaiUsed) return { ok: false, error: '已明牌' }
      if (this.landlordPlayedCount > 0) return { ok: false, error: '只能在地主首次出牌前明牌' }
      this.mingPaiUsed = true
      return { ok: true, state: this.getState(userId) }
    }
    if (this.phase === 'playing') {
      return this.handlePlay(userId, action, payload)
    }
    return { ok: false, error: '未知阶段' }
  }

  private handleBid(userId: string, action: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (userId !== this.players[this.bidIndex % this.players.length]) {
      return { ok: false, error: '不是你的叫牌回合' }
    }
    if (this.phase !== 'bidding') {
      return { ok: false, error: '不在叫分阶段' }
    }

    // 解析 action: 'pass' | 'bid' (payload.score = 1|2|3)
    if (action === 'pass') {
      this.bidActions.push({ userId, action: 'pass' })
      this.bidIndex++
      if (this.bidIndex >= this.players.length * this.bidRoundsTotal) {
        // 检查是否有人叫过分
        const callers = this.bidActions.filter(a => a.action === 'call')
        if (callers.length === 0) {
          // 全部pass → 重开本局（流局）：重新洗牌发牌
          this.phase = 'bidding'
          this.bombCount = 0
          this.winners = []
          this.playedCards = []
          this.playHistory = []
          this.playOrder = 0
          this.lastPlay = null
          this.passCount = 0
          // Re-deal
          const deck = shuffle(buildDeck())
          for (let i = 0; i < 3; i++) {
            this.hands.set(this.players[i], deck.slice(i * 17, (i + 1) * 17).sort((a, b) => a.rank - b.rank))
          }
          this.bottomCards = deck.slice(51, 54)
          this.bidActions = []
          this.bidIndex = 0
          this.currentBid = null
          this.currentPlayer = this.players[0]
          return { ok: true, state: this.getState(userId) }
        }
        // 最后一家叫分结束，最高分者当地主
        const highest = callers.pop()!
        this.landlord = highest.userId
        this.finalBid = highest.score ?? 1
        const hand = this.hands.get(highest.userId)!
        hand.push(...this.bottomCards)
        hand.sort((a, b) => a.rank - b.rank)
        this.phase = 'playing'
        this.currentPlayer = highest.userId
        this.lastPlay = null
        this.passCount = 0
        this.currentBid = null
        return { ok: true, state: this.getState(userId) }
      }
      this.currentPlayer = this.players[this.bidIndex % this.players.length]
      return { ok: true, state: this.getState(userId) }
    }

    if (action === 'bid') {
      const score = payload.score as number
      if (score < 1 || score > 3) {
        return { ok: false, error: '叫分只能是1/2/3分' }
      }
      if (this.currentBid !== null && score <= this.currentBid) {
        return { ok: false, error: '叫分必须高于前一家' }
      }

      this.bidActions.push({ userId, action: 'call', score })
      this.currentBid = score

      // 叫3分 → 直接当地主
      if (score === 3) {
        this.landlord = userId
        this.finalBid = 3
        const hand = this.hands.get(userId)!
        hand.push(...this.bottomCards)
        hand.sort((a, b) => a.rank - b.rank)
        this.phase = 'playing'
        this.currentPlayer = userId
        this.lastPlay = null
        this.passCount = 0
        this.currentBid = null
        return { ok: true, state: this.getState(userId) }
      }

      // 1/2分 → 继续下一家
      this.bidIndex++
      if (this.bidIndex >= this.players.length * this.bidRoundsTotal) {
        // 最后一家叫分结束，最高分者当地主
        const highest = this.bidActions.filter(a => a.action === 'call').pop()
        const landlordId = highest ? highest.userId : this.players[0]
        this.landlord = landlordId
        this.finalBid = highest?.score ?? 1
        const hand = this.hands.get(landlordId)!
        hand.push(...this.bottomCards)
        hand.sort((a, b) => a.rank - b.rank)
        this.phase = 'playing'
        this.currentPlayer = landlordId
        this.lastPlay = null
        this.passCount = 0
        this.currentBid = null
        return { ok: true, state: this.getState(userId) }
      }
      this.currentPlayer = this.players[this.bidIndex % this.players.length]
      return { ok: true, state: this.getState(userId) }
    }

    return { ok: false, error: '未知操作' }
  }

  private handlePlay(userId: string, action: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (userId !== this.currentPlayer) {
      return { ok: false, error: '不是你的回合' }
    }

    if (action === 'pass') {
      // Can't pass if leading (no last play or last play was yours)
      if (!this.lastPlay || this.lastPlay.userId === userId) {
        return { ok: false, error: '你需要出牌' }
      }
      this.passCount++
      // Record pass in history
      this.playHistory.push({ userId, type: 'pass', cards: [], isPass: true, order: this.playOrder++ })
      // Advance to next player
      this.advancePlayer()
      // If both others passed, current player leads
      if (this.passCount >= 2) {
        this.lastPlay = null
        this.passCount = 0
      }
      return { ok: true, state: this.getState(userId) }
    }

    if (action === 'play') {
      const cardIds = payload.cards as number[]
      if (!Array.isArray(cardIds) || cardIds.length === 0) {
        return { ok: false, error: '请选择要出的牌' }
      }

      const hand = this.hands.get(userId)!
      const playedCards = cardIds.map(id => hand.find(c => c.id === id)).filter(Boolean) as DouCard[]
      if (playedCards.length !== cardIds.length) {
        return { ok: false, error: '手牌中没有这些牌' }
      }

      const playType = detectCardType(playedCards)
      if (!playType) {
        return { ok: false, error: '不是合法的牌型' }
      }

      // Must beat last play (if any, and not your own)
      if (this.lastPlay && this.lastPlay.userId !== userId) {
        if (!canBeat(playType, this.lastPlay.play)) {
          return { ok: false, error: '牌型无法压过上家' }
        }
      }

      // Remove cards from hand
      this.hands.set(userId, hand.filter(c => !cardIds.includes(c.id)))
      this.playedCards.push(...playedCards)
      this.lastPlay = { userId, play: playType, cards: playedCards }
      this.passCount = 0
      // Record in play history
      this.playHistory.push({
        userId,
        type: playType.type,
        cards: playedCards.map(cardToDisplay),
        isPass: false,
        order: this.playOrder++,
      })

      // Track bombs
      if (playType.type === 'bomb' || playType.type === 'rocket') {
        this.bombCount++
      }

      // Track play count for spring/anti-spring
      if (userId === this.landlord) {
        this.landlordPlayedCount++
      } else {
        this.farmerPlayedCount++
      }

      // Check win
      if (this.hands.get(userId)!.length === 0) {
        this.phase = 'finished'
        const landlordWin = userId === this.landlord
        if (landlordWin) {
          this.winners = [this.landlord!]
        } else {
          // Farmers win — all non-landlord players
          this.winners = this.players.filter(p => p !== this.landlord)
        }

        // 计算分数
        this.calculateScore(landlordWin)

        return { ok: true, state: this.getState(userId) }
      }

      this.advancePlayer()
      return { ok: true, state: this.getState(userId) }
    }

    return { ok: false, error: '未知操作' }
  }

  private calculateScore(landlordWin: boolean) {
    const baseScore = this.finalBid || 1
    let multiplier = 1

    // 炸弹/王炸倍数
    for (let i = 0; i < this.bombCount; i++) {
      multiplier *= 2
    }

    // 明牌倍率（家规：地主亮牌 ×2，M1 R2）
    if (this.mingPaiUsed) {
      multiplier *= 2
    }

    // 春天/反春天判定
    // 春天：地主获胜且农民没有出过任何牌
    // 反春天：农民获胜且地主只出过一次牌（初始出牌）
    let spring = false
    let antiSpring = false

    if (landlordWin) {
      // 春天：农民没有出过牌（只有地主出过）
      if (this.farmerPlayedCount === 0) {
        spring = true
        multiplier *= 2
      }
    } else {
      // 反春天：地主只出过一次牌
      if (this.landlordPlayedCount <= 1) {
        antiSpring = true
        multiplier *= 2
      }
    }

    const finalScore = baseScore * multiplier

    this.score = {
      landlordWin,
      baseScore,
      multiplier,
      finalScore,
      spring,
      antiSpring,
    }
  }

  private advancePlayer() {
    const idx = this.players.indexOf(this.currentPlayer!)
    this.currentPlayer = this.players[(idx + 1) % this.players.length]
  }

  getState(userId: string): GameState {
    const myHand = this.hands.get(userId) ?? []
    return {
      gameId: 'dou',
      phase: this.phase,
      players: this.players,
      landlord: this.landlord,
      bottomCards: this.phase === 'playing' || this.phase === 'finished'
        ? this.bottomCards.map(cardToDisplay)
        : [], // hidden during bidding
      currentPlayer: this.currentPlayer,
      lastPlay: this.lastPlay
        ? {
            userId: this.lastPlay.userId,
            cards: this.lastPlay.cards.map(cardToDisplay),
            type: this.lastPlay.play.type,
          }
        : null,
            playedCards: this.playedCards.map(cardToDisplay),
      playHistory: this.playHistory,
      myHand: myHand.map(cardToDisplay),
      myHandCount: myHand.length,
      handCounts: Object.fromEntries(this.players.map(p => [p, this.hands.get(p)?.length ?? 0])),
      bidIndex: this.phase === 'bidding' ? this.bidIndex : null,
      bidActions: this.bidActions,
      currentBid: this.phase === 'bidding' ? this.currentBid : null,
      bombCount: this.bombCount,
      winners: this.winners,
      passCount: this.passCount,
      score: this.score,
      // 家规状态（M1 R2）
      canRevealHand: this.settingsMingPai && this.phase === 'playing' && this.landlord === userId && !this.mingPaiUsed && this.landlordPlayedCount === 0,
      mingPaiUsed: this.mingPaiUsed,
      bidRounds: this.bidRoundsTotal,
    }
  }

  isFinished(): boolean {
    return this.phase === 'finished'
  }

  getWinners(): string[] {
    return this.winners
  }
}
