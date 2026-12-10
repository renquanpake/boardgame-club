import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Badge, Modal } from '@/design-system/components'
import { gameThemes } from '@/design-system/tokens'
import type { GameThemeId } from '@/design-system/tokens'
import { ConnectionOverlay } from './ConnectionOverlay'
import { useStore } from '@/store/useStore'
import type { GameEvent } from '@/store/useStore'
import type { GameId } from '@/game-runtime/types'
import { gameRules } from './GameRules'
import type { RealtimeStatus } from '@/game-runtime/types'
import type { ReactNode, CSSProperties } from 'react'
import { Brain, Flag, Frown, PartyPopper, ThumbsUp, Zap } from 'lucide-react'

// ─── Quick Phrases ───────────────────────────────────────────────

const QUICK_PHRASES = [
  { id: 'nice', label: '好牌！', emoji: '👍' },
  { id: 'thinking', label: '让我想想', emoji: '🤔' },
  { id: 'oops', label: '可惜了', emoji: '😅' },
  { id: 'gg', label: '认输', emoji: '🏳️' },
  { id: 'go', label: '快出牌', emoji: '⚡' },
  { id: 'wow', label: '厉害', emoji: '🎉' },
] as const

const phraseIcons = {
  '👍': ThumbsUp,
  '🤔': Brain,
  '😅': Frown,
  '🏳️': Flag,
  '⚡': Zap,
  '🎉': PartyPopper,
} as const

function QuickPhraseIcon({ code }: { code: string }) {
  const PhraseIcon = phraseIcons[code as keyof typeof phraseIcons] ?? PartyPopper
  return <PhraseIcon size={17} strokeWidth={1.8} aria-hidden />
}

interface QuickPhraseBubble {
  userId: string
  nickname: string
  phrase: string
  emoji: string
  timestamp: number
}

export function QuickPhraseBar({
  onSendPhrase,
  disabled,
}: {
  onSendPhrase?: (phrase: string, emoji: string) => void
  disabled?: boolean
}) {
  const settings = useStore((s) => s.settings)
  const [bubbles, setBubbles] = useState<QuickPhraseBubble[]>([])
  const sendRef = useRef<{ phrase: string; emoji: string; ts: number } | null>(null)

  // Listen for phrases from other players via game events
  const gameEvents = useStore((s) => s.gameEvents)
  const currentRoom = useStore((s) => s.currentRoom)
  const lastPhraseIdRef = useRef('')

  useEffect(() => {
    if (!settings.quickPhrasesEnabled) return
    // Newest first: the array is append-ordered, and find() on the oldest
    // phrase event stalls every later bubble after the 4s window passes.
    let latest: GameEvent | undefined
    for (let i = gameEvents.length - 1; i >= 0; i--) {
      if (gameEvents[i].type === 'phrase') { latest = gameEvents[i]; break }
    }
    if (!latest || latest.id === lastPhraseIdRef.current) return
    lastPhraseIdRef.current = latest.id
    // Stale replay guard: events from before this bar mounted (e.g. a
    // previous game's tail) must not bubble.
    if (Date.now() - latest.timestamp > 4000) return
    const userId = latest.userId
    if (!userId) return
    const currentUser = useStore.getState().user
    if (userId === currentUser?.id) return

    const matchingPhrase = QUICK_PHRASES.find((item) => item.label === latest.text)
    const phrase = latest.text
    const emoji = matchingPhrase?.emoji ?? ''
    const ts = latest.timestamp
    setBubbles((prev) => {
      const exists = prev.some((b) => b.userId === userId && b.timestamp === ts)
      if (exists) return prev
      const seat = currentRoom?.seats.find((s) => s.userId === userId)
      const nickname = seat?.nickname ?? userId
      const next: QuickPhraseBubble[] = [...prev, { userId, nickname, phrase, emoji, timestamp: ts }]
      return next
    })
    const timer = setTimeout(() => {
      setBubbles((prev) => prev.filter((b) => b.timestamp !== ts))
    }, 4000)
    return () => clearTimeout(timer)
  }, [gameEvents, settings.quickPhrasesEnabled, currentRoom])

  const handleSend = useCallback((phrase: string, emoji: string) => {
    // Simple dedup/frequency limit: ignore if same phrase sent within 2s
    const now = Date.now()
    const lastSend = sendRef.current
    if (lastSend && lastSend.phrase === phrase && lastSend.emoji === emoji && now - lastSend.ts < 2000) {
      return
    }
    sendRef.current = { phrase, emoji, ts: now }
    onSendPhrase?.(phrase, emoji)
  }, [onSendPhrase])

  if (!settings.quickPhrasesEnabled) return null

  return (
    <div>
      {/* Bubbles from other players */}
      <div className="quick-phrase-bubbles" aria-live="polite" aria-atomic="false">
        {bubbles.map((b) => (
          <div key={`${b.userId}-${b.timestamp}`} className="quick-phrase-bubble animate-fade-in">
            <span className="text-xs text-club-brass">{b.nickname}</span>
            <span className="ml-1 text-sm quick-phrase-copy"><QuickPhraseIcon code={b.emoji} /> {b.phrase}</span>
          </div>
        ))}
      </div>
      {/* Quick phrase buttons */}
      <div className={`quick-phrase-bar ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
        {QUICK_PHRASES.map((p) => (
          <button
            key={p.id}
            onClick={() => handleSend(p.label, p.emoji)}
            className="quick-phrase-btn touch-target"
            aria-label={`发送：${p.label}`}
            disabled={disabled}
          >
            <QuickPhraseIcon code={p.emoji} />
            <span className="text-[10px]">{p.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Event Log ───────────────────────────────────────────────────

export function EventLogPanel({ events, playerNames }: { events: GameEvent[]; playerNames: Map<string, string> }) {
  const [expanded, setExpanded] = useState(false)
  const recentEvents = events.slice(-5)
  const displayEvents = expanded ? events.slice(-30).reverse() : recentEvents.slice(-3).reverse()

  if (events.length === 0) return null

  return (
    <div>
      <button
        className="event-log-toggle touch-target"
        onClick={() => setExpanded(!expanded)}
        aria-label={expanded ? '收起事件记录' : '展开事件记录'}
        aria-expanded={expanded}
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 8v4l3 3M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-xs">事件记录</span>
        <Badge>{events.length}</Badge>
      </button>
      {expanded && (
        <div className="event-log-list animate-fade-in" role="log" aria-label="游戏事件记录">
          {displayEvents.map((e) => (
            <div key={e.id} className={`event-log-item event-type-${e.type}`}>
              <span className="event-log-time">
                {new Date(e.timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className="event-log-text">
                {e.userId ? `${playerNames.get(e.userId) ?? e.userId}：` : ''}
                {e.text}
              </span>
            </div>
          ))}
        </div>
      )}
      {!expanded && displayEvents.length > 0 && (
        <div className="event-log-preview" role="log" aria-label="最近事件">
          {displayEvents.map((e) => (
            <div key={e.id} className={`event-log-item event-type-${e.type}`}>
              <span className="event-log-text">
                {e.userId ? `${playerNames.get(e.userId) ?? e.userId}：` : ''}
                {e.text}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Connection Info ─────────────────────────────────────────────

const reconnectMessages: Record<RealtimeStatus, string> = {
  disconnected: '与服务器断开连接，正在尝试重新连接…',
  connecting: '正在连接服务器…',
  connected: '',
  reconnecting: '正在重连…系统将自动恢复你的游戏状态',
}

export function ConnectionInfo() {
  const status = useStore((s) => s.realtimeStatus)
  if (status === 'connected') return null

  return (
    <div className="connection-info-banner" role="alert" aria-live="assertive">
      <div className="flex items-center gap-2">
        <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
          <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <div>
          <p className="text-sm font-medium text-club-parchment">{reconnectMessages[status]}</p>
          <p className="text-xs text-club-parchment-dim mt-0.5">
            你的操作已暂停，重连后将自动恢复当前局面
          </p>
        </div>
      </div>
    </div>
  )
}

// ─── Result Layer ────────────────────────────────────────────────

export function ResultLayer({
  gameId,
  roomId,
  state,
  playerNames,
  winners,
  user,
  isHost,
  onPlayAgain,
}: {
  gameId: GameThemeId
  roomId?: string
  state: Record<string, unknown>
  playerNames: Map<string, string>
  winners: string[]
  user?: { id: string } | null
  isHost: boolean
  onPlayAgain: () => void
}) {
  const navigate = useNavigate()
  const gameEvents = useStore((s) => s.gameEvents)
  const theme = gameThemes[gameId]
  const phase = state.phase as string
  const isFinished = phase === 'finished'
  const isWinner = winners.includes(user?.id ?? '')
  const allRoles = state.allRoles as Record<string, string> | null
  const score = state.score as { landlordWin: boolean; baseScore: number; multiplier: number; finalScore: number; spring: boolean; antiSpring: boolean } | null

  if (!isFinished) return null

  return (
    <div className="result-overlay" role="dialog" aria-modal="true" aria-label="游戏结果">
      <div className="result-card animate-modal-enter">
        {/* Win/Loss header */}
        <div className={`result-header ${isWinner ? 'result-win' : 'result-lose'}`}>
          <p className="font-serif text-2xl">
            {isWinner ? '胜利！' : '失败'}
          </p>
          <p className="text-sm opacity-80">{theme.name}</p>
        </div>

        {/* Key data */}
        <div className="result-body space-y-3">
          {/* Winners */}
          <div>
            <p className="text-xs text-club-parchment-dim mb-1">获胜者</p>
            <div className="flex flex-wrap gap-1">
              {winners.length > 0 ? winners.map((w) => (
                <Badge key={w} variant="brass">{playerNames.get(w) ?? w}</Badge>
              )) : <span className="text-sm text-club-parchment-dim">无</span>}
            </div>
          </div>

          {/* Game-specific data */}
          {score && (
            <div>
              <p className="text-xs text-club-parchment-dim mb-1">计分</p>
              <div className="text-sm text-club-parchment space-y-0.5">
                <p>基础分：{score.baseScore} · 倍数：{score.multiplier}x</p>
                <p className="text-club-brass">最终得分：{score.finalScore}</p>
                {score.spring && <p className="text-club-brass">春天！倍数翻倍</p>}
                {score.antiSpring && <p className="text-club-brass">反春天！倍数翻倍</p>}
              </div>
            </div>
          )}

          {/* Final roles (for hidden-role games) */}
          {allRoles && (
            <div>
              <p className="text-xs text-club-parchment-dim mb-1">身份揭示</p>
              <div className="text-xs text-club-parchment-dim space-y-0.5">
                {Object.entries(allRoles).map(([id, role]) => (
                  <p key={id}>{playerNames.get(id) ?? id}：{role}</p>
                ))}
              </div>
            </div>
          )}

          {/* Game record summary */}
          {gameEvents.length > 0 && (
            <div>
              <p className="text-xs text-club-parchment-dim mb-1">本局记录（最近5条）</p>
              <div className="text-xs text-club-parchment-dim space-y-0.5 max-h-24 overflow-y-auto">
                {gameEvents.slice(-5).reverse().map((e) => (
                  <p key={e.id}>
                    {e.userId ? `${playerNames.get(e.userId) ?? e.userId}：` : ''}
                    {e.text}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="result-actions">
          {isHost && roomId && (
            <Button
              variant="brass"
              onClick={onPlayAgain}
            >
              再来一局
            </Button>
          )}
          {roomId && (
            <Button
              variant="secondary"
              onClick={() => navigate(`/room/${roomId}`)}
            >
              返回房间
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => navigate('/lobby')}
          >
            返回大厅
          </Button>
        </div>
      </div>
    </div>
  )
}

// ─── Rules Modal ─────────────────────────────────────────────────

export function RulesButton({ gameId }: { gameId: GameId }) {
  const [open, setOpen] = useState(false)
  const rules = gameRules[gameId]

  return (
    <>
      <button
        className="rules-entry-btn touch-target"
        onClick={() => setOpen(true)}
        aria-label="查看游戏规则"
        title="游戏规则"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 6.253v13M12 6.253c1.168-.775 2.754-1.253 4.5-1.253 1.747 0 3.332.478 4.5 1.253v13c-1.168-.775-2.754-1.253-4.5-1.253-1.747 0-3.332.478-4.5-1.253M12 6.253C10.832 5.478 9.247 5 7.5 5 5.754 5 4.168 5.478 3 6.253v13C4.168 19.478 5.754 20 7.5 20c1.747 0 3.332-.478 4.5-1.253" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-xs">规则</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`${gameThemes[gameId as GameThemeId].name} · 游戏规则`}>
        <div className="space-y-4">
          {rules.map((section, i) => (
            <div key={i}>
              <h4 className="text-sm font-bold text-club-brass mb-1.5">{section.title}</h4>
              <ul className="space-y-1">
                {section.items.map((item, j) => (
                  <li key={j} className="text-xs text-club-parchment-dim flex gap-1.5">
                    <span className="text-club-brass-dim">·</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Modal>
    </>
  )
}
