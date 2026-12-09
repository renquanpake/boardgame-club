import { describe, it, expect } from 'vitest'
import { DouEngine } from '../server/src/games/dou.js'

function makePlayers() {
  return ['p0', 'p1', 'p2']
}

describe('DouEngine — 斗地主', () => {
  describe('D-1: 发牌', () => {
    it('每人17张手牌，3张底牌', () => {
      const eng = new DouEngine()
      eng.init(makePlayers(), {})
      const s = eng.getState('p0') as any
      expect(s.myHand).toHaveLength(17)
      // bottomCards hidden during bidding phase
      expect(s.bottomCards).toHaveLength(0)
      expect(s.phase).toBe('bidding')
    })
  })

  describe('D-2: 全员不叫重新洗牌', () => {
    it('三人均 pass 后回到 bidding 阶段，手牌仍为17', () => {
      const eng = new DouEngine()
      eng.init(makePlayers(), {})

      expect(eng.submitAction('p0', 'pass', {}).ok).toBe(true)
      expect(eng.submitAction('p1', 'pass', {}).ok).toBe(true)
      expect(eng.submitAction('p2', 'pass', {}).ok).toBe(true)

      const s = eng.getState('p0') as any
      expect(s.myHand).toHaveLength(17)
      expect(s.phase).toBe('bidding')
    })
  })

  describe('D-3: 叫分阶梯', () => {
    it('叫分必须递增：1 → 2 通过，2 → 1 拒绝', () => {
      const eng = new DouEngine()
      eng.init(makePlayers(), {})

      expect(eng.submitAction('p0', 'bid', { score: 1 }).ok).toBe(true)
      expect(eng.submitAction('p1', 'bid', { score: 2 }).ok).toBe(true)
      expect(eng.submitAction('p2', 'bid', { score: 1 }).ok).toBe(false)
    })
  })

  describe('D-4: 叫3分直接当地主', () => {
    it('bid score=3 后 p0 成为地主，手牌20张，phase=playing', () => {
      const eng = new DouEngine()
      eng.init(makePlayers(), {})

      const res = eng.submitAction('p0', 'bid', { score: 3 })
      expect(res.ok).toBe(true)

      const s = eng.getState('p0') as any
      expect(s.landlord).toBe('p0')
      expect(s.phase).toBe('playing')
      expect(s.myHand).toHaveLength(20)
    })
  })

  describe('D-5: 不合法操作', () => {
    it('非当前轮玩家不能叫分', () => {
      const eng = new DouEngine()
      eng.init(makePlayers(), {})
      // p1 tries to bid before p0
      expect(eng.submitAction('p1', 'bid', { score: 1 }).ok).toBe(false)
    })

    it('不叫之后不能再叫分', () => {
      const eng = new DouEngine()
      eng.init(makePlayers(), {})
      eng.submitAction('p0', 'pass', {})
      // p0 already passed, cannot bid
      expect(eng.submitAction('p0', 'bid', { score: 1 }).ok).toBe(false)
    })
  })
})

describe('DouEngine — 家规（M1 R2）', () => {
  function makeP() { return ['p0', 'p1', 'p2'] }

  describe('D-10: 明牌倍率（mingPai）', () => {
    it('未开启：reveal-hand 被拒', () => {
      const eng = new DouEngine()
      eng.init(makeP(), {})
      ;(eng as any).phase = 'playing'
      ;(eng as any).landlord = 'p0'
      const r = eng.submitAction('p0', 'reveal-hand', {})
      expect(r.ok).toBe(false)
    })

    it('开启：地主出牌前明牌 → mingPaiUsed=true，农民明牌被拒', () => {
      const eng = new DouEngine()
      eng.init(makeP(), { mingPai: true })
      const e = eng as any
      e.phase = 'playing'
      e.landlord = 'p0'
      const r1 = eng.submitAction('p1', 'reveal-hand', {})
      expect(r1.ok).toBe(false)
      const r2 = eng.submitAction('p0', 'reveal-hand', {})
      expect(r2.ok).toBe(true)
      if (r2.ok) {
        expect((r2.state as any).mingPaiUsed).toBe(true)
        expect((r2.state as any).canRevealHand).toBe(false)
      }
      const r3 = eng.submitAction('p0', 'reveal-hand', {})
      expect(r3.ok).toBe(false)
    })

    it('明牌后结算倍率 ×2', () => {
      const eng = new DouEngine()
      eng.init(makeP(), { mingPai: true })
      const e = eng as any
      e.phase = 'playing'
      e.landlord = 'p0'
      e.finalBid = 1
      e.bombCount = 0
      e.landlordPlayedCount = 1
      eng.submitAction('p0', 'reveal-hand', {})
      // 直接调用私有计分：地主胜 → base 1 × 明牌2 = 2
      e.calculateScore(true)
      expect(e.score.finalScore).toBe(2)
      expect(e.score.multiplier).toBe(2)
    })
  })

  describe('D-11: 抢地主轮数（bidRounds）', () => {
    it('默认 1 轮：三家 pass 后流局重发', () => {
      const eng = new DouEngine()
      eng.init(makeP(), {})
      const e = eng as any
      const handsBefore = JSON.stringify(e.hands.get('p0').map((c: any) => c.id))
      eng.submitAction('p0', 'pass', {})
      eng.submitAction('p1', 'pass', {})
      const r = eng.submitAction('p2', 'pass', {})
      expect(r.ok).toBe(true)
      const handsAfter = JSON.stringify(e.hands.get('p0').map((c: any) => c.id))
      expect(handsAfter).not.toBe(handsBefore)  // 重发
    })

    it('bidRounds=2：第一轮全 pass 不流局，进入第二轮', () => {
      const eng = new DouEngine()
      eng.init(makeP(), { bidRounds: 2 })
      const e = eng as any
      const handsBefore = JSON.stringify(e.hands.get('p0').map((c: any) => c.id))
      eng.submitAction('p0', 'pass', {})
      eng.submitAction('p1', 'pass', {})
      const r = eng.submitAction('p2', 'pass', {})
      expect(r.ok).toBe(true)
      expect((eng as any).phase).toBe('bidding')
      expect(JSON.stringify(e.hands.get('p0').map((c: any) => c.id))).toBe(handsBefore)  // 未重发
      // 第二轮 p0 叫分后仍可继续
      const r2 = eng.submitAction('p0', 'bid', { score: 2 })
      expect(r2.ok).toBe(true)
    })

    it('bidRounds=2：叫分跨轮保持须递增', () => {
      const eng = new DouEngine()
      eng.init(makeP(), { bidRounds: 2 })
      eng.submitAction('p0', 'bid', { score: 2 })
      eng.submitAction('p1', 'pass', {})
      eng.submitAction('p2', 'pass', {})
      // 第二轮绕回 p0：不高于前分被拒，加价成功
      const r = eng.submitAction('p0', 'bid', { score: 2 })
      expect(r.ok).toBe(false)
      const r2 = eng.submitAction('p0', 'bid', { score: 3 })
      expect(r2.ok).toBe(true)
    })
  })
})
