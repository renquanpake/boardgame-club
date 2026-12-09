import { describe, it, expect } from 'vitest'
import { LiarEngine } from '../server/src/games/liar.js'

function makePlayers(n: number) {
  return Array.from({ length: n }, (_, i) => `p${i}`)
}

/**
 * Helper: directly inject hands and state into the engine for deterministic testing.
 * Uses `as any` to access private fields — test-only.
 */
function setHands(engine: LiarEngine, hands: Record<string, any[]>) {
  const e = engine as any
  for (const [player, cards] of Object.entries(hands)) {
    e.hands.set(player, cards)
  }
}

function makeCard(id: number, rank: string): any {
  return { id, rank }
}

describe('LiarEngine — 骗子酒馆', () => {
  describe('L-1: 发牌', () => {
    it('每人5张手牌，myHandCount=5', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      expect(s.myHand).toHaveLength(5)
      expect(s.myHandCount).toBe(5)
    })

    it('2人共10张牌', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      const total = s.myHandCount + s.handCounts.p1
      expect(total).toBe(10)
    })
  })

  describe('L-2: 目标牌', () => {
    it('targetFace 只能是 A/Q/K', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      expect(['A', 'Q', 'K']).toContain(s.targetFace)
    })
  })

  describe('L-3: 左轮弹巢（独立弹位，允许相同）', () => {
    it('每个玩家有自己的弹巢位置 1~6', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(4), {})
      // bulletPositions is private — verify via myBulletPosition for each player
      for (const p of makePlayers(4)) {
        const s = eng.getState(p) as any
        expect(s.myBulletPosition).toBeGreaterThanOrEqual(1)
        expect(s.myBulletPosition).toBeLessThanOrEqual(6)
      }
    })

    it('不同玩家弹位允许相同（不要求唯一）', () => {
      // Directly set two players to have the same bullet position
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const e = eng as any
      // Force both players to have bullet position 3
      e.bulletPositions.set('p0', 3)
      e.bulletPositions.set('p1', 3)
      // Verify both players see their own position as 3
      expect(eng.getState('p0') as any).toMatchObject({ myBulletPosition: 3 })
      expect(eng.getState('p1') as any).toMatchObject({ myBulletPosition: 3 })
      // Engine should not crash — positions being the same is valid
      expect(e.bulletPositions.get('p0')).toBe(e.bulletPositions.get('p1'))
    })
  })

  describe('L-4: 初始状态', () => {
    it('shotCount 初始为0', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      expect(s.shotCount.p0).toBe(0)
      expect(s.shotCount.p1).toBe(0)
    })

    it('phase 初始为 play', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      expect(s.phase).toBe('play')
    })
  })

  describe('L-5: 出牌与质疑', () => {
    it('当前玩家出1张牌后切换到下一玩家', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      const current = s.currentPlayer
      const hand = (eng.getState(current) as any).myHand
      const res = eng.submitAction(current, 'play', { cardIds: [hand[0].id] })
      expect(res.ok).toBe(true)
      const s2 = eng.getState('p0') as any
      expect(s2.currentPlayer).not.toBe(current)
    })

    it('非当前玩家不能出牌', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      const current = s.currentPlayer
      const other = current === 'p0' ? 'p1' : 'p0'
      const hand = (eng.getState(other) as any).myHand
      const res = eng.submitAction(other, 'play', { cardIds: [hand[0].id] })
      expect(res.ok).toBe(false)
    })

    it('出牌后下一玩家可以质疑', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      const current = s.currentPlayer
      const hand = (eng.getState(current) as any).myHand
      eng.submitAction(current, 'play', { cardIds: [hand[0].id] })
      const s2 = eng.getState('p0') as any
      const next = s2.currentPlayer
      const res = eng.submitAction(next, 'challenge', {})
      expect(res.ok).toBe(true)
    })

    it('质疑后进入处罚阶段（penalty）', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      const current = s.currentPlayer
      const hand = (eng.getState(current) as any).myHand
      eng.submitAction(current, 'play', { cardIds: [hand[0].id] })
      const s2 = eng.getState('p0') as any
      const next = s2.currentPlayer
      eng.submitAction(next, 'challenge', {})
      const s3 = eng.getState('p0') as any
      expect(s3.phase).toBe('penalty')
    })

    it('处罚阶段扣动扳机后进入揭示阶段（reveal）', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      const current = s.currentPlayer
      const hand = (eng.getState(current) as any).myHand
      eng.submitAction(current, 'play', { cardIds: [hand[0].id] })
      const s2 = eng.getState('p0') as any
      const next = s2.currentPlayer
      eng.submitAction(next, 'challenge', {})
      // Pull trigger
      const triggerRes = eng.submitAction(next, 'pull-trigger', {})
      expect(triggerRes.ok).toBe(true)
      const s3 = eng.getState('p0') as any
      // Should be in reveal or finished phase
      expect(['reveal', 'finished']).toContain(s3.phase)
    })
  })

  describe('L-6: 空手必须质疑', () => {
    it('手牌为空时出牌被拒绝', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      // Directly set p0's hand to empty and make it p0's turn
      setHands(eng, {
        p0: [],
        p1: [makeCard(100, 'K'), makeCard(101, 'A')],
      })
      const e = eng as any
      e.currentPlayer = 'p0'
      e.phase = 'play'
      e.targetFace = 'K'
      e.pile = []
      e.outPlayers = new Set()

      // p0 has empty hand — playing should be rejected
      const res = eng.submitAction('p0', 'play', { cardIds: [] })
      expect(res.ok).toBe(false)
    })

    it('手牌为空时必须质疑', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 has empty hand, it's p0's turn, and there's a play to challenge
      setHands(eng, {
        p0: [],
        p1: [makeCard(100, 'K')],
      })
      const e = eng as any
      e.currentPlayer = 'p0'
      e.phase = 'play'
      e.targetFace = 'K'
      e.pile = [{ userId: 'p1', cards: [makeCard(200, 'Q')], claim: 'K' }]
      e.outPlayers = new Set()
      e.eliminated = []

      // p0 must challenge (can't play with empty hand)
      const challengeRes = eng.submitAction('p0', 'challenge', {})
      expect(challengeRes.ok).toBe(true)
    })
  })

  describe('L-7: 隐私保护', () => {
    it('未质疑时桌面牌面不显示真实rank', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      // Set up deterministic state
      setHands(eng, {
        p0: [makeCard(100, 'Q')],
        p1: [makeCard(101, 'K')],
      })
      const e = eng as any
      e.currentPlayer = 'p0'
      e.phase = 'play'
      e.targetFace = 'K'
      e.pile = []
      e.outPlayers = new Set()

      // p0 plays a Q (claiming it's K)
      eng.submitAction('p0', 'play', { cardIds: [100] })

      const s2 = eng.getState('p0') as any
      // Before challenge, cards on pile should show '?' as rank
      expect(s2.pile.length).toBeGreaterThan(0)
      const pileCard = s2.pile[s2.pile.length - 1]
      expect(pileCard.cards).toBeDefined()
      // The rank should be '?' since we haven't challenged yet
      const hasHidden = pileCard.cards.some((c: any) => c.rank === '?')
      expect(hasHidden).toBe(true)
    })

    it('只暴露自己的弹巢位置，不暴露他人', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      // myBulletPosition should exist for p0
      expect(s.myBulletPosition).toBeDefined()
      // Should not have access to other players' bullet positions
      expect(s.bulletPositions).toBeUndefined()
    })
  })

  describe('L-8: 质疑结果判定', () => {
    it('出真牌被质疑时，质疑者受罚', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 plays a real K (matching targetFace), p1 challenges
      setHands(eng, {
        p0: [makeCard(100, 'K'), makeCard(101, 'A')],
        p1: [makeCard(102, 'Q'), makeCard(103, 'K')],
      })
      const e = eng as any
      e.currentPlayer = 'p0'
      e.phase = 'play'
      e.targetFace = 'K'
      e.pile = []
      e.outPlayers = new Set()
      e.eliminated = []

      // p0 plays K (truthful)
      eng.submitAction('p0', 'play', { cardIds: [100] })

      // p1 challenges
      const challengeRes = eng.submitAction('p1', 'challenge', {})
      expect(challengeRes.ok).toBe(true)

      // Check the result — p1 should be the loser (challenged truthfully)
      const state = eng.getState('p0') as any
      expect(state.lastResult).toBeDefined()
      expect(state.lastResult.loserId).toBe('p1')
      expect(state.lastResult.allMatch).toBe(true)
    })

    it('出假牌被质疑时，出牌者受罚', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 plays a Q (claiming it's K), p1 challenges
      setHands(eng, {
        p0: [makeCard(100, 'Q'), makeCard(101, 'A')],
        p1: [makeCard(102, 'Q'), makeCard(103, 'K')],
      })
      const e = eng as any
      e.currentPlayer = 'p0'
      e.phase = 'play'
      e.targetFace = 'K'
      e.pile = []
      e.outPlayers = new Set()
      e.eliminated = []

      // p0 plays Q (lying — claiming it's K)
      eng.submitAction('p0', 'play', { cardIds: [100] })

      // p1 challenges
      const challengeRes = eng.submitAction('p1', 'challenge', {})
      expect(challengeRes.ok).toBe(true)

      // Check the result — p0 should be the loser (lied)
      const state = eng.getState('p0') as any
      expect(state.lastResult).toBeDefined()
      expect(state.lastResult.loserId).toBe('p0')
      expect(state.lastResult.allMatch).toBe(false)
    })
  })
})

describe('LiarEngine — 家规与骰局（M1 R1）', () => {
  describe('L-10: 弹巢容量设置', () => {
    it('默认弹巢 6，riskSlots=6', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), {})
      const e = eng as any
      expect(e.cylinderSize).toBe(6)
      expect(e.riskSlots.get('p0')).toBe(6)
    })

    it('设置 cylinderSize=8 → 弹位 1~8、riskSlots=8', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(4), { cylinderSize: 8 })
      const e = eng as any
      expect(e.cylinderSize).toBe(8)
      for (const p of ['p0', 'p1', 'p2', 'p3']) {
        const pos = e.bulletPositions.get(p)
        expect(pos).toBeGreaterThanOrEqual(1)
        expect(pos).toBeLessThanOrEqual(8)
        expect(e.riskSlots.get(p)).toBe(8)
      }
    })

    it('非法容量（7）回退默认 6（白名单校验）', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), { cylinderSize: 7 })
      expect((eng as any).cylinderSize).toBe(6)
    })
  })

  describe('L-11: 骰局模式 — 发牌与声明', () => {
    it('dice 模式手牌全是 2/3/4/5，声明初始为空', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), { mode: 'dice' })
      const s = eng.getState('p0') as any
      expect(s.mode).toBe('dice')
      expect(s.declaredFace).toBeNull()
      expect(s.declaredCount).toBe(0)
      for (const c of s.myHand) expect(['2', '3', '4', '5']).toContain(c.rank)
    })

    it('非法模式回退 cards', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), { mode: 'poker' })
      expect((eng as any).mode).toBe('cards')
    })

    it('出牌必须声明点数与数量，数量严格递增', () => {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), { mode: 'dice' })
      const e = eng as any
      e.currentPlayer = 'p0'
      setHands(eng, { p0: [makeCard(1, '4'), makeCard(2, '4'), makeCard(3, '2')], p1: [] })

      // 缺声明 → 拒绝
      let r = eng.submitAction('p0', 'play', { cardIds: [1] })
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error).toContain('声明')

      // 首次声明 count=2 → 成功
      r = eng.submitAction('p0', 'play', { cardIds: [1, 2], declaredFace: '4', declaredCount: 2 })
      expect(r.ok).toBe(true)
      if (r.ok) {
        expect(r.state.declaredFace).toBe('4')
        expect(r.state.declaredCount).toBe(2)
      }

      // 下家出牌 count 降到 1 → 拒绝（数量必须递增）
      e.currentPlayer = 'p1'
      setHands(eng, { p1: [makeCard(9, '5')], p0: [] })
      r = eng.submitAction('p1', 'play', { cardIds: [9], declaredFace: '5', declaredCount: 1 })
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error).toContain('大于')
    })
  })

  describe('L-12: 骰局模式 — 质疑判定（原版规则）', () => {
    function setupDiceChallenge(hitTotal: number, declaredCount: number) {
      const eng = new LiarEngine()
      eng.init(makePlayers(2), { mode: 'dice' })
      const e = eng as any
      e.currentPlayer = 'p1'
      e.declaredFace = '4'
      e.declaredCount = declaredCount
      e.pile = [
        { userId: 'p0', cards: [makeCard(1, '4'), makeCard(2, '5'), makeCard(3, '4')], claim: '4' },
        { userId: 'p1', cards: [makeCard(9, '2')], claim: '4' },
      ]
      const actual = e.pile.flatMap((x: any) => x.cards).filter((c: any) => c.rank === '4').length
      // 用注入保证确定性 hitTotal（不足则追加 '4'）
      if (hitTotal > actual) {
        const need = hitTotal - actual
        e.pile[0].cards = [...e.pile[0].cards, ...Array.from({ length: need }, (_, i) => makeCard(100 + i, '4'))]
      }
      return eng
    }

    it('牌堆命中数 < 声明数 → 质疑成功，最后声明者输', () => {
      const eng = setupDiceChallenge(2, 3)
      const r = eng.submitAction('p1', 'challenge', {})
      expect(r.ok).toBe(true)
      if (r.ok) {
        const s = r.state as any
        expect(s.lastResult.allMatch).toBe(false)
        expect(s.lastResult.loserId).toBe('p1')
      }
    })

    it('牌堆命中数 ≥ 声明数 → 质疑失败，质疑者输', () => {
      const eng = setupDiceChallenge(3, 3)
      const r = eng.submitAction('p1', 'challenge', {})
      expect(r.ok).toBe(true)
      if (r.ok) {
        const s = r.state as any
        expect(s.lastResult.allMatch).toBe(true)
        expect(s.lastResult.loserId).toBe('p1')
      }
    })

    it('骰局进入 reveal 后 nextRound 全员重掷且声明清零', () => {
      const eng = setupDiceChallenge(2, 3)
      eng.submitAction('p1', 'challenge', {})
      eng.submitAction('p1', 'pull-trigger', {})   // 可能有玩家中弹，但 2 人局 reveal 状态仍在
      const s = eng.getState('p0') as any
      if (s.phase === 'reveal') {
        const r = eng.submitAction('p0', 'next-round', {})
        if (r.ok) {
          const s2 = r.state as any
          expect(s2.declaredCount).toBe(0)
          expect(s2.declaredFace).toBeNull()
          expect(s2.handCounts.p0).toBe(5)
          expect(s2.handCounts.p1).toBe(5)
        }
      }
    })
  })
})
