import { useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button } from '@/design-system/components'
import { gameThemes } from '@/design-system/tokens'
import type { GameThemeId } from '@/design-system/tokens'
import type { ReactNode, CSSProperties } from 'react'
import { ConnectionOverlay } from './ConnectionOverlay'
import { ConnectionInfo, EventLogPanel, QuickPhraseBar, ResultLayer, RulesButton } from './GameOverlay'
import { PresentationSettings } from '@/presentation/PresentationSettings'
import { useStore } from '@/store/useStore'
import { useGameActions, nameOf } from '@/hooks/useGameActions'
import type { GameId } from '@/game-runtime/types'
import { sendQuickPhrase } from '@/game-runtime/realtime'
import { LogOut } from 'lucide-react'
import { gsap } from 'gsap'

export function GameShell({
  gameId,
  roomId,
  children,
  phaseLabel,
  isMyTurn,
  error,
  onRetry,
  noScene,
}: {
  gameId: GameThemeId
  roomId?: string
  children: ReactNode
  phaseLabel?: string
  isMyTurn?: boolean
  error?: string | null
  onRetry?: () => void
  noScene?: boolean
}) {
  const navigate = useNavigate()
  const theme = gameThemes[gameId]
  const sessionId = useStore((s) => s.currentSessionId)
  const state = useStore((s) => s.gameState)
  const startGame = useStore((s) => s.startGame)
  const user = useStore((s) => s.user)
  const room = useStore((s) => s.currentRoom)
  const gameEvents = useStore((s) => s.gameEvents)
  const addGameEvent = useStore((s) => s.addGameEvent)
  const settings = useStore((s) => s.settings)

  // Track state changes to generate events
  const prevStateRef = useRef<Record<string, unknown> | null>(null)
  const eventCounter = useRef(0)
  const wasInGameRef = useRef(Boolean(sessionId))
  const rootRef = useRef<HTMLDivElement>(null)
  const prevVisualStateRef = useRef<Record<string, unknown> | null>(null)

  useEffect(() => {
    if (!state || !rootRef.current) return
    const current = state as Record<string, unknown>
    const previous = prevVisualStateRef.current
    prevVisualStateRef.current = { ...current }
    if (!previous || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const root = rootRef.current
    const changed = (key: string) => JSON.stringify(previous[key]) !== JSON.stringify(current[key])
    const timeline = gsap.timeline({ defaults: { overwrite: 'auto' } })

    if (gameId === 'dou' && changed('lastPlay')) {
      const play = current.lastPlay as { type?: string } | null
      timeline.fromTo(root.querySelector('.dou-play-area'), { y: 20, scale: .94, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: .32, ease: 'back.out(1.5)' })
      if (play?.type === 'bomb' || play?.type === 'rocket') timeline.to(root.querySelector('.table-dou'), { x: 7, repeat: 5, yoyo: true, duration: .045, clearProps: 'transform' })
    }
    if (gameId === 'uno' && changed('topCard')) {
      timeline.fromTo(root.querySelector('.uno-discard-stack'), { y: -24, rotation: -8, scale: .86 }, { y: 0, rotation: 0, scale: 1, duration: .38, ease: 'back.out(1.7)' })
        .fromTo(root.querySelector('.uno-color-ring img'), { rotation: -18, scale: .88 }, { rotation: 0, scale: 1, duration: .3, ease: 'power2.out' }, '<')
    }
    if (gameId === 'avalon' && (changed('proposal') || changed('missionResults'))) {
      timeline.fromTo(root.querySelector('.avalon-ritual-area'), { scale: .98, filter: 'brightness(1.35)' }, { scale: 1, filter: 'brightness(1)', duration: .5, ease: 'power2.out', clearProps: 'filter' })
    }
    if (gameId === 'spy' && changed('voteResult')) {
      timeline.fromTo(root.querySelector('.spy-vote-result'), { y: -16, scale: .9, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: .38, ease: 'back.out(1.5)' })
    }
    if (gameId === 'liar' && (changed('lastResult') || changed('shotCount'))) {
      timeline.to(root.querySelector('.liar-cylinder-prop'), { rotation: '+=300_cw', duration: .7, ease: 'power3.inOut' })
        .to(root.querySelector('.table-liar'), { x: 6, repeat: 5, yoyo: true, duration: .05, clearProps: 'transform' }, '-=.12')
    }

    return () => { timeline.kill() }
  }, [gameId, state])

  useEffect(() => {
    if (sessionId) {
      wasInGameRef.current = true
      return
    }
    // ponytail: only redirect a page that just lost its active game after a room reset.
    if (wasInGameRef.current && roomId && room?.id === roomId && room.status === 'waiting' && !room.sessionId) {
      wasInGameRef.current = false
      navigate(`/room/${roomId}`, { replace: true })
    }
  }, [navigate, room?.id, room?.sessionId, room?.status, roomId, sessionId])

  useEffect(() => {
    if (!state) return
    const prevState = prevStateRef.current
    const currentState = state as Record<string, unknown>

    // Generate events based on state changes
    const generateEvents = () => {
      const events: Array<{ text: string; type: 'play' | 'pass' | 'bid' | 'vote' | 'mission' | 'reveal' | 'info' | 'round' | 'win'; userId?: string }> = []

      // Build player names map from current room seats
      const namesMap = new Map<string, string>()
      room?.seats.forEach((seat) => {
        if (seat.userId) namesMap.set(seat.userId, seat.nickname ?? seat.userId)
      })

      // Check for new lastPlay in dou
      const prevLastPlay = prevState?.lastPlay as { userId: string; cards: unknown[]; type: string } | null
      const currLastPlay = currentState.lastPlay as { userId: string; cards: unknown[]; type: string } | null
      if (currLastPlay && (!prevLastPlay || JSON.stringify(prevLastPlay) !== JSON.stringify(currLastPlay))) {
        if (currLastPlay.type === 'pass' || (currLastPlay.cards as unknown[]).length === 0) {
          // This might be a pass, but dou pass doesn't set lastPlay
        } else {
          events.push({
            text: `出牌 · ${currLastPlay.type}`,
            type: 'play',
            userId: currLastPlay.userId,
          })
        }
      }

      // Check for bid actions
      const prevBids = (prevState?.bidActions as Array<{ userId: string; action: string }>) ?? []
      const currBids = (currentState.bidActions as Array<{ userId: string; action: string }>) ?? []
      if (currBids.length > prevBids.length) {
        const newBid = currBids[currBids.length - 1]
        events.push({
          text: newBid.action === 'call' ? '叫地主' : '不叫',
          type: 'bid',
          userId: newBid.userId,
        })
      }

      // Check for new discard in uno
      const prevDiscard = (prevState?.discardPile as unknown[]) ?? []
      const currDiscard = (currentState.discardPile as unknown[]) ?? []
      if (currDiscard.length > prevDiscard.length) {
        // Find who played - check topCard
        // We can't know who played from state alone, so skip
      }

      // Check for phase change to finished
      const prevPhase = prevState?.phase as string
      const currPhase = currentState.phase as string
      if (currPhase === 'finished' && prevPhase !== 'finished') {
        const winners = currentState.winners as string[]
        if (winners && winners.length > 0) {
          events.push({
            text: `游戏结束 · 胜者：${winners.length}人`,
            type: 'win',
          })
        }
      }

      // Check for mission results in avalon
      const prevMissions = (prevState?.missionResults as unknown[]) ?? []
      const currMissions = (currentState.missionResults as unknown[]) ?? []
      if (currMissions.length > prevMissions.length) {
        const lastMission = currMissions[currMissions.length - 1] as { success: boolean; fails: number }
        events.push({
          text: `任务${currMissions.length}：${lastMission.success ? '成功' : `失败（${lastMission.fails}张反对）`}`,
          type: 'mission',
        })
      }

      // Check for vote result in spy
      const prevVoteResult = prevState?.voteResult
      const currVoteResult = currentState.voteResult
      if (currVoteResult && JSON.stringify(prevVoteResult) !== JSON.stringify(currVoteResult)) {
        const result = currVoteResult as { targetId: string; tied: boolean }
        events.push({
          text: result.tied ? '投票平票，进入加赛' : `${nameOf(namesMap, result.targetId)}被淘汰`,
          type: 'vote',
        })
      }

      // Add events to store
      for (const e of events) {
        eventCounter.current++
        addGameEvent({
          id: `evt-${Date.now()}-${eventCounter.current}`,
          text: e.text,
          type: e.type,
          userId: e.userId,
          timestamp: Date.now(),
        })
      }
    }

    if (prevState !== null) {
      generateEvents()
    }
    prevStateRef.current = { ...currentState }
  }, [state, addGameEvent, room])

  // Build player names map
  const playerNames = new Map<string, string>()
  room?.seats.forEach((seat) => {
    if (seat.userId) playerNames.set(seat.userId, seat.nickname ?? seat.userId)
  })

  // Determine waiting info
  const waitingInfo = (() => {
    if (!state) return null
    const phase = state.phase as string
    const currentPlayer = state.currentPlayer as string | undefined
    const leader = state.leader as string | undefined
    const describeIndex = state.describeIndex as string | undefined
    const tieBreakDescribeIndex = state.tieBreakDescribeIndex as string | undefined

    // For dou/uno
    if (currentPlayer && phase !== 'finished') {
      const waitingName = playerNames.get(currentPlayer) ?? currentPlayer
      if (currentPlayer === user?.id) return null // It's our turn
      return `等待 ${waitingName} 行动`
    }

    // For avalon
    if (leader && phase === 'proposal') {
      const waitingName = playerNames.get(leader) ?? leader
      if (leader === user?.id) return null
      return `等待队长 ${waitingName} 提名`
    }

    // For spy
    if (describeIndex && phase === 'describe') {
      const waitingName = playerNames.get(describeIndex) ?? describeIndex
      if (describeIndex === user?.id) return null
      return `等待 ${waitingName} 发言`
    }

    if (phase === 'vote') {
      const proposal = state.proposal as { voteCount: number; totalPlayers: number } | null
      if (proposal) {
        return `投票中 · ${proposal.voteCount}/${proposal.totalPlayers} 已提交`
      }
    }

    if (tieBreakDescribeIndex && phase === 'tie-break') {
      const waitingName = playerNames.get(tieBreakDescribeIndex) ?? tieBreakDescribeIndex
      if (tieBreakDescribeIndex === user?.id) return null
      return `等待 ${waitingName} 加赛发言`
    }

    return null
  })()

  if (!theme) {
    return (
      <div className="scene-panel p-8 text-center space-y-4">
        <p className="text-club-parchment">未知游戏类型</p>
        <Button variant="secondary" onClick={() => navigate('/lobby')}>返回大厅</Button>
      </div>
    )
  }

  if (!sessionId || !state) {
    const canStart = room?.hostId === user?.id
    return (
      <div className="scene-panel p-8 text-center space-y-4">
        <p className="text-club-parchment">还没有正在进行的牌局</p>
        <p className="text-sm text-club-parchment-dim">
          请由房主在房间内开始游戏；如果你刷新了页面，先回房间重新同步。
        </p>
        <div className="flex justify-center gap-2">
          {canStart && roomId && (
            <Button variant="brass" onClick={async () => {
              const res = await startGame(roomId)
              if (res.ok) navigate(`/play/${gameId}/${roomId}`)
            }}>
              开始游戏
            </Button>
          )}
          <Button variant="secondary" onClick={() => navigate(roomId ? `/room/${roomId}` : '/lobby')}>
            {roomId ? '回房间' : '返回大厅'}
          </Button>
        </div>
      </div>
    )
  }

  const stateGameId = state.gameId as string | undefined
  if (stateGameId && stateGameId !== gameId) {
    return (
      <div className="scene-panel p-8 text-center space-y-4">
        <p className="text-club-parchment">牌局类型不匹配</p>
        <p className="text-sm text-club-parchment-dim">
          当前房间是"{gameThemes[stateGameId as GameThemeId]?.name ?? stateGameId}"，不能用"{theme.name}"页面显示。
        </p>
        <Button variant="brass" onClick={() => navigate(roomId ? `/room/${roomId}` : '/lobby')}>返回正确房间</Button>
      </div>
    )
  }

  // Build the scene background style
  const fallbackBg = theme.bg
  const cssBg = theme.sceneCssBg
  const sceneBgStyle: CSSProperties = theme.sceneImage
    ? { backgroundImage: `url('${theme.sceneImage}')` }
    : { background: cssBg ?? fallbackBg }

  const isFinished = (state.phase as string) === 'finished'
  const winners = (state.winners as string[]) ?? []
  const isHost = room?.hostId === user?.id

  return (
    <div ref={rootRef} className={`scene-root scene-enter ${isMyTurn ? 'my-turn' : ''} ${noScene ? 'scene-mode' : ''}`}>
      {!noScene && (
        <>
          {/* Fixed full-viewport background layers */}
          <div className="scene-bg" style={sceneBgStyle} aria-hidden />
          <div className="scene-overlay" style={{ background: theme.sceneOverlay }} aria-hidden />
          <div className="scene-vignette" aria-hidden />
        </>
      )}

      {/* ponytail: floating header replaces full-width bar so the table
          becomes the first visual focus; only essential controls remain. */}
      <div className="scene-floating-header">
        <ConnectionOverlay />
        <ConnectionInfo />
        <div className="scene-floating-controls">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg sm:text-xl shrink-0">{theme.icon}</span>
            <span className="font-serif text-sm sm:text-base text-club-parchment truncate">{theme.name}</span>
            {phaseLabel && <Badge variant="brass">{phaseLabel}</Badge>}
            {isMyTurn && <Badge variant="green">轮到你</Badge>}
          </div>
          <div className="flex gap-1.5 items-center shrink-0">
            <RulesButton gameId={gameId as GameId} />
            <PresentationSettings />
            {roomId && (
              <button
                className="scene-exit-btn touch-target"
                onClick={() => navigate(`/room/${roomId}`)}
                aria-label="返回房间"
                title="返回房间"
              >
                <LogOut className="w-4 h-4" aria-hidden />
              </button>
            )}
          </div>
        </div>
        {waitingInfo && !isFinished && (
          <div className="waiting-indicator mt-1">
            <span className="waiting-dot" />
            <span className="text-[11px] text-club-parchment-dim">{waitingInfo}</span>
          </div>
        )}
      </div>

      {/* Game content — fills the viewport, table is the visual focus */}
      <div className="scene-game-area">
        {error && (
          <div className="scene-error-banner">
            {error}
            {onRetry && <button onClick={onRetry} className="ml-2 underline">重试</button>}
          </div>
        )}
        {children}
      </div>

      {/* Foldable table dock — event log + quick phrases, doesn't block main content */}
      <div className="table-dock">
        <EventLogPanel events={gameEvents} playerNames={playerNames} />
        <QuickPhraseBar
          onSendPhrase={async (phrase, emoji) => {
            const currentRoom = useStore.getState().currentRoom
            const targetRoomId = currentRoom?.id ?? roomId
            if (!targetRoomId) return

            const ok = sendQuickPhrase(targetRoomId, phrase, emoji)
            if (!ok) {
              // Could not send: not connected, invalid phrase, or rate limited
              return
            }

            // Local echo for sender
            useStore.getState().addGameEvent({
              id: `phrase-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              text: phrase,
              type: 'phrase',
              userId: useStore.getState().user?.id,
              timestamp: Date.now(),
            })
          }}
          disabled={isFinished}
        />
      </div>

      {/* Result overlay */}
      {isFinished && (
        <ResultLayer
          gameId={gameId}
          roomId={roomId}
          state={state as Record<string, unknown>}
          playerNames={playerNames}
          winners={winners}
          user={user}
          isHost={isHost}
          onPlayAgain={async () => {
            if (!roomId) return
            const res = await useStore.getState().resetRoom(roomId)
            if (res.ok) navigate(`/room/${roomId}`)
          }}
        />
      )}
    </div>
  )
}

export function InfoCard({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="scene-info-card px-3 py-2">
      <p className="text-[11px] text-club-parchment-dim/60">{label}</p>
      <p className="text-sm text-club-parchment truncate">{value}</p>
    </div>
  )
}

export function PlayerList({
  players,
  playerNames,
  currentUserId,
  state,
}: {
  players: string[]
  playerNames: Map<string, string>
  currentUserId?: string
  state: Record<string, unknown>
}) {
  const handCounts = state.handCounts as Record<string, number> | undefined
  const eliminated = state.eliminated as string[] | undefined
  return (
    <aside className="scene-side-panel p-4 space-y-3">
      <h2 className="page-title text-lg">玩家</h2>
      {players.map((id) => {
        const isCurrent = state.currentPlayer === id || state.describeIndex === id || state.leader === id
        const isEliminated = eliminated?.includes(id)
        return (
          <div
            key={id}
            className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 ${
              isCurrent ? 'bg-club-brass/15 ring-1 ring-club-brass/30' : 'bg-club-ink/30'
            } ${isEliminated ? 'opacity-40' : ''}`}
          >
            <div className="flex items-center gap-2">
              {isCurrent && <span className="w-2 h-2 rounded-full bg-club-brass animate-pulse" />}
              <span className="text-sm text-club-parchment truncate">
                {playerNames.get(id) ?? id}
                {id === currentUserId && ' (你)'}
              </span>
            </div>
            <span className="text-xs text-club-parchment-dim">
              {isEliminated ? '已淘汰' : handCounts && id in handCounts ? `${handCounts[id]} 张` : ''}
            </span>
          </div>
        )
      })}
    </aside>
  )
}
