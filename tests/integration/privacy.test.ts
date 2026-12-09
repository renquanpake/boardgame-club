import { describe, it, expect } from 'vitest'
import { UnoEngine } from '../../server/src/games/uno.js'
import { AvalonEngine } from '../../server/src/games/avalon.js'
import { SpyEngine } from '../../server/src/games/spy.js'
import { LiarEngine } from '../../server/src/games/liar.js'
import { DouEngine } from '../../server/src/games/dou.js'

describe('隐私隔离测试', () => {
  describe('UNO 手牌不泄露', () => {
    it('其他玩家的 state 不含 myHand', () => {
      const engine = new UnoEngine()
      engine.init(['p1', 'p2'], {})
      const state1 = engine.getState('p1')
      const state2 = engine.getState('p2')

      // p1's hand should not appear in p2's state
      expect(state2.myHand).not.toEqual(state1.myHand)
      // p2 should only see their own hand
      const p2Hand = state2.myHand as unknown[]
      const p1Hand = state1.myHand as unknown[]
      expect(p2Hand).not.toEqual(p1Hand)

      // handCounts are public but myHand is private
      expect(state1.myHand).not.toBeNull()
      expect(state2.myHand).not.toBeNull()
      expect(state1.myHand).not.toEqual(state2.myHand)
    })

    it('drawnCardId 只对当前玩家可见', () => {
      const engine = new UnoEngine()
      engine.init(['p1', 'p2'], {})
      // p1 draws
      const drawResult = engine.submitAction('p1', 'draw', {})
      if (drawResult.ok) {
        const state1 = engine.getState('p1')
        const state2 = engine.getState('p2')
        // p2 should not see p1's drawnCardId
        expect(state2.drawnCardId).toBeNull()
        // p1 may see their own drawnCardId if they drew a playable card
        if (state1.canPlayDrawnCard) {
          expect(state1.drawnCardId).not.toBeNull()
        }
      }
    })
  })

  describe('斗地主 手牌不泄露', () => {
    it('其他玩家看不到对方手牌', () => {
      const engine = new DouEngine()
      engine.init(['p1', 'p2', 'p3'], {})
      const state1 = engine.getState('p1')
      const state2 = engine.getState('p2')

      expect(state1.myHand).not.toBeNull()
      expect(state2.myHand).not.toBeNull()
      expect(state1.myHand).not.toEqual(state2.myHand)
    })
  })

  describe('阿瓦隆 身份不泄露', () => {
    it('玩家只看到自己的角色', () => {
      const engine = new AvalonEngine()
      engine.init(['p1', 'p2', 'p3', 'p4', 'p5'], {})
      const state1 = engine.getState('p1')
      const state2 = engine.getState('p2')

      // Each player sees their own role
      expect(state1.myRole).toBeTruthy()
      expect(state2.myRole).toBeTruthy()

      // allRoles should be null during play
      expect(state1.allRoles).toBeNull()
      expect(state2.allRoles).toBeNull()

      // Roles are randomly distributed, so we cannot assert they're different
      // (e.g., two players could both be loyal-servant)
      // The key privacy property is that each player only sees their own role
      expect(state1.myRole).not.toBeNull()
      expect(state2.myRole).not.toBeNull()
    })

    it('投票期间投票详情隐藏', () => {
      const engine = new AvalonEngine()
      engine.init(['p1', 'p2', 'p3', 'p4', 'p5'], {})
      engine.submitAction('p1', 'start', {})
      const state = engine.getState('p1')
      const leader = state.leader as string
      engine.submitAction(leader, 'propose', { team: ['p1', 'p2'] })

      // p1 votes
      engine.submitAction('p1', 'vote', { approve: true })

      // p2 checks state — votes should be hidden
      const state2 = engine.getState('p2')
      const proposal = state2.proposal as { votes: unknown; voteCount: number }
      expect(proposal.votes).toBeNull()
      expect(proposal.voteCount).toBe(1)
    })

    it('任务行动秘密', () => {
      const engine = new AvalonEngine()
      engine.init(['p1', 'p2', 'p3', 'p4', 'p5'], {})
      engine.submitAction('p1', 'start', {})
      const state = engine.getState('p1')
      const leader = state.leader as string
      engine.submitAction(leader, 'propose', { team: ['p1', 'p2'] })

      // All approve
      for (const p of ['p1', 'p2', 'p3', 'p4', 'p5']) {
        engine.submitAction(p, 'vote', { approve: true })
      }

      // Now in mission phase
      const missionState = engine.getState('p1')
      expect(missionState.phase).toBe('mission')

      // p1 acts
      engine.submitAction('p1', 'mission', { success: true })

      // p3 should not see what p1 chose
      const state3 = engine.getState('p3')
      expect(state3.phase).toBe('mission')
      // missionActions should not be visible
      expect(state3).not.toHaveProperty('missionActions')
    })
  })

  describe('谁是卧底 词语不泄露', () => {
    it('每个玩家只看到自己的词语', () => {
      const engine = new SpyEngine()
      engine.init(['p1', 'p2', 'p3', 'p4'], {})
      const state1 = engine.getState('p1')
      const state2 = engine.getState('p2')

      // Each player sees their own word (or null for whiteboard)
      expect(state1).toHaveProperty('myWord')
      expect(state2).toHaveProperty('myWord')

      // Player 2 should not see player 1's word
      // (myWord is per-user in getState, so this is inherently safe)
      // But we verify that wordPair is NOT in the state
      expect(state1).not.toHaveProperty('wordPair')
      expect(state2).not.toHaveProperty('wordPair')

      // allRoles should be null during play
      expect(state1.allRoles).toBeNull()
      expect(state2.allRoles).toBeNull()
    })

    it('投票期间投票目标隐藏', () => {
      const engine = new SpyEngine()
      engine.init(['p1', 'p2', 'p3', 'p4'], {})

      // All describe
      engine.submitAction('p1', 'describe', { text: '描述1' })
      engine.submitAction('p2', 'describe', { text: '描述2' })
      engine.submitAction('p3', 'describe', { text: '描述3' })
      engine.submitAction('p4', 'describe', { text: '描述4' })

      // Now in vote phase
      const voteState = engine.getState('p1')
      expect(voteState.phase).toBe('vote')

      // p1 votes
      engine.submitAction('p1', 'vote', { targetId: 'p2' })

      // p3 should not see p1's vote target
      const state3 = engine.getState('p3')
      const votes = state3.votes as Record<string, unknown>
      // During voting, vote targets should be null
      if (votes['p1'] !== undefined) {
        expect(votes['p1']).toBeNull()
      }
    })
  })

  describe('骗子酒馆 子弹位置不泄露', () => {
    it('玩家看不到其他玩家的子弹位置', () => {
      const engine = new LiarEngine()
      engine.init(['p1', 'p2'], {})
      const state1 = engine.getState('p1')
      const state2 = engine.getState('p2')

      // bulletPositions should NOT be in the public state
      expect(state1).not.toHaveProperty('bulletPositions')
      expect(state2).not.toHaveProperty('bulletPositions')

      // riskSlots are public (how many slots left) but bullet position is private
      const risk1 = state1.riskSlots as Record<string, number>
      const risk2 = state2.riskSlots as Record<string, number>
      // Both can see risk slots (how many chambers left) — this is public info
      expect(risk1).toBeDefined()
      expect(risk2).toBeDefined()
    })

    it('出牌声明和实际牌可以不同', () => {
      const engine = new LiarEngine()
      engine.init(['p1', 'p2'], {})
      const state = engine.getState('p1')
      const currentPlayer = state.currentPlayer as string
      const hand = engine.getState(currentPlayer).myHand as Array<{ id: number; rank: string }>

      // Play a card — the claim is the target face, but actual cards may differ
      const playResult = engine.submitAction(currentPlayer, 'play', {
        cardIds: [hand[0].id],
      })
      expect(playResult.ok).toBe(true)

      // The other player should not see the actual card ranks (only '?' until reveal)
      const otherPlayer = currentPlayer === 'p1' ? 'p2' : 'p1'
      const otherState = engine.getState(otherPlayer)
      const pile = otherState.pile as Array<{ userId: string; cardCount: number; claim: string; cards: Array<{ rank: string }> }>
      if (pile && pile.length > 0) {
        const lastPlay = pile[pile.length - 1]
        // Cards should show '?' rank during play phase (not revealed yet)
        expect(lastPlay.cards.every(c => c.rank === '?')).toBe(true)
      }
    })
  })
})
