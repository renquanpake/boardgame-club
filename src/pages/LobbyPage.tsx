import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, DoorOpen, Gamepad2, Users } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { gameThemes } from '@/design-system/tokens'
import type { GameThemeId } from '@/design-system/tokens'
import { TrainWindow } from '@/components/TrainScenes'

export function LobbyPage() {
  const navigate = useNavigate()
  const currentRoom = useStore((s) => s.currentRoom)
  const createRoom = useStore((s) => s.createRoom)
  const joinRoom = useStore((s) => s.joinRoom)
  const [creating, setCreating] = useState<GameThemeId | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const lobbyRef = useRef<HTMLDivElement>(null)

  // ponytail: 五扇门的一次编排入场用 CSS stagger 就够，gsap 留给游戏内的
  // 编舞（GameShell/TimelineBuilder）——大厅首屏因此少拖 40KB 的动画库。
  useEffect(() => {
    const doors = lobbyRef.current?.querySelectorAll<HTMLElement>('.lobby-room-entry')
    if (!doors) return
    doors.forEach((door, i) => {
      door.style.animationDelay = `${120 + i * 80}ms`
      door.classList.add('door-enter')
    })
  }, [])

  // 空闲时预热五个游戏的懒加载分片：用户选门时零网络等待。
  useEffect(() => {
    const idle = window.requestIdleCallback?.bind(window) ?? ((fn: () => void) => window.setTimeout(fn, 1200))
    const cancel = window.cancelIdleCallback?.bind(window) ?? window.clearTimeout
    const handle = idle(() => {
      void import('@/pages/DouPlayPage')
      void import('@/pages/UnoPlayPage')
      void import('@/pages/AvalonPlayPage')
      void import('@/pages/SpyPlayPage')
      void import('@/pages/LiarPlayPage')
    })
    return () => cancel(handle as number)
  }, [])

  const handleCreateRoom = async (gameId: GameThemeId) => {
    setCreating(gameId)
    setCreateError(null)
    const room = await createRoom(gameId)
    setCreating(null)
    if (room) navigate(`/room/${room.id}`)
    else setCreateError('创建房间失败，请稍后重试')
  }

  const handleQuickJoin = async () => {
    const code = joinCode.trim().toUpperCase()
    if (code.length !== 6) return
    setJoinError(null)
    const result = await joinRoom(code)
    if (result.ok && result.room) navigate(`/room/${result.room.id}`)
    else setJoinError(result.error ?? '没有找到这节车厢')
  }

  return (
    <div ref={lobbyRef} className="club-lobby">
      <div className="club-lobby-backdrop" aria-hidden />
      <div className="club-lobby-shade" aria-hidden />

      <main className="club-lobby-content">
        <header className="club-lobby-heading">
          <h1>今晚想进哪节车厢？</h1>
          <p>五款游戏，五节车厢。选一扇门，朋友随后就到。</p>
        </header>

        <section className="club-lobby-layout" aria-label="选择游戏房间">
          <aside className="club-concierge">
            <div className="club-concierge-block">
              <span className="club-section-label">车次号</span>
              <div className="club-code-entry">
                <input
                  value={joinCode}
                  onChange={(event) => {
                    setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6))
                    setJoinError(null)
                  }}
                  onKeyDown={(event) => event.key === 'Enter' && handleQuickJoin()}
                  placeholder="六位房间码"
                  aria-label="输入六位房间码"
                />
                <button onClick={handleQuickJoin} disabled={joinCode.length !== 6} aria-label="加入房间">
                  <ArrowRight size={19} />
                </button>
              </div>
              {createError && <p className="club-inline-error">{createError}</p>}
            {joinError && <p className="club-inline-error">{joinError}</p>}
            </div>

            {currentRoom && (
              <button className="club-current-room" onClick={() => navigate(`/room/${currentRoom.id}`)}>
                <Gamepad2 size={20} />
                <span><small>回到我的车厢</small>{currentRoom.code}</span>
                <ArrowRight size={18} />
              </button>
            )}

            <button className="club-secondary-link" onClick={() => navigate('/join')}>
              <DoorOpen size={18} /> 查看邀请与加入房间
            </button>
          </aside>

          <div className="club-room-grid">
            {(Object.keys(gameThemes) as GameThemeId[]).map((id) => {
              const theme = gameThemes[id]
              return (
                <button
                  key={id}
                  className={`lobby-room-entry lobby-room-${id}`}
                  onClick={() => handleCreateRoom(id)}
                  disabled={creating !== null}
                >
                  <span className="lobby-room-window" aria-hidden>
                    <TrainWindow game={id} />
                  </span>
                  <span className="lobby-room-scrim" aria-hidden />
                  <span className="lobby-room-copy">
                    <small>{theme.tagline}</small>
                    <strong>{theme.name}</strong>
                    <span><Users size={14} /> {theme.playerCount}</span>
                  </span>
                  <span className="lobby-room-action">
                    {creating === id ? '正在开车门…' : '进入'} <ArrowRight size={15} />
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </main>

      </div>
  )
}