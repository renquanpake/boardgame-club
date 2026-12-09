import { describe, it, expect } from 'vitest'
import { AvalonEngine } from '../server/src/games/avalon.js'

function makePlayers(n: number) {
  return Array.from({ length: n }, (_, i) => `p${i}`)
}

describe('AvalonEngine — 阿瓦隆', () => {
  describe('A-1: 初始化', () => {
    it('5人局初始阶段为 night，有队长和身份', () => {
      const eng = new AvalonEngine()
      eng.init(makePlayers(5), {})
      const s = eng.getState('p0') as any
      expect(s.phase).toBe('night')
      expect(s.myRole).not.toBeNull()
      expect(s.leader).not.toBeNull()
    })

    it('人数不足5人抛出错误', () => {
      const eng = new AvalonEngine()
      expect(() => eng.init(makePlayers(4), {})).toThrow()
    })

    it('人数超过10人抛出错误', () => {
      const eng = new AvalonEngine()
      expect(() => eng.init(makePlayers(11), {})).toThrow()
    })
  })

  describe('A-2: 开始游戏', () => {
    it('start 后进入 proposal 阶段', () => {
      const eng = new AvalonEngine()
      eng.init(makePlayers(5), {})
      expect(eng.submitAction('p0', 'start', {}).ok).toBe(true)
      const s = eng.getState('p0') as any
      expect(s.phase).toBe('proposal')
    })
  })

  describe('A-3: 提名队伍', () => {
    it('非队长不能提名', () => {
      const eng = new AvalonEngine()
      eng.init(makePlayers(5), {})
      eng.submitAction('p0', 'start', {})
      const s = eng.getState('p0') as any
      const nonLeader = makePlayers(5).find(p => p !== s.leader)!
      expect(eng.submitAction(nonLeader, 'propose', { team: ['p0', 'p1'] }).ok).toBe(false)
    })

    it('错误队伍人数被拒绝', () => {
      const eng = new AvalonEngine()
      eng.init(makePlayers(5), {})
      eng.submitAction('p0', 'start', {})
      const s = eng.getState('p0') as any
      const leader = s.leader as string
      // 5人第1个任务需要2人，故意提1人
      expect(eng.submitAction(leader, 'propose', { team: ['p0'] }).ok).toBe(false)
    })

    it('正确队伍人数通过，进入投票', () => {
      const eng = new AvalonEngine()
      eng.init(makePlayers(5), {})
      eng.submitAction('p0', 'start', {})
      const s = eng.getState('p0') as any
      const leader = s.leader as string
      expect(eng.submitAction(leader, 'propose', { team: ['p0', 'p1'] }).ok).toBe(true)
      expect((eng.getState('p0') as any).phase).toBe('vote')
    })
  })

  describe('A-4: 投票隐私', () => {
    it('投票阶段不泄露具体票型', () => {
      const eng = new AvalonEngine()
      eng.init(makePlayers(5), {})
      eng.submitAction('p0', 'start', {})
      const s = eng.getState('p0') as any
      const leader = s.leader as string
      eng.submitAction(leader, 'propose', { team: ['p0', 'p1'] })

      // 一人投票
      eng.submitAction('p0', 'vote', { approve: true })

      // 另一人查看状态——不应看到具体投了什么
      const s2 = eng.getState('p1') as any
      expect(s2.phase).toBe('vote')
      expect(s2.proposal).not.toBeNull()
      expect(s2.proposal.votes).toBeNull()
      expect(s2.proposal.voteCount).toBe(1)
      expect(s2.proposal.totalPlayers).toBe(5)
    })
  })

  describe('A-5: 身份不泄露', () => {
    it('非 finished 阶段不返回 allRoles', () => {
      const eng = new AvalonEngine()
      eng.init(makePlayers(5), {})
      eng.submitAction('p0', 'start', {})
      const s = eng.getState('p0') as any
      expect(s.allRoles).toBeNull()
    })
  })
})

describe('AvalonEngine — 官方规则锁定（M1 R4）', () => {
  describe('A-10: 各人数正邪配置', () => {
    const CASES: Array<[number, number, number]> = [
      [5, 3, 2], [6, 4, 2], [7, 4, 3], [8, 5, 3], [9, 6, 3], [10, 6, 4],
    ]
    for (const [n, good, evil] of CASES) {
      it(`${n}人 → 好${good}坏${evil}`, () => {
        const eng = new AvalonEngine()
        eng.init(makePlayers(n), {})
        const roles = Array.from(((eng as any).roles as Map<string, string>).values())
        expect(roles.filter(r => !['assassin', 'minion', 'morgana', 'mordred', 'oberon'].includes(r)).length).toBe(good)
        expect(roles.filter(r => ['assassin', 'minion', 'morgana', 'mordred', 'oberon'].includes(r)).length).toBe(evil)
      })
    }
  })

  describe('A-11: 夜晚可见性矩阵', () => {
    function initNight(n = 6, settings: Record<string, unknown> = { morgana: true, mordred: true, oberon: true, percival: true }) {
      const eng = new AvalonEngine()
      eng.init(makePlayers(n), settings)
      return eng as any
    }

    it('坏人（除奥伯伦）互见，奥伯伦孤立', () => {
      const e = initNight()
      for (const [p, info] of e.nightInfo as Map<string, any>) {
        if (['assassin', 'minion', 'morgana', 'mordred'].includes(info.role)) {
          for (const peer of info.evilPlayers ?? []) {
            expect(['assassin', 'minion', 'morgana', 'mordred']).toContain((e.roles.get(peer) as string))
            expect(peer).not.toBe('oberon')  // 名单里不会出现奥伯伦（按角色反查）
          }
        }
        if (info.role === 'oberon') expect(info.evilPlayers).toBeUndefined()
      }
    })

    it('梅林见坏人不含莫德雷德', () => {
      const e = initNight()
      for (const [, info] of e.nightInfo as Map<string, any>) {
        if (info.role === 'merlin') {
          for (const peer of info.evilPlayers ?? []) {
            expect(e.roles.get(peer)).not.toBe('mordred')
          }
        }
      }
    })

    it('派西维尔看到的候选恰为梅林+莫甘娜', () => {
      let checked = false
      for (let i = 0; i < 80 && !checked; i++) {
        const e = initNight()
        const hasMorgana = [...(e.roles as Map<string, string>).values()].includes('morgana')
        if (!hasMorgana) continue
        for (const [, info] of e.nightInfo as Map<string, any>) {
          if (info.role === 'percival') {
            const roles = (info.percivalSees as string[]).map((x: string) => e.roles.get(x))
            expect(roles).toContain('merlin')
            expect(roles).toContain('morgana')
            expect(info.percivalSees).toHaveLength(2)
            checked = true
          }
        }
      }
      expect(checked).toBe(true)
    })
  })

  describe('A-12: 刺杀阶段', () => {
    function enterAssassin(): { eng: AvalonEngine; e: any } {
      const eng = new AvalonEngine()
      eng.init(makePlayers(5), {})
      const e = eng as any
      e.phase = 'assassin'
      return { eng, e }
    }

    it('非刺客刺杀被拒绝', () => {
      const { eng, e } = enterAssassin()
      const nonAssassin = e.players.find((p: string) => e.roles.get(p) !== 'assassin')!
      const target = e.players.find((p: string) => p !== nonAssassin)!
      const r = eng.submitAction(nonAssassin, 'assassinate', { targetId: target })
      expect(r.ok).toBe(false)
    })

    it('刺中梅林 → 邪恶获胜；刺错 → 正义获胜', () => {
      for (const wantMerlin of [true, false]) {
        const { eng, e } = enterAssassin()
        const assassin = e.players.find((p: string) => e.roles.get(p) === 'assassin')!
        const target = e.players.find((p: string) => (e.roles.get(p) === 'merlin') === wantMerlin)!
        const r = eng.submitAction(assassin, 'assassinate', { targetId: target })
        expect(r.ok).toBe(true)
        if (r.ok) {
          expect((r.state as any).evilWins).toBe(wantMerlin)
        }
      }
    })
  })
})
