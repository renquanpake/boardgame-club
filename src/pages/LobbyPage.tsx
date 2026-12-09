import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, DoorOpen, Gamepad2, Users } from 'lucide-react'
import gsap from 'gsap'
import { useStore } from '@/store/useStore'
import { gameThemes } from '@/design-system/tokens'
import type { GameThemeId } from '@/design-system/tokens'
import { ProfileEditor } from '@/design-system/components'

const gameRooms: Record<GameThemeId, { image: string; room: string }> = {
  dou: { image: '/assets/boardgame/scenes/dou-teahouse-v1.webp', room: '雨夜茶楼' },
  uno: { image: '/assets/boardgame/scenes/uno-rec-room-v1.webp', room: '复古娱乐室' },
  avalon: { image: '/assets/boardgame/scenes/avalon-hall-v1.webp', room: '圆桌议事厅' },
  spy: { image: '/assets/boardgame/scenes/spy-room-v1.webp', room: '私人观察室' },
  liar: { image: '/assets/boardgame/scenes/liar-cellar-v1.webp', room: '地下酒馆' },
}

export function LobbyPage() {
  const navigate = useNavigate()
  const currentRoom = useStore((s) => s.currentRoom)
  const createRoom = useStore((s) => s.createRoom)
  const joinRoom = useStore((s) => s.joinRoom)
  const [profileOpen, setProfileOpen] = useState(false)
  const [creating, setCreating] = useState<GameThemeId | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState<string | null>(null)
  const lobbyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const mm = gsap.matchMedia()
    mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
      if (context.conditions?.reduceMotion) return
      gsap.from('.lobby-room-entry', {
        autoAlpha: 0,
        y: 24,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power2.out',
        clearProps: 'all',
      })
    }, lobbyRef)
    return () => mm.revert()
  }, [])

  const handleCreateRoom = async (gameId: GameThemeId) => {
    setCreating(gameId)
    const room = await createRoom(gameId)
    setCreating(null)
    if (room) navigate(`/room/${room.id}`)
  }

  const handleQuickJoin = async () => {
    const code = joinCode.trim().toUpperCase()
    if (code.length !== 6) return
    setJoinError(null)
    const result = await joinRoom(code)
    if (result.ok && result.room) navigate(`/room/${result.room.id}`)
    else setJoinError(result.error ?? '没有找到这个房间')
  }

  return (
    <div ref={lobbyRef} className="club-lobby">
      <div className="club-lobby-backdrop" aria-hidden />
      <div className="club-lobby-shade" aria-hidden />

      <main className="club-lobby-content">
        <header className="club-lobby-heading">
          <p className="club-kicker">PRIVATE TABLE ROOMS · 私人桌游会所</p>
          <h1>今晚想进哪间房？</h1>
          <p>五种游戏，五个真正不同的空间。选一扇门，朋友随后就到。</p>
        </header>

        <section className="club-lobby-layout" aria-label="选择游戏房间">
          <aside className="club-concierge">
            <div className="club-concierge-block">
              <span className="club-section-label">房间码</span>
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
              {joinError && <p className="club-inline-error">{joinError}</p>}
            </div>

            {currentRoom && (
              <button className="club-current-room" onClick={() => navigate(`/room/${currentRoom.id}`)}>
                <Gamepad2 size={20} />
                <span><small>继续上次房间</small>{currentRoom.code}</span>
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
              const visual = gameRooms[id]
              return (
                <button
                  key={id}
                  className={`lobby-room-entry lobby-room-${id}`}
                  onClick={() => handleCreateRoom(id)}
                  disabled={creating !== null}
                >
                  <img src={visual.image} alt="" />
                  <span className="lobby-room-scrim" aria-hidden />
                  <span className="lobby-room-copy">
                    <small>{visual.room}</small>
                    <strong>{theme.name}</strong>
                    <span><Users size={14} /> {theme.playerCount}</span>
                  </span>
                  <span className="lobby-room-action">
                    {creating === id ? '正在开门…' : '进入'} <ArrowRight size={15} />
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </main>

      <ProfileEditor open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  )
}
