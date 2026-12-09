import type { GameEngine } from './types.js'
import { shuffle } from './types.js'
import type { GameState } from '../types.js'

// 谁是卧底 (Who is the Undercover) — 4-12 players

type SpyRole = 'civilian' | 'undercover' | 'whiteboard'

interface WordPair {
  civilian: string
  undercover: string
}

const WORD_BANK: WordPair[] = [
  { civilian: '牛奶', undercover: '豆浆' },
  { civilian: '手机', undercover: '平板' },
  { civilian: '玫瑰', undercover: '月季' },
  { civilian: '高铁', undercover: '火车' },
  { civilian: '汉堡', undercover: '三明治' },
  { civilian: '篮球', undercover: '排球' },
  { civilian: '咖啡', undercover: '可可' },
  { civilian: '蝴蝶', undercover: '蜜蜂' },
  { civilian: '钢琴', undercover: '手风琴' },
  { civilian: '饺子', undercover: '馄饨' },
  { civilian: '橙子', undercover: '橘子' },
  { civilian: '微信', undercover: 'QQ' },
  { civilian: '空调', undercover: '风扇' },
  { civilian: '地铁', undercover: '公交' },
  { civilian: '啤酒', undercover: '香槟' },
  { civilian: '蜘蛛侠', undercover: '蝙蝠侠' },
  { civilian: '口红', undercover: '胭脂' },
  { civilian: '汉堡', undercover: '披萨' },
  { civilian: '冬奥会', undercover: '亚运会' },
  { civilian: '抖音', undercover: '快手' },
]

type SpyPhase = 'describe' | 'vote' | 'reveal' | 'tie-break' | 'whiteboard-guess' | 'finished'

// 人数分配表（参考常见桌游规则）
// 4-5人: 1卧底, 0白板
// 6-7人: 2卧底, 0白板
// 8-9人: 2卧底, 1白板(可选)
// 10-12人: 3卧底, 1白板(可选)
function getUndercoverCount(n: number): number {
  if (n <= 5) return 1
  if (n <= 9) return 2
  return Math.min(3, Math.floor(n / 4))
}

export class SpyEngine implements GameEngine {
  readonly gameId = 'spy' as const

  private players: string[] = []
  private wordPair: WordPair = WORD_BANK[0]
  private roles: Map<string, SpyRole> = new Map()
  private phase: SpyPhase = 'describe'
  private currentRound: number = 0
  private describeIndex: number = 0
  private descriptions: { round: number; userId: string; text: string }[] = []
  private votes: Map<string, string> = new Map() // voter -> targetId
  private eliminated: string[] = []
  private winners: string[] = []
  private voteResult: { targetId: string; count: number; tied: boolean; tiedPlayers?: string[] } | null = null
  private useWhiteboard: boolean = false
  private tieBreakCandidates: string[] = []
  private tieBreakDescriptions: { userId: string; text: string }[] = []
  private tieBreakVotes: Map<string, string> = new Map()
  private tieBreakDescribeIndex: number = 0
  private whiteboardPlayer: string | null = null
  private whiteboardGuess: string | null = null
  private whiteboardGuessCorrect: boolean | null = null

  init(players: string[], settings: Record<string, unknown>) {
    const n = players.length
    if (n < 4 || n > 12) throw new Error('谁是卧底需要4-12名玩家')
    this.players = players
    this.phase = 'describe'
    this.currentRound = 0
    this.describeIndex = 0
    this.descriptions = []
    this.votes = new Map()
    this.eliminated = []
    this.winners = []
    this.voteResult = null
    this.tieBreakCandidates = []
    this.tieBreakDescriptions = []
    this.tieBreakVotes = new Map()
    this.tieBreakDescribeIndex = 0
    this.whiteboardPlayer = null
    this.whiteboardGuess = null
    this.whiteboardGuessCorrect = null

    // 白板仅8人以上可选
    this.useWhiteboard = settings.whiteboard === true && n >= 8

    // 家规：卧底数量覆盖（白名单 1~3 且不超过自动值上限）与自定义词组（M1 R5）
    const autoCount = getUndercoverCount(n)
    const sc = Number(settings.spyCount)
    const undercoverCount = Number.isInteger(sc) && sc >= 1 && sc <= 3 && sc <= Math.max(autoCount, Math.floor(n / 2) - 1)
      ? sc
      : autoCount

    const cw = settings.customWords as { civilian?: unknown; undercover?: unknown } | undefined
    if (
      cw && typeof cw.civilian === 'string' && cw.civilian.trim().length > 0 && cw.civilian.length <= 12 &&
      typeof cw.undercover === 'string' && cw.undercover.trim().length > 0 && cw.undercover.length <= 12 &&
      cw.civilian.trim() !== cw.undercover.trim()
    ) {
      this.wordPair = { civilian: cw.civilian.trim(), undercover: cw.undercover.trim() }
    } else {
      this.wordPair = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)]
    }

    // Assign roles
    const shuffled = shuffle(players)

    const roleAssignments: SpyRole[] = []
    for (let i = 0; i < undercoverCount; i++) roleAssignments.push('undercover')
    if (this.useWhiteboard) roleAssignments.push('whiteboard')
    while (roleAssignments.length < n) roleAssignments.push('civilian')

    const shuffledRoles = shuffle(roleAssignments)
    for (let i = 0; i < n; i++) {
      this.roles.set(shuffled[i], shuffledRoles[i])
      if (shuffledRoles[i] === 'whiteboard') {
        this.whiteboardPlayer = shuffled[i]
      }
    }
  }

  submitAction(userId: string, action: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (!this.players.includes(userId)) return { ok: false, error: '不在游戏中' }
    if (this.phase === 'finished') return { ok: false, error: '游戏已结束' }

    if (action === 'describe') {
      if (this.phase === 'describe') return this.handleDescribe(userId, payload)
      if (this.phase === 'tie-break') return this.handleTieBreakDescribe(userId, payload)
    }
    if (action === 'vote') {
      if (this.phase === 'vote') return this.handleVote(userId, payload)
      if (this.phase === 'tie-break') return this.handleTieBreakVote(userId, payload)
    }
    if (action === 'next-round') {
      return this.handleNextRound(userId)
    }
    if (action === 'guess-word') {
      return this.handleGuessWord(userId, payload)
    }

    return { ok: false, error: '未知操作' }
  }

  private handleDescribe(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'describe') return { ok: false, error: '不在发言阶段' }
    if (this.eliminated.includes(userId)) return { ok: false, error: '你已被淘汰' }
    if (userId !== this.players[this.describeIndex]) return { ok: false, error: '不是你的发言回合' }

    // Check if already described this round
    const alreadyDescribed = this.descriptions.some(
      d => d.round === this.currentRound && d.userId === userId
    )
    if (alreadyDescribed) return { ok: false, error: '你已经发言过了' }

    const text = payload.text as string
    if (!text || !text.trim()) return { ok: false, error: '请输入描述' }

    this.descriptions.push({ round: this.currentRound, userId, text: text.trim() })

    // Advance to next player (skip eliminated)
    this.advanceDescribeIndex()

    // Check if all alive players have described
    const alivePlayers = this.players.filter(p => !this.eliminated.includes(p))
    const describedThisRound = this.descriptions.filter(d => d.round === this.currentRound).length
    if (describedThisRound >= alivePlayers.length) {
      this.phase = 'vote'
      this.votes = new Map()
    }

    return { ok: true, state: this.getState(userId) }
  }

  private advanceDescribeIndex() {
    const alivePlayers = this.players.filter(p => !this.eliminated.includes(p))
    const currentIdx = alivePlayers.indexOf(this.players[this.describeIndex])
    this.describeIndex = this.players.indexOf(alivePlayers[(currentIdx + 1) % alivePlayers.length])
  }

  private handleVote(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'vote') return { ok: false, error: '不在投票阶段' }
    if (this.eliminated.includes(userId)) return { ok: false, error: '你已被淘汰，不能投票' }
    if (this.votes.has(userId)) return { ok: false, error: '你已经投过票' }

    const targetId = payload.targetId as string
    if (!targetId) return { ok: false, error: '请选择投票目标' }
    if (targetId === userId) return { ok: false, error: '不能投自己' }
    if (this.eliminated.includes(targetId)) return { ok: false, error: '不能投已淘汰的玩家' }
    if (!this.players.includes(targetId)) return { ok: false, error: '目标不在游戏中' }

    this.votes.set(userId, targetId)

    // Check if all alive players voted
    const alivePlayers = this.players.filter(p => !this.eliminated.includes(p))
    if (this.votes.size >= alivePlayers.length) {
      this.tallyVotes()
    }

    return { ok: true, state: this.getState(userId) }
  }

  private tallyVotes() {
    const voteCounts: Map<string, number> = new Map()
    for (const target of this.votes.values()) {
      voteCounts.set(target, (voteCounts.get(target) ?? 0) + 1)
    }

    const maxVotes = Math.max(...voteCounts.values())
    const topVoted = [...voteCounts.entries()].filter(([, c]) => c === maxVotes).map(([id]) => id)

    if (topVoted.length > 1) {
      // 平票 → 进入平票加赛阶段
      this.voteResult = { targetId: topVoted[0], count: maxVotes, tied: true, tiedPlayers: topVoted }
      this.tieBreakCandidates = topVoted
      this.tieBreakDescriptions = []
      this.tieBreakVotes = new Map()
      this.tieBreakDescribeIndex = this.players.indexOf(topVoted[0])
      this.phase = 'tie-break'
    } else {
      this.voteResult = { targetId: topVoted[0], count: maxVotes, tied: false }
      this.eliminatePlayer(topVoted[0])
    }
  }

  // ── 平票加赛：候选人重新发言，全体重投 ──────────────
  private handleTieBreakDescribe(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'tie-break') return { ok: false, error: '不在平票加赛阶段' }
    if (!this.tieBreakCandidates.includes(userId)) return { ok: false, error: '你不是平票候选人' }
    if (this.tieBreakDescriptions.some(d => d.userId === userId)) return { ok: false, error: '你已经发言过了' }
    if (userId !== this.players[this.tieBreakDescribeIndex]) return { ok: false, error: '不是你的发言回合' }

    const text = payload.text as string
    if (!text || !text.trim()) return { ok: false, error: '请输入描述' }

    this.tieBreakDescriptions.push({ userId, text: text.trim() })

    // Advance to next candidate
    const currentIdx = this.tieBreakCandidates.indexOf(userId)
    if (currentIdx >= 0 && currentIdx < this.tieBreakCandidates.length - 1) {
      this.tieBreakDescribeIndex = this.players.indexOf(this.tieBreakCandidates[currentIdx + 1])
    }

    // All candidates described → vote
    if (this.tieBreakDescriptions.length >= this.tieBreakCandidates.length) {
      this.phase = 'tie-break'
      // Now all alive non-eliminated players vote among candidates only
      // We reuse the vote action but check phase === 'tie-break'
    }

    return { ok: true, state: this.getState(userId) }
  }

  private handleTieBreakVote(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'tie-break') return { ok: false, error: '不在平票加赛阶段' }
    // Candidates must have all described before voting
    if (this.tieBreakDescriptions.length < this.tieBreakCandidates.length) {
      return { ok: false, error: '候选人尚未全部发言' }
    }
    if (this.eliminated.includes(userId)) return { ok: false, error: '你已被淘汰，不能投票' }
    if (this.tieBreakVotes.has(userId)) return { ok: false, error: '你已经投过票' }

    const targetId = payload.targetId as string
    if (!targetId) return { ok: false, error: '请选择投票目标' }
    if (!this.tieBreakCandidates.includes(targetId)) return { ok: false, error: '只能投平票候选人' }

    this.tieBreakVotes.set(userId, targetId)

    const alivePlayers = this.players.filter(p => !this.eliminated.includes(p))
    if (this.tieBreakVotes.size >= alivePlayers.length) {
      // Tally tie-break votes
      const voteCounts: Map<string, number> = new Map()
      for (const target of this.tieBreakVotes.values()) {
        voteCounts.set(target, (voteCounts.get(target) ?? 0) + 1)
      }
      const maxVotes = Math.max(...voteCounts.values())
      const topVoted = [...voteCounts.entries()].filter(([, c]) => c === maxVotes).map(([id]) => id)

      if (topVoted.length > 1) {
        // Still tied — eliminate the one with most votes from previous round (deterministic)
        // Actually per task: "不得随机淘汰" — we keep the candidate with most total votes
        // If still tied, eliminate all tied candidates
        for (const id of topVoted) {
          this.eliminatePlayer(id)
        }
      } else {
        this.eliminatePlayer(topVoted[0])
      }
    }

    return { ok: true, state: this.getState(userId) }
  }

  // ── 淘汰玩家并检查白板猜词 ──────────────────────────
  private eliminatePlayer(playerId: string) {
    if (this.eliminated.includes(playerId)) return
    this.eliminated.push(playerId)
    this.voteResult = { targetId: playerId, count: 0, tied: false }

    // 白板被淘汰时获得一次猜词机会
    if (this.roles.get(playerId) === 'whiteboard') {
      this.phase = 'whiteboard-guess'
      return
    }

    this.checkWinCondition()
  }

  private handleGuessWord(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'whiteboard-guess') return { ok: false, error: '不在白板猜词阶段' }
    // The eliminated whiteboard player guesses
    if (userId !== this.eliminated[this.eliminated.length - 1]) {
      return { ok: false, error: '只有被淘汰的白板玩家可以猜词' }
    }
    if (this.roles.get(userId) !== 'whiteboard') {
      return { ok: false, error: '你不是白板玩家' }
    }

    const guess = payload.word as string
    if (!guess || !guess.trim()) return { ok: false, error: '请输入猜测的词' }

    this.whiteboardGuess = guess.trim()
    this.whiteboardGuessCorrect = this.whiteboardGuess === this.wordPair.civilian

    if (this.whiteboardGuessCorrect) {
      // 白板猜对 → 白板单独获胜
      this.phase = 'finished'
      this.winners = [userId]
    } else {
      // 白板猜错 → 继续游戏
      this.checkWinCondition()
    }

    return { ok: true, state: this.getState(userId) }
  }

  private checkWinCondition() {
    const alivePlayers = this.players.filter(p => !this.eliminated.includes(p))
    const aliveUndercover = alivePlayers.filter(p => this.roles.get(p) === 'undercover')
    const aliveCivilians = alivePlayers.filter(p => this.roles.get(p) === 'civilian')
    const aliveWhiteboard = alivePlayers.filter(p => this.roles.get(p) === 'whiteboard')

    if (aliveUndercover.length === 0) {
      // 平民胜利（包括白板如果存活）
      this.phase = 'finished'
      this.winners = [...aliveCivilians, ...aliveWhiteboard]
    } else if (aliveUndercover.length >= aliveCivilians.length + aliveWhiteboard.length) {
      // 卧底胜利
      this.phase = 'finished'
      this.winners = this.players.filter(p => this.roles.get(p) === 'undercover')
    } else {
      // 继续游戏 → 进入揭示阶段
      this.phase = 'reveal'
    }
  }

  private handleNextRound(userId: string): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'reveal') return { ok: false, error: '不在揭示阶段' }

    // Start next round
    this.currentRound++
    this.phase = 'describe'
    this.votes = new Map()
    this.voteResult = null
    this.tieBreakCandidates = []
    this.tieBreakDescriptions = []
    this.tieBreakVotes = new Map()
    // Set describeIndex to first alive player
    const alivePlayers = this.players.filter(p => !this.eliminated.includes(p))
    this.describeIndex = this.players.indexOf(alivePlayers[0])

    return { ok: true, state: this.getState(userId) }
  }

  getState(userId: string): GameState {
    const role = this.roles.get(userId)
    let myWord: string | null = null
    if (role === 'civilian') myWord = this.wordPair.civilian
    else if (role === 'undercover') myWord = this.wordPair.undercover
    else if (role === 'whiteboard') myWord = null

    const alivePlayers = this.players.filter(p => !this.eliminated.includes(p))

    return {
      gameId: 'spy',
      phase: this.phase,
      players: this.players,
      myRole: role,
      myWord,
      currentRound: this.currentRound,
      describeIndex: this.players[this.describeIndex],
      descriptions: this.descriptions,
      votes: this.phase === 'reveal' || this.phase === 'finished'
        ? Object.fromEntries(this.votes) // reveal votes after voting
        : Object.fromEntries([...this.votes.keys()].map(k => [k, null])), // hide targets during voting
      voteResult: this.voteResult,
      eliminated: this.eliminated,
      alivePlayers,
      winners: this.winners,
      allRoles: this.phase === 'finished' ? Object.fromEntries(this.roles) : null,
      // 平票加赛信息
      tieBreakCandidates: this.phase === 'tie-break' ? this.tieBreakCandidates : [],
      tieBreakDescriptions: this.phase === 'tie-break' ? this.tieBreakDescriptions : [],
      tieBreakDescribeIndex: this.phase === 'tie-break' ? this.players[this.tieBreakDescribeIndex] : null,
      // 白板猜词信息
      whiteboardGuess: this.whiteboardGuess,
      whiteboardGuessCorrect: this.whiteboardGuessCorrect,
    }
  }

  isFinished(): boolean {
    return this.phase === 'finished'
  }

  getWinners(): string[] {
    return this.winners
  }
}
