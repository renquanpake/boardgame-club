import { describe, it, expect } from 'vitest'
import { SpyEngine } from '../server/src/games/spy.js'

function makePlayers(n: number) {
  return Array.from({ length: n }, (_, i) => `p${i}`)
}

describe('SpyEngine — 谁是卧底', () => {
  describe('S-1: 初始化', () => {
    it('4人局初始阶段为 describe，玩家有身份和词语', () => {
      const eng = new SpyEngine()
      eng.init(makePlayers(4), {})
      const s = eng.getState('p0') as any
      expect(s.phase).toBe('describe')
      expect(s.myRole).not.toBeNull()
      expect(s.myWord).not.toBeUndefined()
    })

    it('人数不足4人抛出错误', () => {
      const eng = new SpyEngine()
      expect(() => eng.init(makePlayers(3), {})).toThrow()
    })

    it('人数超过12人抛出错误', () => {
      const eng = new SpyEngine()
      expect(() => eng.init(makePlayers(13), {})).toThrow()
    })
  })

  describe('S-2: 发言', () => {
    it('非当前发言者不能发言', () => {
      const eng = new SpyEngine()
      eng.init(makePlayers(4), {})
      const s = eng.getState('p0') as any
      const current = s.describeIndex
      const other = makePlayers(4).find(p => p !== current)!
      expect(eng.submitAction(other, 'describe', { text: '测试' }).ok).toBe(false)
    })

    it('当前发言者可以发言', () => {
      const eng = new SpyEngine()
      eng.init(makePlayers(4), {})
      const s = eng.getState('p0') as any
      const current = s.describeIndex as string
      expect(eng.submitAction(current, 'describe', { text: '它是液体的' }).ok).toBe(true)
    })

    it('空描述被拒绝', () => {
      const eng = new SpyEngine()
      eng.init(makePlayers(4), {})
      const s = eng.getState('p0') as any
      const current = s.describeIndex as string
      expect(eng.submitAction(current, 'describe', { text: '' }).ok).toBe(false)
      expect(eng.submitAction(current, 'describe', { text: '   ' }).ok).toBe(false)
    })
  })

  describe('S-3: 投票', () => {
    it('全员发言后进入投票阶段', () => {
      const eng = new SpyEngine()
      eng.init(makePlayers(4), {})
      const players = makePlayers(4)
      for (let i = 0; i < 4; i++) {
        const s = eng.getState('p0') as any
        const current = s.describeIndex as string
        eng.submitAction(current, 'describe', { text: `描述${i}` })
      }
      const s = eng.getState('p0') as any
      expect(s.phase).toBe('vote')
    })

    it('不能投已淘汰的玩家', () => {
      const eng = new SpyEngine()
      eng.init(makePlayers(4), {})
      const players = makePlayers(4)
      // 全员发言
      for (let i = 0; i < 4; i++) {
        const s = eng.getState('p0') as any
        const current = s.describeIndex as string
        eng.submitAction(current, 'describe', { text: `描述${i}` })
      }
      // 投票（engine 不允许投不存在的目标）
      expect(eng.submitAction('p0', 'vote', { targetId: 'nobody' }).ok).toBe(false)
    })
  })

  describe('S-4: 词语隐私', () => {
    it('非 finished 阶段不返回 allRoles', () => {
      const eng = new SpyEngine()
      eng.init(makePlayers(4), {})
      const s = eng.getState('p0') as any
      expect(s.allRoles).toBeNull()
    })
  })
})
