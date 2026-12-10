import { Outlet, NavLink, useNavigate, Navigate } from 'react-router-dom'
import { useStore } from '@/store/useStore'
import { Avatar, Badge, ProfileEditor } from '@/design-system/components'
import { ScenarioSwitcher } from '@/devtools/ScenarioSwitcher'
import { connectRealtime, disconnectRealtime } from '@/game-runtime/realtime'
import { useEffect, useState } from 'react'

function NavIcon({ name }: { name: 'lobby' | 'friends' | 'join' }) {
  const icons = {
    lobby: (
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    friends: (
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    join: (
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="8" cy="15" r="4" />
        <path d="M10.85 12.15 19 4M18 5l2 2M15 8l2 2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  }
  return icons[name]
}

export function AppLayout() {
  const user = useStore((s) => s.user)
  const sessionRestored = useStore((s) => s.sessionRestored)
  const sessionLoading = useStore((s) => s.sessionLoading)
  const notifications = useStore((s) => s.notifications)
  const friendRequests = useStore((s) => s.friendRequests)
  const signOut = useStore((s) => s.signOut)
  const restoreSession = useStore((s) => s.restoreSession)
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)

  useEffect(() => {
    if (!sessionRestored && !sessionLoading) {
      restoreSession()
    }
  }, [sessionRestored, sessionLoading, restoreSession])

  // Connect realtime when user logs in
  useEffect(() => {
    if (user) {
      connectRealtime()
    } else {
      disconnectRealtime()
    }
    return () => {
      // Don't disconnect on every render, only when user changes
    }
  }, [user])

  if (!sessionRestored) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-club-ink">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-club-brass/30 border-t-club-brass rounded-full animate-spin" />
          <p className="text-club-parchment-dim text-sm">正在恢复会话…</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Outlet />
  }

  const unreadCount = notifications.filter((n) => !n.read).length

  const navItems = [
    { to: '/lobby', label: '大厅', icon: 'lobby' as const, badge: 0 },
    { to: '/friends', label: '好友', icon: 'friends' as const, badge: friendRequests.length },
    { to: '/join', label: '加入', icon: 'join' as const, badge: 0 },
  ]

  return (
    <div className="min-h-screen bg-club-ink flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-club-ink/92 backdrop-blur-xl shadow-[0_10px_30px_rgba(5,10,17,.45)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Logo */}
          <NavLink to="/lobby" className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-club-brass/30 to-club-brass-dim/20 border border-club-brass/30 flex items-center justify-center">
              <svg className="w-5 h-5 text-club-brass-bright" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M4 17h16M6 17V9l6-3 6 3v8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M9 17v-4h6v4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="8.5" cy="19.5" r="1.2" fill="currentColor" stroke="none" />
                <circle cx="15.5" cy="19.5" r="1.2" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <span className="font-serif text-lg sm:text-xl text-club-brass-bright tracking-wide">桌游收藏馆</span>
            <span className="hidden sm:inline text-xs text-club-parchment-dim/60 tracking-[.3em]">NIGHT LINE</span>
          </NavLink>

          {/* Desktop Nav */}
          <nav className="hidden sm:flex items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative px-4 py-2 rounded-lg text-sm transition-all duration-200 flex items-center gap-1.5 ${
                    isActive ? 'text-club-brass-bright bg-club-brass/10' : 'text-club-parchment-dim hover:text-club-parchment hover:bg-club-walnut/40'
                  } active:translate-y-px`
                }
              >
                <NavIcon name={item.icon} />
                {item.label}
                {item.badge ? (
                  <span className="absolute -top-1 -right-1 w-4 h-4 flex items-center justify-center text-[10px] bg-club-brass text-club-ink rounded-full font-bold animate-badge-pop">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>

          {/* User */}
          <div className="flex items-center gap-3">
            {/* Profile button — opens ProfileEditor */}
            <button
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-2 rounded-lg pl-1 pr-2 py-1 transition-all hover:bg-club-walnut/40 active:translate-y-px"
              aria-label="编辑资料"
            >
              <Avatar id={user.avatarId} size={32} ring />
              <span className="hidden sm:inline text-sm text-club-parchment">{user.nickname}</span>
            </button>
            <button
              onClick={async () => {
                await signOut()
                navigate('/auth')
              }}
              className="touch-target flex items-center justify-center text-club-parchment-dim hover:text-club-parchment transition-colors px-2 rounded-lg hover:bg-club-walnut/40"
              aria-label="退出登录"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <nav className="sm:hidden flex items-center justify-around border-t border-club-brass/10 px-2 py-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center px-4 py-1.5 rounded-lg text-xs transition-colors ${
                  isActive ? 'text-club-brass-bright' : 'text-club-parchment-dim'
                }`
              }
            >
              <NavIcon name={item.icon} />
              {item.label}
              {item.badge ? (
                <span className="absolute top-0 right-2 w-4 h-4 flex items-center justify-center text-[10px] bg-club-brass text-club-ink rounded-full font-bold">
                  {item.badge}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>
      </header>

      {/* Main content */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-4 sm:py-6 pb-20 sm:pb-6">
        <Outlet />
      </main>

      {/* ponytail: the dev-scenario pill must never ship to real players. */}
      {import.meta.env.DEV && <ScenarioSwitcher />}
      <ProfileEditor open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  )
}

// Guard for auth-required routes
export function RequireAuth() {
  const navigate = useNavigate()
  const user = useStore((s) => s.user)
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-club-ink">
        <div className="text-center">
          <p className="text-club-parchment-dim mb-4">请先登录</p>
          <button
            onClick={() => navigate('/auth')}
            className="px-6 py-2 bg-club-brass/20 border border-club-brass/40 rounded-lg text-club-brass-bright hover:bg-club-brass/30 transition-all"
          >
            前往登录
          </button>
        </div>
      </div>
    )
  }
  return <Outlet />
}
