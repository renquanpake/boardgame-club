import { WS_BASE, getToken as getHttpToken } from './httpRuntime'
import { useStore } from '@/store/useStore'
import type { Room, Notification, GameState, RealtimeStatus } from './types'

let ws: WebSocket | null = null
let reconnectTimer: number | null = null
let reconnectAttempts = 0
let connected = false
let statusListeners: Array<(status: RealtimeStatus) => void> = []
let currentStatus: RealtimeStatus = 'disconnected'

const MAX_RECONNECT_DELAY = 10_000
const BASE_RECONNECT_DELAY = 1_000

function setStatus(status: RealtimeStatus) {
  currentStatus = status
  for (const listener of statusListeners) {
    listener(status)
  }
}

export function getRealtimeStatus(): RealtimeStatus {
  return currentStatus
}

export function onRealtimeStatusChange(listener: (status: RealtimeStatus) => void): () => void {
  statusListeners.push(listener)
  return () => {
    statusListeners = statusListeners.filter(l => l !== listener)
  }
}

export function connectRealtime() {
  const token = getHttpToken()
  if (!token) return

  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return

  setStatus('connecting')

  const url = `${WS_BASE}?token=${encodeURIComponent(token)}`
  ws = new WebSocket(url)

  ws.onopen = () => {
    connected = true
    reconnectAttempts = 0
    setStatus('connected')
    console.log('[实时] 已连接')

    // Request current room/game state on reconnect
    const store = useStore.getState()
    if (store.currentRoom) {
      ws?.send(JSON.stringify({ type: 'restore-room', roomId: store.currentRoom.id }))
    }
    if (store.currentSessionId) {
      ws?.send(JSON.stringify({ type: 'restore-game', sessionId: store.currentSessionId }))
    }
  }

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data)
      handleRealtimeEvent(msg)
    } catch {
      // ignore
    }
  }

  ws.onclose = () => {
    connected = false
    ws = null
    if (getHttpToken()) {
      setStatus('reconnecting')
      const delay = Math.min(BASE_RECONNECT_DELAY * Math.pow(2, reconnectAttempts), MAX_RECONNECT_DELAY)
      reconnectAttempts++
      console.log(`[实时] 断开，${delay}ms 后重连`)
      if (reconnectTimer) clearTimeout(reconnectTimer)
      reconnectTimer = window.setTimeout(() => {
        if (getHttpToken()) connectRealtime()
      }, delay)
    } else {
      setStatus('disconnected')
    }
  }

  ws.onerror = () => {
    // Error handled by onclose
  }
}

export function disconnectRealtime() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  reconnectAttempts = 0
  if (ws) {
    ws.close()
    ws = null
  }
  connected = false
  setStatus('disconnected')
}

export function isRealtimeConnected() {
  return connected
}

const QUICK_PHRASE_WHITELIST = new Set([
  '好牌！', '让我想想', '可惜了', '认输', '快出牌', '厉害',
])
const QUICK_EMOJI_WHITELIST = new Set(['👍', '🤔', '😅', '🏳️', '⚡', '🎉'])

export function validateQuickPhrase(phrase: unknown, emoji: unknown): { ok: boolean; phrase?: string; emoji?: string } {
  if (typeof phrase !== 'string' || typeof emoji !== 'string') return { ok: false }
  const trimmed = phrase.trim()
  if (!QUICK_PHRASE_WHITELIST.has(trimmed)) return { ok: false }
  if (!QUICK_EMOJI_WHITELIST.has(emoji)) return { ok: false }
  return { ok: true, phrase: trimmed, emoji }
}

const quickPhraseRateLimits = new Map<string, number>()

export function checkQuickPhraseRateLimit(userId: string): boolean {
  const now = Date.now()
  const last = quickPhraseRateLimits.get(userId) ?? 0
  if (now - last < 2000) return false
  quickPhraseRateLimits.set(userId, now)
  return true
}

export function sendRealtimeMessage(message: Record<string, unknown>) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message))
  }
}

export function sendQuickPhrase(roomId: string, phrase: string, emoji: string): boolean {
  if (!roomId || !phrase || !emoji) return false
  if (!isRealtimeConnected()) return false
  const validation = validateQuickPhrase(phrase, emoji)
  if (!validation.ok) return false
  sendRealtimeMessage({
    type: 'quick-phrase',
    roomId,
    phrase: validation.phrase,
    emoji: validation.emoji,
  })
  return true
}

function handleRealtimeEvent(msg: { event: string; data: unknown; seq?: number }) {
  const store = useStore.getState()

  switch (msg.event) {
    case 'room:updated': {
      const room = msg.data as Room
      const prevRoom = store.currentRoom
      if (prevRoom?.id === room.id) {
        store.setRoom(room)
      }
      if (prevRoom?.id === room.id && room.status === 'waiting' && !room.sessionId && store.currentSessionId) {
        store.setGameState(null)
        useStore.setState({ currentSessionId: null, gameWinners: [], gameEvents: [] })
      }
      break
    }
    case 'room:kicked': {
      const data = msg.data as { roomId: string }
      if (store.currentRoom?.id === data.roomId) {
        store.setRoom(null)
        useStore.setState({ currentSessionId: null, gameState: null })
      }
      break
    }
    case 'notification': {
      const notif = msg.data as Notification
      store.addNotification(notif)
      break
    }
    case 'quick-phrase': {
      const data = msg.data as {
        roomId: string
        phrase: string
        emoji: string
        userId: string
        nickname: string
        timestamp: number
      }
      if (store.currentRoom?.id !== data.roomId) break

      const currentUser = useStore.getState().user
      if (data.userId && data.userId !== currentUser?.id) {
        store.addGameEvent({
          id: `phrase-${data.timestamp}-${data.userId}`,
          text: data.phrase,
          type: 'phrase',
          userId: data.userId,
          timestamp: data.timestamp,
        })
      }
      break
    }
    case 'game:started': {
      const data = msg.data as { sessionId: string; gameState: GameState }
      store.setGameState(data.gameState)
      useStore.setState({ currentSessionId: data.sessionId, gameWinners: [] })
      break
    }
    case 'game:updated': {
      const data = msg.data as { sessionId: string; state: GameState }
      if (store.currentSessionId === data.sessionId) {
        store.setGameState(data.state)
      }
      break
    }
    case 'game:finished': {
      const data = msg.data as { sessionId: string; winners: string[]; state: GameState }
      if (store.currentSessionId === data.sessionId) {
        store.setGameState(data.state)
        useStore.setState({ gameWinners: data.winners })
      }
      if (store.currentRoom) {
        store.refreshRoom(store.currentRoom.id)
      }
      break
    }
    case 'friend:status': {
      const data = msg.data as { userId: string; status: string }
      // Update friend status in store
      const friends = useStore.getState().friends
      const updated = friends.map(f => 
        f.id === data.userId 
          ? { ...f, status: data.status as 'online' | 'offline' | 'in-game' }
          : f
      )
      useStore.setState({ friends: updated })
      break
    }
    case 'friend:accepted': {
      // A friend request was accepted — refresh social data
      store.refreshSocial()
      break
    }
    case 'connected': {
      // Connection acknowledged
      break
    }
    case 'pong': {
      // Heartbeat response
      break
    }
  }
}

// Heartbeat — send ping every 30s to keep connection alive
setInterval(() => {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'ping' }))
  }
}, 30_000)
