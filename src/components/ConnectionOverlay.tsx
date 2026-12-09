import { useStore } from '@/store/useStore'
import type { RealtimeStatus } from '@/game-runtime/types'

const statusText: Record<RealtimeStatus, string> = {
  disconnected: '未连接',
  connecting: '连接中...',
  connected: '已连接',
  reconnecting: '正在重连...',
}

const statusColor: Record<RealtimeStatus, string> = {
  disconnected: 'bg-red-900/80 text-red-300 border-red-700/40',
  connecting: 'bg-yellow-900/80 text-yellow-300 border-yellow-700/40',
  connected: '',
  reconnecting: 'bg-orange-900/80 text-orange-300 border-orange-700/40',
}

export function ConnectionOverlay() {
  const status = useStore((s) => s.realtimeStatus)

  if (status === 'connected') return null

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] animate-fade-in">
      <div className={`flex items-center gap-2 px-4 py-2 rounded-full border shadow-lg ${statusColor[status]}`}>
        {status !== 'disconnected' && (
          <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
            <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        )}
        <span className="text-sm font-medium">{statusText[status]}</span>
      </div>
    </div>
  )
}

export function ConnectionBadge() {
  const status = useStore((s) => s.realtimeStatus)
  if (status === 'connected') return null
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${statusColor[status]}`}>
      {statusText[status]}
    </span>
  )
}
