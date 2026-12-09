import { useStore } from '@/store/useStore'
import type { Scenario } from '@/game-runtime/types'
import { useState } from 'react'

const scenarios: { id: Scenario; label: string }[] = [
  { id: 'normal', label: '正常' },
  { id: 'password-error', label: '密码错误' },
  { id: 'account-not-found', label: '账号不存在' },
  { id: 'register-conflict', label: '注册冲突' },
  { id: 'search-empty', label: '搜索无结果' },
  { id: 'invite-rejected', label: '邀请被拒' },
  { id: 'room-full', label: '房间已满' },
  { id: 'network-slow', label: '网络慢' },
]

export function ScenarioSwitcher() {
  const scenario = useStore((s) => s.scenario)
  const setScenario = useStore((s) => s.setScenario)
  const [open, setOpen] = useState(false)

  return (
    <div className="dev-scenario hidden sm:block fixed bottom-4 right-4 z-50 select-none">
      <button
        onClick={() => setOpen(!open)}
        className="touch-target flex items-center gap-2 px-4 py-2 bg-club-stone/90 border border-club-brass/30 rounded-full text-xs text-club-parchment-dim backdrop-blur-sm hover:bg-club-stone transition-colors"
        aria-label="开发场景切换"
      >
        <span className="w-2 h-2 rounded-full bg-club-brass animate-pulse" />
        DEV: {scenarios.find((s) => s.id === scenario)?.label}
      </button>
      {open && (
        <div className="mt-2 card-club p-2 min-w-[180px] animate-slide-up">
          <div className="text-xs text-club-brass mb-2 px-2 font-medium">场景切换器</div>
          {scenarios.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setScenario(s.id)
                setOpen(false)
              }}
              className={`w-full text-left px-3 py-2 rounded text-xs transition-colors ${
                scenario === s.id
                  ? 'bg-club-brass/20 text-club-brass-bright'
                  : 'text-club-parchment-dim hover:bg-club-walnut/50'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
