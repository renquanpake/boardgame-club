import type { GameEngine } from './types.js'
import { shuffle } from './types.js'
import type { GameState } from '../types.js'

// 骗子酒馆 (Liar's Bar) — 纯卡牌模式
// 规则：20张固定牌池 (A×6, Q×6, K×6, Joker×2)，每人5张，1~3张出牌，左轮实弹系统
// 每位玩家拥有独立六槽弹巢和独立随机弹位，不同玩家弹位允许相同

interface LiarCard {
  id: number
  rank: string  // cards 模式: 'A','Q','K','Joker'; dice 模式: '2','3','4','5'
}

const TABLE_FACES = ['A', 'Q', 'K']
const DICE_FACES = ['2', '3', '4', '5']

// 20张固定牌池：A×6 + Q×6 + K×6 + Joker×2
function buildDeck(): LiarCard[] {
  const deck: LiarCard[] = []
  let id = 0
  for (const rank of TABLE_FACES) {
    for (let i = 0; i < 6; i++) {
      deck.push({ id: id++, rank })
    }
  }
  deck.push({ id: id++, rank: 'Joker' })
  deck.push({ id: id++, rank: 'Joker' })
  return deck
}

// 骰局骰池：2/3/4/5 各 6 枚 = 24 枚（原版 Liar's Bar 骰局）
function buildDicePool(): LiarCard[] {
  const pool: LiarCard[] = []
  let id = 0
  for (const rank of DICE_FACES) {
    for (let i = 0; i < 6; i++) {
      pool.push({ id: id++, rank })
    }
  }
  return pool
}

function cardToDisplay(c: LiarCard): Record<string, unknown> {
  return { id: c.id, rank: c.rank }
}

// 显式阶段：出牌 → 质疑后进入处罚阶段 → 结算后进入下一轮或结束
type LiarPhase = 'play' | 'penalty' | 'reveal' | 'finished'

interface PileEntry {
  userId: string
  cards: LiarCard[]
  claim: string  // cards 模式: targetFace; dice 模式: 声明点数
}

export class LiarEngine implements GameEngine {
  readonly gameId = 'liar' as const

  private players: string[] = []
  private hands: Map<string, LiarCard[]> = new Map()
  private targetFace: string = 'K'
  private currentPlayer: string | null = null
  private pile: PileEntry[] = []
  // 家规设置（design.md R1）
  private mode: 'cards' | 'dice' = 'cards'
  private cylinderSize: number = 6
  // 骰局声明：当前声明点数 + 数量（数量严格递增）
  private declaredFace: string | null = null
  private declaredCount: number = 0
  private riskSlots: Map<string, number> = new Map()   // remaining slots before elimination
  private bulletPositions: Map<string, number> = new Map()  // fixed bullet slot 1~6 per player (independent)
  private shotCount: Map<string, number> = new Map()  // total times player has pulled trigger
  private phase: LiarPhase = 'play'
  private eliminated: string[] = []
  private winners: string[] = []
  private lastChallenger: string | null = null
  private lastResult: {
    challengedUserId: string
    allMatch: boolean
    cards: LiarCard[]
    loserId: string
    eliminatedNow: boolean
    bulletHit: boolean
  } | null = null
  private totalRounds: number = 0
  private outPlayers: Set<string> = new Set()

  // ── 初始化 ──────────────────────────────────────────
  init(players: string[], _settings: Record<string, unknown>) {
    const n = players.length
    if (n < 2 || n > 4) throw new Error('骗子酒馆需要2-4名玩家')
    this.players = players

    // 家规：模式与弹巢容量（白名单校验，design.md 正确性属性 5）
    const m = _settings.mode
    this.mode = m === 'dice' ? 'dice' : 'cards'
    const cs = Number(_settings.cylinderSize)
    this.cylinderSize = cs === 8 ? 8 : 6

    // 发牌/骰：每人 5 张（枚）
    const deck = shuffle(this.mode === 'dice' ? buildDicePool() : buildDeck())
    for (let i = 0; i < n; i++) {
      this.hands.set(players[i], deck.slice(i * 5, (i + 1) * 5))
    }

    // 左轮：每名玩家独立随机弹位 1~N（不同玩家弹位允许相同）
    this.bulletPositions.clear()
    this.shotCount.clear()
    this.riskSlots.clear()
    this.outPlayers.clear()
    for (const p of players) {
      this.bulletPositions.set(p, Math.floor(Math.random() * this.cylinderSize) + 1)
      this.shotCount.set(p, 0)
      this.riskSlots.set(p, this.cylinderSize)
    }

    // 初始声明状态与先手
    this.declaredFace = null
    this.declaredCount = 0
    this.targetFace = this.mode === 'dice' ? DICE_FACES[0] : TABLE_FACES[Math.floor(Math.random() * TABLE_FACES.length)]
    this.currentPlayer = players[Math.floor(Math.random() * n)]
    this.pile = []
    this.phase = 'play'
    this.eliminated = []
    this.winners = []
    this.lastChallenger = null
    this.lastResult = null
    this.totalRounds = 0
  }

  // ── 主入口 ──────────────────────────────────────────
  submitAction(userId: string, action: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (!this.players.includes(userId)) return { ok: false, error: '不在游戏中' }
    if (this.phase === 'finished') return { ok: false, error: '游戏已结束' }

    if (action === 'play')    return this.handlePlay(userId, payload)
    if (action === 'challenge') return this.handleChallenge(userId)
    if (action === 'pull-trigger') return this.handlePullTrigger(userId)
    if (action === 'next-round') return this.nextRound(userId)

    return { ok: false, error: '未知操作' }
  }

  // ── 出牌 ────────────────────────────────────────────
  private handlePlay(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'play')          return { ok: false, error: '不在出牌阶段' }
    if (userId !== this.currentPlayer)  return { ok: false, error: '不是你的回合' }
    if (this.eliminated.includes(userId)) return { ok: false, error: '你已被淘汰' }
    if (this.outOfCards(userId))        return { ok: false, error: '你已没有手牌，必须质疑' }

    const cardIds = payload.cardIds as number[] | undefined
    if (!Array.isArray(cardIds) || cardIds.length === 0)
      return { ok: false, error: '请选择要出的牌' }
    if (cardIds.length < 1 || cardIds.length > 3)
      return { ok: false, error: '每次只能出1~3张牌' }

    const hand = this.hands.get(userId)!
    const playedCards = cardIds.map(id => hand.find(c => c.id === id)).filter(Boolean) as LiarCard[]
    if (playedCards.length !== cardIds.length)
      return { ok: false, error: '手牌中没有这些牌' }

    // 骰局：出牌者须声明点数与数量，数量严格递增（原版加注规则）
    let claim = this.targetFace
    if (this.mode === 'dice') {
      const face = String(payload.declaredFace ?? '')
      const count = Number(payload.declaredCount ?? 0)
      if (!DICE_FACES.includes(face))
        return { ok: false, error: '请声明有效点数（2/3/4/5）' }
      if (!Number.isInteger(count) || count < 1 || count > 20)
        return { ok: false, error: '声明数量非法' }
      if (count <= this.declaredCount)
        return { ok: false, error: `声明数量必须大于 ${this.declaredCount}` }
      this.declaredFace = face
      this.declaredCount = count
      claim = face
    }

    // 移除手牌
    this.hands.set(userId, hand.filter(c => !cardIds.includes(c.id)))

    // 存入桌面缓存（扣牌）
    this.pile.push({ userId, cards: playedCards, claim: this.targetFace })

    // 检查是否清空手牌 → 标记离场（退出当前小局，不参与后续质疑）
    if (this.hands.get(userId)!.length === 0) {
      this.outPlayers.add(userId)
    }

    // 下家（跳过已出完手牌的玩家）
    this.currentPlayer = this.nextActivePlayer(userId)
    return { ok: true, state: this.getState(userId) }
  }

  // ── 质疑：进入处罚阶段（不立即结算） ────────────────
  private handleChallenge(userId: string): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'play')          return { ok: false, error: '不在出牌阶段' }
    if (userId !== this.currentPlayer)  return { ok: false, error: '不是你的回合' }
    if (this.pile.length === 0) {
        return { ok: false, error: '没有可质疑的出牌' }
    }

    // 只能质疑上家
    const lastPlay = this.pile[this.pile.length - 1]
    this.lastChallenger = userId

    // 判定诚实性
    // cards 模式：每张牌为有效牌 = 本局桌牌 或 Joker
    // dice 模式：统计牌堆中声明点数的总数，总数 ≥ 声明数量 → 质疑者输（原版规则）
    let allMatch: boolean
    if (this.mode === 'dice') {
      const allDice = this.pile.flatMap(e => e.cards)
      const hitTotal = allDice.filter(c => c.rank === this.declaredFace).length
      allMatch = hitTotal >= this.declaredCount
    } else {
      allMatch = lastPlay.cards.every(c => c.rank === this.targetFace || c.rank === 'Joker')
    }
    const loserId = allMatch ? userId : lastPlay.userId

    // 进入处罚阶段，等待 pull-trigger 动作结算
    this.phase = 'penalty'
    this.lastResult = {
      challengedUserId: lastPlay.userId,
      allMatch,
      cards: lastPlay.cards,
      loserId,
      eliminatedNow: false,
      bulletHit: false,
    }

    return { ok: true, state: this.getState(userId) }
  }

  // ── 扣动扳机：结算处罚 ──────────────────────────────
  private handlePullTrigger(userId: string): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'penalty') return { ok: false, error: '不在处罚阶段' }
    if (!this.lastResult) return { ok: false, error: '无处罚待结算' }

    const loserId = this.lastResult.loserId
    // 任何玩家都可以触发（前端动画完成后由当前操作者触发）
    this.shotCount.set(loserId, (this.shotCount.get(loserId) ?? 0) + 1)
    const bulletPos = this.bulletPositions.get(loserId)!
    const shots = this.shotCount.get(loserId)!
    const bulletHit = shots >= bulletPos

    this.lastResult.bulletHit = bulletHit
    this.lastResult.eliminatedNow = bulletHit

    if (bulletHit) {
      this.eliminated.push(loserId)
      // Reset shot count for eliminated player
      this.riskSlots.set(loserId, 0)
    } else {
      // Survived — update risk slots
      this.riskSlots.set(loserId, bulletPos - shots)
    }

    // 进入揭示阶段
    this.phase = 'reveal'

    // 胜负检查（outPlayers 也算离场）
    const alive = this.players.filter(p => !this.eliminated.includes(p) && !this.outPlayers.has(p))
    if (alive.length <= 1) {
      this.phase = 'finished'
      this.winners = alive
      this.pile = []
      return { ok: true, state: this.getState(userId) }
    }

    return { ok: true, state: this.getState(userId) }
  }

  // ── 下一轮（从揭示阶段恢复到出牌） ──────────────────
  private nextRound(userId: string): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'reveal') return { ok: false, error: '不在揭示阶段' }

    // ── 小局重置 ──
    this.totalRounds++
    this.pile = []
    this.outPlayers.clear()

    if (this.mode === 'dice') {
      // 骰局：全部重掷（每人独立 5 枚），声明清零，出牌者即声明者
      const pool = shuffle(buildDicePool())
      for (let i = 0; i < this.players.length; i++) {
        this.hands.set(this.players[i], pool.slice(i * 5, (i + 1) * 5))
      }
      this.declaredFace = null
      this.declaredCount = 0
    } else {
      this.targetFace = TABLE_FACES[Math.floor(Math.random() * TABLE_FACES.length)]
    }

    // 失败者先手（若存活），否则下一个存活玩家
    const loserId = this.lastResult?.loserId
    if (loserId && !this.eliminated.includes(loserId)) {
      this.currentPlayer = loserId
    } else {
      this.currentPlayer = this.nextActivePlayer(this.players.find(p => !this.eliminated.includes(p))!)
    }

    this.phase = 'play'
    return { ok: true, state: this.getState(userId) }
  }

  // ── 工具函数 ────────────────────────────────────────
  private outOfCards(userId: string): boolean {
    return (this.hands.get(userId) ?? []).length === 0
  }

  private nextActivePlayer(from: string): string {
    const active = this.players.filter(p => !this.eliminated.includes(p) && !this.outPlayers.has(p))
    if (active.length === 0) {
      // All players out of cards — shouldn't happen but handle gracefully
      return this.players.find(p => !this.eliminated.includes(p)) ?? this.players[0]
    }
    const idx = active.indexOf(from)
    if (idx === -1) return active[0]
    return active[(idx + 1) % active.length]
  }

  // ── 状态 ────────────────────────────────────────────
  getState(userId: string): GameState {
    const myHand = this.hands.get(userId) ?? []
    const myRisk = this.riskSlots.get(userId) ?? 0
    const myBulletPos = this.bulletPositions.get(userId) ?? 0
    const alive = this.players.filter(p => !this.eliminated.includes(p))

    return {
      gameId: 'liar',
      phase: this.phase,
      players: this.players,
      targetFace: this.targetFace,
      currentPlayer: this.currentPlayer,
      pile: this.pile.map(p => ({
        userId: p.userId,
        cardCount: p.cards.length,
        claim: p.claim,
        // Only reveal cards if they've been challenged (in penalty/reveal phase)
        cards: (this.phase === 'penalty' || this.phase === 'reveal' || this.phase === 'finished') && this.lastResult && this.lastResult.challengedUserId === p.userId
          ? p.cards.map(cardToDisplay)
          : p.cards.map(c => ({ id: c.id, rank: '?' })),
      })),
      myHand: myHand.map(cardToDisplay),
      myHandCount: myHand.length,
      handCounts: Object.fromEntries(this.players.map(p => [p, this.hands.get(p)?.length ?? 0])),
      riskSlots: Object.fromEntries(this.players.map(p => [p, this.riskSlots.get(p) ?? 0])),
      myRiskSlots: myRisk,
      eliminated: this.eliminated,
      lastResult: this.lastResult,
      lastChallenger: this.lastChallenger,
      winners: this.winners,
      totalRounds: this.totalRounds,
      // 隐私保护：只发送请求玩家自己的弹位，其他玩家弹位不可见
      myBulletPosition: myBulletPos,
      shotCount: Object.fromEntries(this.players.map(p => [p, this.shotCount.get(p) ?? 0])),
      alivePlayers: alive,
      outPlayers: [...this.outPlayers],
      // 家规与骰局声明状态
      mode: this.mode,
      cylinderSize: this.cylinderSize,
      declaredFace: this.declaredFace,
      declaredCount: this.declaredCount,
    }
  }

  isFinished(): boolean { return this.phase === 'finished' }
  getWinners(): string[] { return this.winners }
}
