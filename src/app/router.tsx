import { Suspense, lazy } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { ErrorBoundary } from './ErrorBoundary'
import { AppLayout, RequireAuth } from './Layout'
import { LithosHero } from '@/components/LithosHero'
import { PresentationProbe } from '@/devtools/PresentationProbe'
import { AuthPage } from '@/pages/AuthPage'
import { LobbyPage } from '@/pages/LobbyPage'
import { FriendsPage } from '@/pages/FriendsPage'
import { JoinPage } from '@/pages/JoinPage'
import { RoomPage } from '@/pages/RoomPage'

// Route-level code splitting: the 5 game play pages are the heaviest bundles
// (gsap-driven scenes + per-game UI). Deferring them keeps the initial
// app shell small; Vite emits one async chunk per game.
function lazyPage(loader: () => Promise<{ default: React.ComponentType }>) {
  return lazy(loader)
}

const DouPlayPage = lazyPage(() => import('@/pages/DouPlayPage').then(m => ({ default: m.DouPlayPage })))
const UnoPlayPage = lazyPage(() => import('@/pages/UnoPlayPage').then(m => ({ default: m.UnoPlayPage })))
const AvalonPlayPage = lazyPage(() => import('@/pages/AvalonPlayPage').then(m => ({ default: m.AvalonPlayPage })))
const SpyPlayPage = lazyPage(() => import('@/pages/SpyPlayPage').then(m => ({ default: m.SpyPlayPage })))
const LiarPlayPage = lazyPage(() => import('@/pages/LiarPlayPage').then(m => ({ default: m.LiarPlayPage })))

function GameLoading() {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 bg-club-hall">
      <div className="w-8 h-8 border-2 border-club-brass/30 border-t-club-brass rounded-full animate-spin" />
      <p className="text-club-parchment-dim text-sm">正在加载游戏…</p>
    </div>
  )
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <LithosHero />,
  },
  {
    path: '/dev/presentation-probe/:game',
    element: <PresentationProbe />,
  },
  {
    element: <ErrorBoundary><AppLayout /></ErrorBoundary>,
    children: [
      { path: '/auth', element: <AuthPage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: '/lobby', element: <LobbyPage /> },
          { path: '/friends', element: <FriendsPage /> },
          { path: '/join', element: <JoinPage /> },
          { path: '/room/:roomId', element: <RoomPage /> },
          {
            path: '/play/dou/:roomId',
            element: <Suspense fallback={<GameLoading />}><DouPlayPage /></Suspense>,
          },
          {
            path: '/play/uno/:roomId',
            element: <Suspense fallback={<GameLoading />}><UnoPlayPage /></Suspense>,
          },
          {
            path: '/play/avalon/:roomId',
            element: <Suspense fallback={<GameLoading />}><AvalonPlayPage /></Suspense>,
          },
          {
            path: '/play/spy/:roomId',
            element: <Suspense fallback={<GameLoading />}><SpyPlayPage /></Suspense>,
          },
          {
            path: '/play/liar/:roomId',
            element: <Suspense fallback={<GameLoading />}><LiarPlayPage /></Suspense>,
          },
        ],
      },
    ],
  },
])
