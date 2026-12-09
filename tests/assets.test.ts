import { describe, expect, it } from 'vitest'
import manifest from '../public/assets/generated/ASSET-MANIFEST.json'
import { SCENE_SOUNDS } from '@/presentation/audio/cues'

type Manifest = {
  license: string
  generator: string
  textures: Record<string, { table: string; cardBack: string }>
  audio: Record<string, Record<string, { file: string; bytes: number }>>
}

const m = manifest as Manifest

describe('资产管线（M2 R6 原创约束 + 五款覆盖）', () => {
  it('A-10: 清单声明原创生成，禁止商业素材混入', () => {
    expect(m.license).toBe('original-generated')
    expect(m.generator).toBe('scripts/gen-assets.mjs')
  })

  it('A-11: 五款游戏各有独立桌面材质与牌背', () => {
    const games = Object.keys(m.textures).sort()
    expect(games).toEqual(['avalon', 'dou', 'liar', 'spy', 'uno'])
    const tables = games.map((g) => m.textures[g].table)
    expect(new Set(tables).size).toBe(games.length)
    for (const game of games) {
      expect(m.textures[game].cardBack).not.toBe(m.textures[game].table)
    }
  })

  it('A-12: 每款游戏至少 4 条原创音效，单款体积 <200KB', () => {
    for (const [game, cues] of Object.entries(m.audio)) {
      expect(Object.keys(cues).length).toBeGreaterThanOrEqual(4)
      const total = Object.values(cues).reduce((sum, cue) => sum + cue.bytes, 0)
      expect(total, `${game} 音效体积`).toBeLessThan(200 * 1024)
    }
  })

  it('A-13: 运行时 cue 表与生成音效同源覆盖五款', () => {
    expect(Object.keys(SCENE_SOUNDS).sort()).toEqual(Object.keys(m.audio).sort())
  })

  it('A-14: 资产路径全部落在 assets/generated 下', () => {
    const files = [
      ...Object.values(m.textures).flatMap((t) => [t.table, t.cardBack]),
      ...Object.values(m.audio).flatMap((cues) => Object.values(cues).map((c) => c.file)),
    ]
    expect(files.length).toBe(30)
    for (const file of files) expect(file.startsWith('assets/generated/')).toBe(true)
  })
})