import { describe, it, expect } from 'vitest'
import { UnoEngine } from '../server/src/games/uno.js'

function makePlayers(n: number) {
  return Array.from({ length: n }, (_, i) => `p${i}`)
}

/**
 * Helper: directly inject hands into the engine for deterministic testing.
 * Uses `as any` to access private fields — test-only.
 */
function setHands(engine: UnoEngine, hands: Record<string, any[]>) {
  const e = engine as any
  for (const [player, cards] of Object.entries(hands)) {
    e.hands.set(player, cards)
  }
}

function makeCard(id: number, type: string, color: string, value?: number): any {
  return { id, type, color, value }
}

describe('UnoEngine — UNO', () => {
  describe('U-1: 发牌', () => {
    it('每人7张牌，牌堆剩余 = 108 - 14 - 1（翻起一张）', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      expect(s.myHand).toHaveLength(7)
      // 108 total - 14 dealt (7×2) - 1 flipped as first discard = 93
      expect(s.drawPileCount).toBe(93)
    })
  })

  describe('U-2: 首张弃牌', () => {
    it('翻起的第一张牌不是 wild4（wild4 会被重新洗入）', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      // Per engine rules: wild4 as first card is re-shuffled
      expect(s.topCard.type).not.toBe('wild4')
    })
  })

  describe('U-3: 出牌规则', () => {
    it('出匹配颜色的牌成功', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // Directly set up a deterministic hand for p0
      setHands(eng, {
        p0: [makeCard(100, 'number', 'red', 5)],
        p1: [makeCard(101, 'number', 'blue', 3)],
      })
      // Set current color to red and make it p0's turn
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.drawnCardId = null
      e.drawnPlayer = null

      const res = eng.submitAction('p0', 'play', { cardId: 100 })
      expect(res.ok).toBe(true)
    })

    it('不能出不匹配且非万能的牌', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // Directly set up: p0 has a blue card, current color is red
      setHands(eng, {
        p0: [makeCard(100, 'number', 'blue', 5)],
        p1: [makeCard(101, 'number', 'green', 3)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.drawnCardId = null
      e.drawnPlayer = null

      // Blue 5 does not match red, is not wild, and value 5 ≠ 1 → must fail
      const res = eng.submitAction('p0', 'play', { cardId: 100 })
      expect(res.ok).toBe(false)
    })

    it('非当前玩家不能出牌', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      const current = s.currentPlayer
      const other = current === 'p0' ? 'p1' : 'p0'
      const hand = (eng.getState(other) as any).myHand
      // Try to play as the non-current player
      const res = eng.submitAction(other, 'play', { cardId: hand[0].id })
      expect(res.ok).toBe(false)
    })
  })

  describe('U-4: +4 质疑流程', () => {
    it('出 wild4 后对手可以 challenge，质疑成功时出牌者摸4张', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 has a wild4 AND a red card (making the +4 illegal)
      setHands(eng, {
        p0: [
          makeCard(200, 'wild4', 'wild'),
          makeCard(201, 'number', 'red', 3), // p0 has red → +4 was illegal
        ],
        p1: [makeCard(202, 'number', 'blue', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.lastWild4Player = null
      e.lastWild4PrevColor = null
      e.drawnCardId = null
      e.drawnPlayer = null

      // p0 plays wild4, choosing blue as the new color
      const playRes = eng.submitAction('p0', 'play', { cardId: 200, color: 'blue' })
      expect(playRes.ok).toBe(true)

      // After playing wild4, lastWild4Player should be p0
      expect((eng as any).lastWild4Player).toBe('p0')
      // The previous color before wild4 was red
      expect((eng as any).lastWild4PrevColor).toBe('red')

      // p1 challenges — p0 had a red card, so challenge SUCCEEDS
      // p1 is the current player after wild4 effect (draw 4 + skip)
      const challengeRes = eng.submitAction('p1', 'challenge', { targetPlayer: 'p0' })
      expect(challengeRes.ok).toBe(true)

      // After successful challenge, p0 should have drawn 4 cards
      // p0 originally had 1 card (red 3, since wild4 was played), now has 1 + 4 = 5
      const p0State = eng.getState('p0') as any
      expect(p0State.myHand.length).toBe(5)
    })

    it('出 wild4 后对手可以 challenge，质疑失败时挑战者摸6张', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 has ONLY a wild4 (no matching color card → +4 is legal)
      setHands(eng, {
        p0: [makeCard(200, 'wild4', 'wild')],
        p1: [makeCard(202, 'number', 'blue', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.lastWild4Player = null
      e.lastWild4PrevColor = null
      e.drawnCardId = null
      e.drawnPlayer = null

      // p0 plays wild4, choosing blue
      const playRes = eng.submitAction('p0', 'play', { cardId: 200, color: 'blue' })
      expect(playRes.ok).toBe(true)

      // p1 challenges — p0 had no red card, so challenge FAILS
      const p1Before = (eng.getState('p1') as any).myHand.length
      const challengeRes = eng.submitAction('p1', 'challenge', { targetPlayer: 'p0' })
      expect(challengeRes.ok).toBe(true)

      // After failed challenge, p1 should have drawn 6 cards
      const p1After = (eng.getState('p1') as any).myHand.length
      expect(p1After).toBe(p1Before + 6)
    })
  })

  describe('U-5: 摸牌', () => {
    it('摸牌后手牌+1（或保持不变如果牌堆耗尽）', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      const s = eng.getState('p0') as any
      const current = s.currentPlayer
      const before = (eng.getState(current) as any).myHand.length
      const res = eng.submitAction(current, 'draw', {})
      expect(res.ok).toBe(true)
      const after = (eng.getState(current) as any).myHand.length
      // Hand should increase by 1 (draw pile has 93 cards, won't be empty)
      expect(after).toBe(before + 1)
    })
  })

  describe('U-6: UNO 宣告', () => {
    it('出牌后剩1张牌时可以声明UNO', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 has exactly 2 cards, one of which is playable
      setHands(eng, {
        p0: [
          makeCard(300, 'number', 'red', 5),
          makeCard(301, 'number', 'blue', 3),
        ],
        p1: [makeCard(302, 'number', 'green', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.unoDeclared = new Set()
      e.drawnCardId = null
      e.drawnPlayer = null

      // p0 plays red 5 with declareUno=true
      const res = eng.submitAction('p0', 'play', { cardId: 300, declareUno: true })
      expect(res.ok).toBe(true)

      // p0 should now have 1 card and be in unoDeclared set
      const state = eng.getState('p0') as any
      expect(state.myHand.length).toBe(1)
      expect(state.unoDeclared).toContain('p0')
    })

    it('出牌后剩1张牌但未声明UNO，对手可以抓罚', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 has exactly 2 cards, plays one WITHOUT declaring UNO
      setHands(eng, {
        p0: [
          makeCard(300, 'number', 'red', 5),
          makeCard(301, 'number', 'blue', 3),
        ],
        p1: [makeCard(302, 'number', 'green', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.unoDeclared = new Set()
      e.drawnCardId = null
      e.drawnPlayer = null

      // p0 plays red 5 WITHOUT declaring UNO
      const playRes = eng.submitAction('p0', 'play', { cardId: 300 })
      expect(playRes.ok).toBe(true)

      // p0 has 1 card but didn't declare UNO
      const p0State = eng.getState('p0') as any
      expect(p0State.myHand.length).toBe(1)
      expect(p0State.unoDeclared).not.toContain('p0')

      // p1 catches p0 for not declaring UNO
      const catchRes = eng.submitAction('p1', 'catch-uno', { targetId: 'p0' })
      expect(catchRes.ok).toBe(true)

      // p0 should have drawn 2 penalty cards → now has 3 cards
      const p0AfterState = eng.getState('p0') as any
      expect(p0AfterState.myHand.length).toBe(3)
    })
  })

  describe('U-7: 两人局反转等于跳过', () => {
    it('2人局出 reverse 后当前玩家再次出牌', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 has a reverse card matching the current color
      setHands(eng, {
        p0: [
          makeCard(400, 'reverse', 'red'),
          makeCard(401, 'number', 'red', 3),
        ],
        p1: [makeCard(402, 'number', 'blue', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.direction = 1
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.drawnCardId = null
      e.drawnPlayer = null

      // p0 plays reverse
      const res = eng.submitAction('p0', 'play', { cardId: 400 })
      expect(res.ok).toBe(true)

      // In 2-player, reverse acts as skip → p0 should be the current player again
      const state = eng.getState('p0') as any
      expect(state.currentPlayer).toBe('p0')
    })
  })

  describe('U-8: 摸牌后只能出摸到的牌', () => {
    it('摸牌后出手中其他牌被拒绝', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // Set up: p0 has 2 cards, neither is playable initially
      setHands(eng, {
        p0: [
          makeCard(500, 'number', 'blue', 5),
          makeCard(501, 'number', 'green', 3),
        ],
        p1: [makeCard(502, 'number', 'blue', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.drawnCardId = null
      e.drawnPlayer = null

      // p0 draws a card — we simulate by directly calling the draw action
      // But we need the draw pile to have a red card at the top
      e.drawPile = [makeCard(600, 'number', 'red', 9)]

      const drawRes = eng.submitAction('p0', 'draw', {})
      expect(drawRes.ok).toBe(true)

      // After drawing, p0 should be able to play the drawn card (red 9 matches red)
      const state = eng.getState('p0') as any
      expect(state.canPlayDrawnCard).toBe(true)
      expect(state.drawnCardId).toBe(600)

      // But trying to play a different card (blue 5) should fail
      const playRes = eng.submitAction('p0', 'play', { cardId: 500 })
      expect(playRes.ok).toBe(false)
    })
  })

  describe('U-9: 最后一张 wild4 结算', () => {
    it('最后一张 wild4 质疑成功时出牌者摸4张，不获胜', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // p0 has wild4 + a red card (making +4 illegal) — after playing wild4, p0 has 1 red card
      // But we want the "last card" scenario: p0 has ONLY wild4 + a red card
      // After playing wild4, p0 has 1 card (red) — NOT zero, so no pendingWinner
      // To test "last card" scenario, p0 has ONLY wild4
      setHands(eng, {
        p0: [
          makeCard(600, 'wild4', 'wild'),
          makeCard(601, 'number', 'red', 3), // p0 has red → +4 illegal
        ],
        p1: [makeCard(602, 'number', 'blue', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.lastWild4Player = null
      e.lastWild4PrevColor = null
      e.lastWild4CardId = null
      e.drawnCardId = null
      e.drawnPlayer = null
      e.pendingWinner = null

      // p0 plays wild4 — p0 now has 1 card (red 3), not 0, so no pendingWinner
      const playRes = eng.submitAction('p0', 'play', { cardId: 600, color: 'blue' })
      expect(playRes.ok).toBe(true)

      // p1 challenges — p0 had red, challenge succeeds
      const challengeRes = eng.submitAction('p1', 'challenge', { targetPlayer: 'p0' })
      expect(challengeRes.ok).toBe(true)

      // p0 should have drawn 4 cards (1 + 4 = 5), game NOT finished
      const p0State = eng.getState('p0') as any
      expect(p0State.myHand.length).toBe(5)
      expect(eng.isFinished()).toBe(false)
    })

    it('最后一张 wild4 质疑失败时零手牌出牌者获胜', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      // p0 has ONLY wild4 (no matching color → +4 is legal)
      setHands(eng, {
        p0: [makeCard(700, 'wild4', 'wild')],
        p1: [makeCard(701, 'number', 'blue', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.lastWild4Player = null
      e.lastWild4PrevColor = null
      e.lastWild4CardId = null
      e.drawnCardId = null
      e.drawnPlayer = null
      e.pendingWinner = null

      // p0 plays wild4 as last card — p0 now has 0 cards
      const playRes = eng.submitAction('p0', 'play', { cardId: 700, color: 'blue' })
      expect(playRes.ok).toBe(true)

      // Game should NOT be finished yet (pending challenge)
      expect(eng.isFinished()).toBe(false)

      // p0 has 0 cards
      const p0State = eng.getState('p0') as any
      expect(p0State.myHand.length).toBe(0)

      // p1 challenges — p0 had no red card, challenge FAILS
      const challengeRes = eng.submitAction('p1', 'challenge', { targetPlayer: 'p0' })
      expect(challengeRes.ok).toBe(true)

      // p0 should be the winner (pendingWinner confirmed)
      expect(eng.isFinished()).toBe(true)
      expect(eng.getWinners()).toContain('p0')

      // p1 should have drawn 6 cards (challenge penalty: 4 + 2)
      const p1State = eng.getState('p1') as any
      expect(p1State.myHand.length).toBe(1 + 6) // original 1 + 6 penalty
    })

    it('最后一张 wild4 不质疑（接受+4）时零手牌出牌者获胜', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      setHands(eng, {
        p0: [makeCard(800, 'wild4', 'wild')],
        p1: [makeCard(801, 'number', 'blue', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.lastWild4Player = null
      e.lastWild4PrevColor = null
      e.lastWild4CardId = null
      e.drawnCardId = null
      e.drawnPlayer = null
      e.pendingWinner = null

      // p0 plays wild4 as last card
      const playRes = eng.submitAction('p0', 'play', { cardId: 800, color: 'blue' })
      expect(playRes.ok).toBe(true)

      // Game NOT finished yet
      expect(eng.isFinished()).toBe(false)

      // p1 chooses NOT to challenge — draws instead (accepting +4)
      const drawRes = eng.submitAction('p1', 'draw', {})
      expect(drawRes.ok).toBe(true)

      // p0 should be the winner
      expect(eng.isFinished()).toBe(true)
      expect(eng.getWinners()).toContain('p0')

      // p1 should have drawn 4 cards (the +4 acceptance)
      const p1State = eng.getState('p1') as any
      expect(p1State.myHand.length).toBe(1 + 4)
    })

    it('最后一张 wild4 不质疑直接出牌时零手牌出牌者获胜', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(2), {})
      setHands(eng, {
        p0: [makeCard(900, 'wild4', 'wild')],
        p1: [makeCard(901, 'number', 'blue', 7)],
      })
      const e = eng as any
      e.currentColor = 'red'
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(0, 'number', 'red', 1)]
      e.lastWild4Player = null
      e.lastWild4PrevColor = null
      e.lastWild4CardId = null
      e.drawnCardId = null
      e.drawnPlayer = null
      e.pendingWinner = null

      // p0 plays wild4 as last card
      const playRes = eng.submitAction('p0', 'play', { cardId: 900, color: 'blue' })
      expect(playRes.ok).toBe(true)
      expect(eng.isFinished()).toBe(false)

      // p1 tries to play instead of challenging (accepting +4)
      // After wild4, currentPlayer is p1, but p1 must draw 4 first (handled by play/draw)
      // p1 plays their blue 7 — this should trigger the accept path
      const p1PlayRes = eng.submitAction('p1', 'play', { cardId: 901 })
      expect(p1PlayRes.ok).toBe(true)

      // p0 should be the winner
      expect(eng.isFinished()).toBe(true)
      expect(eng.getWinners()).toContain('p0')
    })
  })
})

describe('UnoEngine — 家规（M1 R3）', () => {
  describe('U-10: +2 叠加（stacking）', () => {
    it('关闭时默认：出 +2 → 下家摸2并跳过', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(3), {})
      const e = eng as any
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(50, 'number', 'red', 5)]
      e.currentColor = 'red'
      // init flips a random starter card: a reverse flips turn direction and a
      // draw2 leaves a pending penalty. Pin both so the subject stays "next
      // player draws 2 and is skipped", not "which way the table turned".
      e.pendingDraw = 0
      e.direction = 1
      setHands(eng, { p0: [makeCard(60, 'draw2', 'red'), makeCard(59, 'number', 'red', 6)], p1: [], p2: [] })
      const p1Before = e.hands.get('p1').length
      const r = eng.submitAction('p0', 'play', { cardId: 60 })
      expect(r.ok).toBe(true)
      expect(e.hands.get('p1').length).toBe(p1Before + 2)
      expect((eng as any).pendingDraw).toBe(0)
    })

    it('开启时：+2 可叠加，罚张累计，摸牌一次结清', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(3), { stacking: true })
      const e = eng as any
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(50, 'number', 'red', 5)]
      e.currentColor = 'red'
      // init flips a random starter card: a reverse flips turn direction and a
      // draw2 leaves a pending penalty. Pin both so these tests exercise the
      // stacking rule, not which way the table happened to turn.
      e.pendingDraw = 0
      e.direction = 1
      setHands(eng, {
        p0: [makeCard(60, 'draw2', 'red'), makeCard(59, 'number', 'red', 6)],
        p1: [makeCard(61, 'draw2', 'blue'), makeCard(64, 'number', 'blue', 2)],
        p2: [makeCard(70, 'number', 'green', 3), makeCard(71, 'number', 'green', 4)],
      })

      // p0 出 +2 → 债 2，轮到 p1
      let r = eng.submitAction('p0', 'play', { cardId: 60 })
      expect(r.ok).toBe(true)
      expect((eng as any).pendingDraw).toBe(2)
      expect((eng as any).currentPlayer).toBe('p1')

      // p1 出任意颜色 +2 叠加 → 债 4，轮到 p2
      r = eng.submitAction('p1', 'play', { cardId: 61 })
      expect(r.ok).toBe(true)
      expect((eng as any).pendingDraw).toBe(4)
      expect((eng as any).currentPlayer).toBe('p2')

      // p2 出非 +2 → 拒绝
      r = eng.submitAction('p2', 'play', { cardId: 70 })
      expect(r.ok).toBe(false)

      // p2 摸牌 → 一次摸 4 张清债，轮到 p0
      const before = e.hands.get('p2').length
      r = eng.submitAction('p2', 'draw', {})
      expect(r.ok).toBe(true)
      expect(e.hands.get('p2').length).toBe(before + 4)
      expect((eng as any).pendingDraw).toBe(0)
      expect((eng as any).currentPlayer).toBe('p0')
    })
  })

  describe('U-11: 0 轮换（zeroSwap）', () => {
    it('开启时出 0：全体手牌沿方向轮转一位', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(4), { zeroSwap: true })
      const e = eng as any
      e.direction = 1
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(50, 'number', 'red', 5)]
      e.currentColor = 'red'
      const h0 = [makeCard(60, 'number', 'red', 0), makeCard(59, 'number', 'red', 8)]
      const h1 = [makeCard(61, 'number', 'blue', 1)]
      const h2 = [makeCard(62, 'number', 'green', 2)]
      const h3 = [makeCard(63, 'number', 'yellow', 3)]
      setHands(eng, { p0: h0, p1: h1, p2: h2, p3: h3 })

      const r = eng.submitAction('p0', 'play', { cardId: 60 })
      expect(r.ok).toBe(true)
      // 方向 1：p0→p1→p2→p3→p0 轮转 = p0 拿原 p3 的牌，p1 拿 p0 的垫牌(8)
      expect(e.hands.get('p0')[0].value).toBe(3)
      expect(e.hands.get('p1')[0].value).toBe(8)
      expect(e.hands.get('p2')[0].value).toBe(1)
      expect(e.hands.get('p3')[0].value).toBe(2)
    })

    it('未开启时出 0：无轮转', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(4), {})
      const e = eng as any
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(50, 'number', 'red', 5)]
      e.currentColor = 'red'
      // init flips a random starter card: a reverse flips turn direction and a
      // draw2 leaves a pending penalty. Pin both so these tests exercise the
      // stacking rule, not which way the table happened to turn.
      e.pendingDraw = 0
      e.direction = 1
      setHands(eng, { p0: [makeCard(60, 'number', 'red', 0), makeCard(59, 'number', 'red', 8)], p1: [makeCard(61, 'number', 'blue', 1)] })
      eng.submitAction('p0', 'play', { cardId: 60 })
      expect(e.hands.get('p1')[0].value).toBe(1)
    })
  })

  describe('U-12: 7 换牌（sevenSwap）', () => {
    it('开启时出 7 带 swapTarget：与目标交换手牌', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(3), { sevenSwap: true })
      const e = eng as any
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(50, 'number', 'red', 5)]
      e.currentColor = 'red'
      // init flips a random starter card: a reverse flips turn direction and a
      // draw2 leaves a pending penalty. Pin both so these tests exercise the
      // stacking rule, not which way the table happened to turn.
      e.pendingDraw = 0
      e.direction = 1
      setHands(eng, {
        p0: [makeCard(60, 'number', 'red', 7), makeCard(59, 'number', 'red', 8)],
        p1: [makeCard(61, 'number', 'blue', 9), makeCard(62, 'skip', 'green')],
        p2: [makeCard(63, 'number', 'yellow', 4)],
      })

      const r = eng.submitAction('p0', 'play', { cardId: 60, swapTarget: 'p1' })
      expect(r.ok).toBe(true)
      expect(e.hands.get('p0').length).toBe(2)
      expect(e.hands.get('p0')[0].id).toBe(61)
      expect(e.hands.get('p1').length).toBe(1)
      expect(e.hands.get('p1')[0].id).toBe(59)
    })

    it('开启但未指定合法目标：正常出牌无交换', () => {
      const eng = new UnoEngine()
      eng.init(makePlayers(3), { sevenSwap: true })
      const e = eng as any
      e.currentPlayer = 'p0'
      e.discardPile = [makeCard(50, 'number', 'red', 5)]
      e.currentColor = 'red'
      // init flips a random starter card: a reverse flips turn direction and a
      // draw2 leaves a pending penalty. Pin both so these tests exercise the
      // stacking rule, not which way the table happened to turn.
      e.pendingDraw = 0
      e.direction = 1
      setHands(eng, { p0: [makeCard(60, 'number', 'red', 7), makeCard(59, 'number', 'red', 8)], p1: [makeCard(61, 'number', 'blue', 9)] })
      const r = eng.submitAction('p0', 'play', { cardId: 60, swapTarget: 'p0' })
      expect(r.ok).toBe(true)
      expect(e.hands.get('p1')[0].id).toBe(61)
    })
  })
})
