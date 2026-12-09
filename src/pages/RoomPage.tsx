import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '@/store/useStore'
import { ports } from '@/game-runtime'
import { gameThemes } from '@/design-system/tokens'
import type { GameThemeId } from '@/design-system/tokens'
import { Avatar, Badge, Button, CopyButton } from '@/design-system/components'
import { ConnectionBadge } from '@/components/ConnectionOverlay'

const minPlayersByGame: Record<GameThemeId, number> = {
  dou: 3,
  uno: 2,
  avalon: 5,
  spy: 4,
  liar: 2,
}

const gameNames: Record<GameThemeId, string> = {
  dou: '斗地主',
  uno: 'UNO',
  avalon: '阿瓦隆',
  spy: '谁是卧底',
  liar: '骗子酒馆',
}

export function RoomPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const user = useStore((s) => s.user)
  const currentRoom = useStore((s) => s.currentRoom)
  const refreshRoom = useStore((s) => s.refreshRoom)
  const leaveRoom = useStore((s) => s.leaveRoom)
  const toggleReady = useStore((s) => s.toggleReady)
  const startGame = useStore((s) => s.startGame)
  const fillBots = useStore((s) => s.fillBots)
  const removeBot = useStore((s) => s.removeBot)
  const kickPlayer = useStore((s) => s.kickPlayer)
  const transferHost = useStore((s) => s.transferHost)
  const inviteFriends = useStore((s) => s.inviteFriends)
  const friends = useStore((s) => s.friends)
  const gameState = useStore((s) => s.gameState)
  const currentSessionId = useStore((s) => s.currentSessionId)

  const [loading, setLoading] = useState(true)
  const [readyLoading, setReadyLoading] = useState(false)
  const [startLoading, setStartLoading] = useState(false)
  const [botLoading, setBotLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<{ type: 'kick' | 'transfer'; userId: string; nickname: string } | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteSelected, setInviteSelected] = useState<string[]>([])
  const [inviteLoading, setInviteLoading] = useState(false)
  const [ruleDraft, setRuleDraft] = useState<Record<string, unknown>>({})
  const [ruleSaved, setRuleSaved] = useState(false)

  useEffect(() => {
    if (!roomId) return
    refreshRoom(roomId).finally(() => setLoading(false))
  }, [roomId, refreshRoom])

  const gameId = currentRoom?.gameId as GameThemeId | undefined
  const theme = gameId ? gameThemes[gameId] : null
  const occupiedSeats = useMemo(() => currentRoom?.seats.filter((s) => s.userId) ?? [], [currentRoom])
  const minPlayers = gameId ? minPlayersByGame[gameId] : 2
  const isHost = currentRoom?.hostId === user?.id
  const mySeat = currentRoom?.seats.find((s) => s.userId === user?.id)
  const allReady = occupiedSeats.length > 0 && occupiedSeats.every((s) => s.isReady)
  const canStart = Boolean(isHost && currentRoom?.status === 'waiting' && allReady && occupiedSeats.length >= minPlayers)

  // 家规草稿随房间加载（M1 设置面板）
  useEffect(() => {
    if (currentRoom) setRuleDraft({ ...currentRoom.settings })
  }, [currentRoom?.id])

  // 邀请对话框：Escape 关闭
  useEffect(() => {
    if (!inviteOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInviteOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [inviteOpen])

  const saveRules = async () => {
    if (!roomId) return
    const res = await ports.room.updateSettings(roomId, ruleDraft)
    if (res.ok) {
      setRuleSaved(true)
      refreshRoom(roomId)
      setTimeout(() => setRuleSaved(false), 1500)
    }
  }

  const toggleRule = (key: string) => setRuleDraft((d) => ({ ...d, [key]: !d[key] }))

  const ruleCheck = (key: string, label: string) => (
    <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-club-parchment">
      <input type="checkbox" checked={ruleDraft[key] === true} onChange={() => toggleRule(key)} className="accent-amber-500" />
      {label}
    </label>
  )

  const ruleSelect = (key: string, label: string, options: Array<{ v: string | number; t: string }>) => (
    <label className="flex items-center gap-2 text-sm text-club-parchment">
      {label}
      <select
        value={String(ruleDraft[key] ?? '')}
        onChange={(e) => setRuleDraft((d) => {
          const next = { ...d }
          if (e.target.value === '') delete next[key]
          else next[key] = e.target.value
          return next
        })}
        className="rounded border border-club-brass/40 bg-club-ink px-2 py-1 text-sm"
      >
        {options.map((o) => (
          <option key={String(o.v)} value={String(o.v)}>{o.t}</option>
        ))}
      </select>
    </label>
  )

  const rulePanels: Partial<Record<GameThemeId, ReactNode>> = {
    liar: (
      <>
        {ruleSelect('mode', '对局模式', [{ v: '', t: '牌局' }, { v: 'dice', t: '骰局' }])}
        {ruleSelect('cylinderSize', '弹巢容量', [{ v: '', t: '6 槽' }, { v: 8, t: '8 槽' }])}
      </>
    ),
    uno: (
      <>
        {ruleCheck('stacking', '+2 可叠加')}
        {ruleCheck('sevenSwap', '7 换牌')}
        {ruleCheck('zeroSwap', '0 轮换')}
      </>
    ),
    dou: (
      <>
        {ruleCheck('mingPai', '允许明牌（×2）')}
        {ruleSelect('bidRounds', '叫分轮数', [{ v: '', t: '1 轮' }, { v: 2, t: '2 轮' }])}
      </>
    ),
    spy: (
      <>
        {ruleSelect('spyCount', '卧底数量', [{ v: '', t: '按人数' }, { v: 1, t: '1 名' }, { v: 2, t: '2 名' }, { v: 3, t: '3 名' }])}
        <input
          placeholder="平民词（留空随机）"
          value={String((ruleDraft.customWords as any)?.civilian ?? '')}
          onChange={(e) => setRuleDraft((d) => ({ ...d, customWords: { ...(d.customWords as any), civilian: e.target.value } }))}
          className="w-40 rounded border border-club-brass/40 bg-club-ink px-2 py-1 text-sm"
        />
        <input
          placeholder="卧底词"
          value={String((ruleDraft.customWords as any)?.undercover ?? '')}
          onChange={(e) => setRuleDraft((d) => ({ ...d, customWords: { ...(d.customWords as any), undercover: e.target.value } }))}
          className="w-40 rounded border border-club-brass/40 bg-club-ink px-2 py-1 text-sm"
        />
      </>
    ),
    avalon: (
      <>
        {ruleCheck('percival', '派西维尔')}
        {ruleCheck('morgana', '莫甘娜')}
        {ruleCheck('mordred', '莫德雷德')}
        {ruleCheck('oberon', '奥伯伦')}
      </>
    ),
  }

  // Radial seat positions around the central table
  const seatPositions = useMemo(() => {
    const seats = currentRoom?.seats ?? []
    const n = seats.length || 1
    return seats.map((_, i) => {
      const angle = (i / n) * 2 * Math.PI - Math.PI / 2
      return {
        x: 50 + 40 * Math.cos(angle),
        y: 50 + 40 * Math.sin(angle),
      }
    })
  }, [currentRoom?.seats])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 rounded-full border-2 border-club-brass/30 border-t-club-brass animate-spin" />
      </div>
    )
  }

  if (!currentRoom || !theme || !roomId || !gameId) {
    return (
      <div className="py-20 text-center space-y-4">
        <p className="text-club-parchment-dim">房间不存在或已关闭。</p>
        <Button variant="brass" onClick={() => navigate('/lobby')}>返回大厅</Button>
      </div>
    )
  }

  const goPlay = () => navigate(`/play/${gameId}/${roomId}`)

  const handleReady = async () => {
    setReadyLoading(true)
    setError(null)
    await toggleReady(roomId)
    setReadyLoading(false)
  }

  const handleStart = async () => {
    setStartLoading(true)
    setError(null)
    const res = await startGame(roomId)
    setStartLoading(false)
    if (res.ok) goPlay()
    else setError(res.reason || '开始失败')
  }

  const handleLeave = async () => {
    await leaveRoom(roomId)
    navigate('/lobby')
  }

  const handleFillBots = async () => {
    setBotLoading(true)
    setError(null)
    await fillBots(roomId)
    setBotLoading(false)
  }

  const handleRemoveBot = async (botId: string) => {
    setBotLoading(true)
    setError(null)
    await removeBot(roomId, botId)
    setBotLoading(false)
  }

  const handleKickPlayer = async () => {
    if (!confirmAction || confirmAction.type !== 'kick') return
    setBotLoading(true)
    setError(null)
    const res = await kickPlayer(roomId, confirmAction.userId)
    setBotLoading(false)
    setConfirmAction(null)
    if (!res.ok) setError(res.reason || '移出失败')
  }

  const handleTransferHost = async () => {
    if (!confirmAction || confirmAction.type !== 'transfer') return
    setBotLoading(true)
    setError(null)
    const res = await transferHost(roomId, confirmAction.userId)
    setBotLoading(false)
    setConfirmAction(null)
    if (!res.ok) setError(res.reason || '移交房主失败')
  }

  const handleInvite = async () => {
    if (inviteSelected.length === 0) return
    setInviteLoading(true)
    setError(null)
    const res = await inviteFriends(roomId, inviteSelected)
    setInviteLoading(false)
    if (res.ok) {
      setInviteSelected([])
      setInviteOpen(false)
    } else {
      setError(res.reason || '邀请失败')
    }
  }

  return (
    <div className="space-y-5 animate-page-enter">
      <section
        className="relative overflow-hidden rounded-2xl border border-club-brass/15 p-5 shadow-[0_18px_54px_rgba(0,0,0,0.34)]"
        style={{ background: theme.bg }}
      >
        <div className="absolute inset-0 opacity-35" style={{ backgroundImage: theme.pattern }} />
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl border font-serif text-xl"
              style={{ background: `${theme.accent}25`, color: theme.accent, borderColor: `${theme.accent}55` }}
            >
              {theme.icon}
            </div>
            <div>
              <h1 className="font-serif text-xl text-club-parchment">{gameNames[gameId]}</h1>
              <p className="text-xs text-club-parchment-dim">{theme.subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isHost && <Badge variant="brass">房主</Badge>}
            <ConnectionBadge />
            <Badge variant={currentRoom.status === 'playing' ? 'blue' : 'green'}>
              {currentRoom.status === 'waiting' ? '等待中' : currentRoom.status === 'playing' ? '游戏中' : '已结束'}
            </Badge>
            <Badge>{occupiedSeats.length}/{currentRoom.maxPlayers} 人</Badge>
          </div>
        </div>
      </section>

      <section className="card-club lux-panel p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs text-club-parchment-dim">房间码</p>
            <p className="text-room-code font-mono" style={{ color: theme.accent }}>{currentRoom.code}</p>
          </div>
          <CopyButton text={currentRoom.code}>复制房间码</CopyButton>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="page-title text-lg">座位</h2>
          <p className="text-xs text-club-parchment-dim">至少需要 {minPlayers} 人才能开始</p>
        </div>
        <div className="room-table-area">
          {/* Central game table */}
          <div className="room-table-center room-table-wood" style={{ '--room-theme-glow': theme.glow, '--room-theme-accent': theme.accent } as CSSProperties}>
            <div className="relative z-10">
              <div className="font-serif text-2xl mb-1" style={{ color: theme.accent }}>{theme.icon}</div>
              <p className="text-xs text-club-parchment/80">{gameNames[gameId]}</p>
              <p className="text-[10px] text-club-parchment-dim/60 mt-1">{occupiedSeats.length}/{currentRoom.maxPlayers} 人</p>
            </div>
          </div>
          {/* Seats around the table */}
          {currentRoom.seats.map((seat, i) => {
            const isMe = seat.userId === user?.id
            const pos = seatPositions[i]
            return (
              <div
                key={seat.index}
                className={`room-seat ${seat.isReady ? 'is-ready' : ''} ${!seat.userId ? 'is-empty' : ''}`}
                style={{ left: `${pos.x}%`, top: `${pos.y}%`, animationDelay: `${i * 0.08}s` }}
              >
                <div className={`seat-inner ${isMe ? 'ring-1 ring-club-brass/50' : ''}`}>
                  {seat.userId ? (
                    <>
                      <div className="seat-badge-ring mb-1.5 flex justify-center">
                        <Avatar id={seat.avatarId || 'cat'} size={40} ring={seat.isHost} />
                      </div>
                      <p className="truncate text-xs text-club-parchment">{seat.nickname}</p>
                      <div className="mt-1 flex flex-wrap justify-center gap-1">
                        {seat.isBot && <Badge variant="blue">电脑</Badge>}
                        {seat.isHost && <Badge variant="brass">房主</Badge>}
                        <Badge variant={seat.isReady ? 'green' : 'default'}>
                          {seat.isReady ? '已准备' : '未准备'}
                        </Badge>
                      </div>
                      {isHost && seat.isBot && (
                        <button
                          onClick={() => handleRemoveBot(seat.userId!)}
                          disabled={botLoading}
                          className="mt-1 text-[10px] text-red-400 hover:text-red-300"
                        >
                          移除
                        </button>
                      )}
                      {isHost && !seat.isBot && !isMe && !seat.isHost && currentRoom.status === 'waiting' && (
                        <div className="mt-1 flex justify-center gap-2">
                          <button
                            onClick={() => setConfirmAction({ type: 'kick', userId: seat.userId!, nickname: seat.nickname! })}
                            disabled={botLoading}
                            className="text-[10px] text-red-400 hover:text-red-300"
                          >
                            移出
                          </button>
                          <button
                            onClick={() => setConfirmAction({ type: 'transfer', userId: seat.userId!, nickname: seat.nickname! })}
                            disabled={botLoading}
                            className="text-[10px] text-club-brass hover:text-club-brass/80"
                          >
                            移交房主
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="py-2 text-xs text-club-parchment-dim">空位</div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-800/30 bg-red-900/20 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-3">
        {!isHost && mySeat && currentRoom.status === 'waiting' && (
          <Button variant={mySeat.isReady ? 'secondary' : 'brass'} onClick={handleReady} loading={readyLoading} full>
            {mySeat.isReady ? '取消准备' : '准备'}
          </Button>
        )}
        {isHost && currentRoom.status === 'waiting' && (
          <>
            <Button variant="brass" onClick={handleStart} loading={startLoading} disabled={!canStart} full>
              {canStart ? '开始游戏' : `等待中 (${occupiedSeats.filter((s) => s.isReady).length}/${Math.max(minPlayers, occupiedSeats.length)})`}
            </Button>
            <Button variant="secondary" onClick={handleFillBots} loading={botLoading} full>
              电脑补齐
            </Button>
            <Button variant="secondary" onClick={() => setInviteOpen(true)} full>
              邀请好友
            </Button>
          </>
        )}
        {(currentSessionId || gameState || currentRoom.status === 'playing') && (
          <Button variant="brass" onClick={goPlay} full>进入牌桌</Button>
        )}
        <Button variant="secondary" onClick={() => refreshRoom(roomId)} full>刷新</Button>
        <Button variant="danger" onClick={handleLeave} full>离开房间</Button>
      </section>

      {isHost && currentRoom.status === 'waiting' && gameId && (
        <section className="card-club space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg text-club-brass">家规设置</h2>
            <div className="flex items-center gap-3">
              {ruleSaved && <span className="text-xs text-green-400">已保存</span>}
              <Button variant="secondary" onClick={saveRules}>保存设置</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {rulePanels[gameId]}
          </div>
          <p className="text-[11px] text-club-parchment-dim">设置对局内所有玩家生效，开局后仍可调整（下次开局生效）。</p>
        </section>
      )}

      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-label="邀请好友"
          onClick={() => setInviteOpen(false)}
        >
          <div
            className="card-club w-full max-w-sm space-y-4 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg text-club-brass">邀请好友</h2>
              <button onClick={() => setInviteOpen(false)} className="text-club-parchment-dim hover:text-club-parchment" aria-label="关闭">✕</button>
            </div>
            {friends.length === 0 ? (
              <p className="py-4 text-center text-sm text-club-parchment-dim">还没有好友，先去会员名册添加吧</p>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto">
                {friends.map((f) => (
                  <label key={f.id} className="flex cursor-pointer items-center gap-3 rounded-lg bg-club-ink/40 px-3 py-2">
                    <input
                      type="checkbox"
                      className="accent-amber-500"
                      checked={inviteSelected.includes(f.id)}
                      onChange={(e) => {
                        setInviteSelected((sel) =>
                          e.target.checked ? [...sel, f.id] : sel.filter((id) => id !== f.id)
                        )
                      }}
                    />
                    <Avatar id={f.avatarId} size={32} />
                    <span className="flex-1 truncate text-sm text-club-parchment">{f.nickname}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Button
                variant="brass"
                onClick={handleInvite}
                loading={inviteLoading}
                disabled={inviteSelected.length === 0}
                full
              >
                发送邀请{inviteSelected.length > 0 && ` (${inviteSelected.length})`}
              </Button>
              <Button variant="secondary" onClick={() => setInviteOpen(false)} disabled={inviteLoading} full>
                取消
              </Button>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => !botLoading && setConfirmAction(null)}
        >
          <div
            className="card-club max-w-xs space-y-4 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm text-club-parchment">
              {confirmAction.type === 'kick'
                ? `确定要将「${confirmAction.nickname}」移出房间吗？`
                : `确定要将房主移交给「${confirmAction.nickname}」吗？`}
            </p>
            <div className="flex gap-2">
              <Button
                variant={confirmAction.type === 'kick' ? 'danger' : 'brass'}
                onClick={confirmAction.type === 'kick' ? handleKickPlayer : handleTransferHost}
                loading={botLoading}
                full
              >
                确认
              </Button>
              <Button
                variant="secondary"
                onClick={() => setConfirmAction(null)}
                disabled={botLoading}
                full
              >
                取消
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
