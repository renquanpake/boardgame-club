import type { GameEngine } from './types.js'
import { shuffle } from './types.js'
import type { GameState } from '../types.js'

// 阿瓦隆 (The Resistance: Avalon) — 5-10 players

type Role =
  | 'merlin' | 'assassin' | 'loyal-servant' | 'minion'
  | 'percival' | 'morgana' | 'mordred' | 'oberon'

type Phase = 'night' | 'proposal' | 'vote' | 'mission' | 'assassin' | 'finished'

interface MissionResult {
  mission: number
  team: string[]
  fails: number
  success: boolean
}

// Player count config
const GOOD_EVIL: Record<number, { good: number; evil: number }> = {
  5: { good: 3, evil: 2 },
  6: { good: 4, evil: 2 },
  7: { good: 4, evil: 3 },
  8: { good: 5, evil: 3 },
  9: { good: 6, evil: 3 },
  10: { good: 6, evil: 4 },
}

const MISSION_SIZES: Record<number, number[]> = {
  5: [2, 3, 2, 3, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
}

const EVIL_ROLES: Role[] = ['assassin', 'minion', 'morgana', 'mordred', 'oberon']
const GOOD_ROLES: Role[] = ['merlin', 'loyal-servant', 'percival']

function isEvil(role: Role): boolean {
  return EVIL_ROLES.includes(role)
}

export class AvalonEngine implements GameEngine {
  readonly gameId = 'avalon' as const

  private players: string[] = []
  private roles: Map<string, Role> = new Map()
  private leader: string | null = null
  private leaderOrder: string[] = []
  private mission: number = 0
  private phase: Phase = 'night'
  private proposal: { team: string[]; votes: Map<string, boolean> } | null = null
  private missionActions: Map<string, boolean> = new Map() // userId -> success
  private missionResults: MissionResult[] = []
  private consecutiveRejections: number = 0
  private assassinTarget: string | null = null
  private evilWins: boolean = false
  private winners: string[] = []
  private nightInfo: Map<string, Record<string, unknown>> = new Map() // per-user night info

  init(players: string[], settings: Record<string, unknown>) {
    const n = players.length
    if (n < 5 || n > 10) throw new Error('阿瓦隆需要5-10名玩家')
    this.players = players

    const config = GOOD_EVIL[n]
    // 基础版只包含：梅林、刺客、忠臣、爪牙。不默认加入派西维尔、莫甘娜、莫德雷德、奥伯伦
    const usePercival = settings.percival === true
    const useMorgana = settings.morgana === true
    const useMordred = settings.mordred === true
    const useOberon = settings.oberon === true

    // Build role pool
    const evilRoles: Role[] = ['assassin']
    const goodRoles: Role[] = ['merlin']

    // Add optional evil roles up to evil count - 1 (assassin already included)
    const optionalEvil: Role[] = []
    if (useMorgana) optionalEvil.push('morgana')
    if (useMordred) optionalEvil.push('mordred')
    if (useOberon) optionalEvil.push('oberon')

    const remainingEvil = config.evil - 1 // -1 for assassin
    const shuffledEvil = shuffle(optionalEvil)
    for (let i = 0; i < Math.min(remainingEvil, shuffledEvil.length); i++) {
      evilRoles.push(shuffledEvil[i])
    }
    // Fill remaining evil with minions
    while (evilRoles.length < config.evil) evilRoles.push('minion')

    // Add optional good roles
    if (usePercival) goodRoles.push('percival')

    // Fill remaining good with loyal servants
    while (goodRoles.length < config.good) goodRoles.push('loyal-servant')

    const allRoles = shuffle([...evilRoles, ...goodRoles])
    const shuffledPlayers = shuffle(players)
    for (let i = 0; i < n; i++) {
      this.roles.set(shuffledPlayers[i], allRoles[i])
    }

    // Setup leader order
    this.leaderOrder = shuffledPlayers
    this.leader = this.leaderOrder[0]
    this.mission = 0
    this.phase = 'night'
    this.proposal = null
    this.missionActions = new Map()
    this.missionResults = []
    this.consecutiveRejections = 0
    this.assassinTarget = null
    this.evilWins = false
    this.winners = []
    this.nightInfo = new Map()

    this.computeNightInfo()
  }

  private computeNightInfo() {
    const evilPlayers = this.players.filter(p => isEvil(this.roles.get(p)!))
    const evilVisible = this.players.filter(p => {
      const r = this.roles.get(p)!
      return isEvil(r) && r !== 'oberon' // Oberon doesn't see other evil
    })

    for (const p of this.players) {
      const role = this.roles.get(p)!
      const info: Record<string, unknown> = { role }

      if (isEvil(role) && role !== 'oberon') {
        // Evil (except Oberon) see other evil (except Oberon)
        info.evilPlayers = evilVisible.filter(e => e !== p)
      }

      if (role === 'merlin') {
        // Merlin sees evil (except Mordred)
        info.evilPlayers = evilPlayers.filter(e => this.roles.get(e) !== 'mordred')
      }

      if (role === 'percival') {
        // Percival sees Merlin and Morgana (but doesn't know which)
        info.percivalSees = this.players.filter(p2 => {
          const r2 = this.roles.get(p2)!
          return r2 === 'merlin' || r2 === 'morgana'
        })
      }

      this.nightInfo.set(p, info)
    }
  }

  submitAction(userId: string, action: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (!this.players.includes(userId)) return { ok: false, error: '不在游戏中' }
    if (this.phase === 'finished') return { ok: false, error: '游戏已结束' }

    if (action === 'start') {
      if (this.phase !== 'night') return { ok: false, error: '不在夜晚阶段' }
      this.phase = 'proposal'
      return { ok: true, state: this.getState(userId) }
    }

    if (action === 'propose') {
      return this.handlePropose(userId, payload)
    }

    if (action === 'vote') {
      return this.handleVote(userId, payload)
    }

    if (action === 'mission' || action === 'mission-action') {
      return this.handleMissionAction(userId, payload)
    }

    if (action === 'assassinate') {
      return this.handleAssassinate(userId, payload)
    }

    return { ok: false, error: '未知操作' }
  }

  private handlePropose(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'proposal') return { ok: false, error: '不在提名阶段' }
    if (userId !== this.leader) return { ok: false, error: '只有队长可以提名' }

    const team = payload.team as string[]
    if (!Array.isArray(team)) return { ok: false, error: '请选择队伍' }

    const missionSize = MISSION_SIZES[this.players.length][this.mission]
    if (team.length !== missionSize) return { ok: false, error: `队伍需要${missionSize}人` }

    if (team.some(t => !this.players.includes(t))) return { ok: false, error: '队伍中有不在游戏的玩家' }

    this.proposal = { team, votes: new Map() }
    this.phase = 'vote'
    return { ok: true, state: this.getState(userId) }
  }

  private handleVote(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'vote' || !this.proposal) return { ok: false, error: '不在投票阶段' }
    if (this.proposal.votes.has(userId)) return { ok: false, error: '你已经投过票' }

    const approve = payload.approve as boolean
    this.proposal.votes.set(userId, approve)

    // Check if all voted
    if (this.proposal.votes.size >= this.players.length) {
      const approvals = [...this.proposal.votes.values()].filter(v => v).length
      const approved = approvals > this.players.length / 2

      if (approved) {
        this.phase = 'mission'
        this.consecutiveRejections = 0
      } else {
        // Rejected — pass leadership
        this.consecutiveRejections++
        if (this.consecutiveRejections >= 5) {
          // Evil wins by consecutive rejections
          this.phase = 'finished'
          this.evilWins = true
          this.winners = this.players.filter(p => isEvil(this.roles.get(p)!))
          return { ok: true, state: this.getState(userId) }
        }
        this.advanceLeader()
        this.phase = 'proposal'
        this.proposal = null
      }
    }

    return { ok: true, state: this.getState(userId) }
  }

  private handleMissionAction(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'mission' || !this.proposal) return { ok: false, error: '不在任务阶段' }
    if (!this.proposal.team.includes(userId)) return { ok: false, error: '你不在任务队伍中' }
    if (this.missionActions.has(userId)) return { ok: false, error: '你已经行动过' }

    const role = this.roles.get(userId)!
    const success = payload.success as boolean

    // Evil can choose fail or success; good must choose success
    if (!isEvil(role) && !success) {
      return { ok: false, error: '好人只能选择成功' }
    }

    this.missionActions.set(userId, success)

    // Check if all team members acted
    if (this.missionActions.size >= this.proposal.team.length) {
      const fails = [...this.missionActions.values()].filter(v => !v).length
      // 7+ players, 4th mission needs 2 fails
      const requiredFails = (this.players.length >= 7 && this.mission === 3) ? 2 : 1
      const missionSuccess = fails < requiredFails

      this.missionResults.push({
        mission: this.mission,
        team: [...this.proposal.team],
        fails,
        success: missionSuccess,
      })

      this.missionActions = new Map()
      this.proposal = null

      // Check win conditions
      const successes = this.missionResults.filter(r => r.success).length
      const failures = this.missionResults.filter(r => !r.success).length

      if (successes >= 3) {
        // Good wins missions — assassin phase
        this.phase = 'assassin'
        return { ok: true, state: this.getState(userId) }
      }
      if (failures >= 3) {
        // Evil wins
        this.phase = 'finished'
        this.evilWins = true
        this.winners = this.players.filter(p => isEvil(this.roles.get(p)!))
        return { ok: true, state: this.getState(userId) }
      }

      // Next mission
      this.mission++
      this.advanceLeader()
      this.phase = 'proposal'
    }

    return { ok: true, state: this.getState(userId) }
  }

  private handleAssassinate(userId: string, payload: Record<string, unknown>): { ok: true; state: GameState } | { ok: false; error: string } {
    if (this.phase !== 'assassin') return { ok: false, error: '不在刺杀阶段' }
    const role = this.roles.get(userId)!
    if (role !== 'assassin') return { ok: false, error: '只有刺客可以刺杀' }

    const targetId = payload.targetId as string
    if (!targetId || !this.players.includes(targetId)) return { ok: false, error: '请选择刺杀目标' }

    this.assassinTarget = targetId
    const targetRole = this.roles.get(targetId)!

    this.phase = 'finished'
    if (targetRole === 'merlin') {
      // Evil wins
      this.evilWins = true
      this.winners = this.players.filter(p => isEvil(this.roles.get(p)!))
    } else {
      // Good wins
      this.evilWins = false
      this.winners = this.players.filter(p => !isEvil(this.roles.get(p)!))
    }

    return { ok: true, state: this.getState(userId) }
  }

  private advanceLeader() {
    const idx = this.leaderOrder.indexOf(this.leader!)
    this.leader = this.leaderOrder[(idx + 1) % this.leaderOrder.length]
  }

  getState(userId: string): GameState {
    const role = this.roles.get(userId)
    const nightInfo = this.nightInfo.get(userId) ?? {}
    // ponytail: hide vote details during vote phase to prevent leaking
    const proposalVotes = (this.proposal && this.phase !== 'vote') ? Object.fromEntries(this.proposal.votes) : null

    return {
      gameId: 'avalon',
      phase: this.phase,
      players: this.players,
      myRole: role,
      nightInfo,
      leader: this.leader,
      mission: this.mission,
      missionSizes: MISSION_SIZES[this.players.length],
      proposal: this.proposal ? { team: this.proposal.team, voteCount: this.proposal.votes.size, totalPlayers: this.players.length, votes: proposalVotes } : null,
      missionResults: this.missionResults,
      consecutiveRejections: this.consecutiveRejections,
      assassinTarget: this.assassinTarget,
      evilWins: this.phase === 'finished' ? this.evilWins : null,
      winners: this.winners,
      allRoles: this.phase === 'finished' ? Object.fromEntries(this.roles) : null,
    }
  }

  isFinished(): boolean {
    return this.phase === 'finished'
  }

  getWinners(): string[] {
    return this.winners
  }
}
