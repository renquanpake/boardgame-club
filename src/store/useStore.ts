import { create } from 'zustand'
import type { UserProfile, Friend, FriendRequest, Notification, Room, Scenario, GameState, RealtimeStatus } from '@/game-runtime/types'
import { ports } from '@/game-runtime/index'
import { connectRealtime, disconnectRealtime, onRealtimeStatusChange } from '@/game-runtime/realtime'

const LAST_ROOM_KEY = 'bgc_last_room'
const LAST_SESSION_KEY = 'bgc_last_session'
const SETTINGS_KEY = 'bgc_settings'

export interface UserSettings {
  quickPhrasesEnabled: boolean
  muted: boolean
  reduceMotion: boolean
}

const defaultSettings: UserSettings = {
  quickPhrasesEnabled: true,
  muted: false,
  reduceMotion: false,
}

function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...defaultSettings, ...JSON.parse(raw) }
  } catch { /* ignore */ }
  return defaultSettings
}

function saveSettings(s: UserSettings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)) } catch { /* ignore */ }
}

export interface GameEvent {
  id: string
  text: string
  type: 'play' | 'pass' | 'bid' | 'vote' | 'mission' | 'reveal' | 'info' | 'round' | 'win' | 'phrase'
  userId?: string
  timestamp: number
}

interface AppState {
  // Session
  user: UserProfile | null
  sessionLoading: boolean
  sessionRestored: boolean

  // Social
  friends: Friend[]
  friendRequests: FriendRequest[]
  notifications: Notification[]

  // Room
  currentRoom: Room | null

  // Dev
  scenario: Scenario

  // Game
  currentSessionId: string | null
  gameState: GameState | null
  gameWinners: string[]

  // Realtime
  realtimeStatus: RealtimeStatus

  // Settings & Events
  settings: UserSettings
  gameEvents: GameEvent[]

  // Actions
  restoreSession: () => Promise<void>
  signIn: (account: string, password: string) => Promise<{ ok: boolean; error?: string }>
  signUp: (account: string, nickname: string, password: string, avatarId: string) => Promise<{ ok: boolean; error?: string }>
  signOut: () => Promise<void>
  updateProfile: (nickname: string, avatarId: string) => Promise<{ ok: boolean; error?: string }>
  refreshSocial: () => Promise<void>
  sendFriendRequest: (userId: string) => Promise<{ ok: boolean; reason?: string }>
  acceptFriendRequest: (requestId: string) => Promise<{ ok: boolean; reason?: string }>
  rejectFriendRequest: (requestId: string) => Promise<{ ok: boolean; reason?: string }>
  removeFriend: (friendId: string) => Promise<{ ok: boolean; reason?: string }>
  markNotificationRead: (id: string) => Promise<void>
  createRoom: (gameId: string, maxPlayers?: number) => Promise<Room | null>
  joinRoom: (code: string) => Promise<{ ok: boolean; room?: Room; error?: string }>
  refreshRoom: (roomId: string) => Promise<void>
  leaveRoom: (roomId: string) => Promise<{ ok: boolean; reason?: string }>
  toggleReady: (roomId: string) => Promise<{ ok: boolean; room?: Room; reason?: string }>
  inviteFriends: (roomId: string, friendIds: string[]) => Promise<{ ok: boolean; reason?: string }>
  fillBots: (roomId: string) => Promise<{ ok: boolean; room?: Room; reason?: string }>
  removeBot: (roomId: string, botId: string) => Promise<{ ok: boolean; room?: Room; reason?: string }>
  kickPlayer: (roomId: string, userId: string) => Promise<{ ok: boolean; room?: Room; reason?: string }>
  transferHost: (roomId: string, userId: string) => Promise<{ ok: boolean; room?: Room; reason?: string }>
  resetRoom: (roomId: string) => Promise<{ ok: boolean; room?: Room; reason?: string }>
  startGame: (roomId: string) => Promise<{ ok: boolean; sessionId?: string; gameState?: GameState; reason?: string }>
  refreshGameState: (sessionId: string) => Promise<void>
  submitGameAction: (sessionId: string, action: string, payload: Record<string, unknown>) => Promise<{ ok: boolean; state?: GameState; error?: string }>
  setRoom: (room: Room | null) => void
  addNotification: (n: Notification) => void
  setGameState: (state: GameState | null) => void
  setScenario: (s: Scenario) => void
  setRealtimeStatus: (status: RealtimeStatus) => void
  updateSettings: (partial: Partial<UserSettings>) => void
  addGameEvent: (event: GameEvent) => void
  clearGameEvents: () => void
}

// Set up realtime status listener
let realtimeStatusUnsub: (() => void) | null = null

export const useStore = create<AppState>((set, get) => ({
  user: null,
  sessionLoading: false,
  sessionRestored: false,

  friends: [],
  friendRequests: [],
  notifications: [],

  currentRoom: null,

  scenario: ports.scenario.getScenario(),

  currentSessionId: null,
  gameState: null,
  gameWinners: [],

  realtimeStatus: 'disconnected',

  settings: loadSettings(),
  gameEvents: [],

  restoreSession: async () => {
    set({ sessionLoading: true })
    const user = await ports.auth.restoreSession()
    set({ user, sessionLoading: false, sessionRestored: true })
    if (user) {
      await get().refreshSocial()
      // Connect realtime
      connectRealtime()
      // Subscribe to realtime status
      if (!realtimeStatusUnsub) {
        realtimeStatusUnsub = onRealtimeStatusChange((status) => {
          set({ realtimeStatus: status })
        })
      }
      // Try to restore active room
      try {
        const lastRoom = localStorage.getItem(LAST_ROOM_KEY)
        if (lastRoom) {
          const room = await ports.room.getRoom(lastRoom)
          if (room) {
            set({ currentRoom: room })
            if (room.sessionId) {
              set({ currentSessionId: room.sessionId })
              await get().refreshGameState(room.sessionId)
            }
          } else {
            localStorage.removeItem(LAST_ROOM_KEY)
          }
        }
      } catch {
        localStorage.removeItem(LAST_ROOM_KEY)
      }
    }
  },

  signIn: async (account, password) => {
    const res = await ports.auth.signIn(account, password)
    if (res.ok) {
      set({ user: res.user })
      await get().refreshSocial()
      connectRealtime()
      if (!realtimeStatusUnsub) {
        realtimeStatusUnsub = onRealtimeStatusChange((status) => {
          set({ realtimeStatus: status })
        })
      }
      return { ok: true }
    }
    return { ok: false, error: res.error }
  },

  signUp: async (account, nickname, password, avatarId) => {
    const res = await ports.auth.signUp(account, nickname, password, avatarId as UserProfile['avatarId'])
    if (res.ok) {
      set({ user: res.user })
      await get().refreshSocial()
      connectRealtime()
      if (!realtimeStatusUnsub) {
        realtimeStatusUnsub = onRealtimeStatusChange((status) => {
          set({ realtimeStatus: status })
        })
      }
      return { ok: true }
    }
    return { ok: false, error: res.error }
  },

  signOut: async () => {
    disconnectRealtime()
    if (realtimeStatusUnsub) {
      realtimeStatusUnsub()
      realtimeStatusUnsub = null
    }
    await ports.auth.signOut()
    set({
      user: null, friends: [], friendRequests: [], notifications: [],
      currentRoom: null, currentSessionId: null, gameState: null, gameWinners: [],
      realtimeStatus: 'disconnected',
      gameEvents: [],
    })
    try {
      localStorage.removeItem(LAST_ROOM_KEY)
      localStorage.removeItem(LAST_SESSION_KEY)
      localStorage.removeItem('bgc_session')
      localStorage.removeItem('bgc_profile')
      localStorage.removeItem('bgc_scenario')
    } catch {
      // ignore
    }
  },

  updateProfile: async (nickname, avatarId) => {
    const res = await ports.auth.updateProfile(nickname, avatarId as UserProfile['avatarId'])
    if (res.ok) {
      set({ user: res.user })
      return { ok: true }
    }
    return { ok: false, error: res.error }
  },

  refreshSocial: async () => {
    const [friends, friendRequests, notifications] = await Promise.all([
      ports.social.getFriends(),
      ports.social.getFriendRequests(),
      ports.social.getNotifications(),
    ])
    set({ friends, friendRequests, notifications })
  },

  sendFriendRequest: async (userId) => {
    const res = await ports.social.sendFriendRequest(userId)
    if (res.ok) {
      await get().refreshSocial()
      return { ok: true }
    }
    return { ok: false, reason: res.reason }
  },

  acceptFriendRequest: async (requestId) => {
    const res = await ports.social.acceptFriendRequest(requestId)
    if (res.ok) {
      await get().refreshSocial()
      return { ok: true }
    }
    return { ok: false, reason: res.reason }
  },

  rejectFriendRequest: async (requestId) => {
    const res = await ports.social.rejectFriendRequest(requestId)
    if (res.ok) {
      await get().refreshSocial()
      return { ok: true }
    }
    return { ok: false, reason: res.reason }
  },

  removeFriend: async (friendId) => {
    const res = await ports.social.removeFriend(friendId)
    if (res.ok) {
      await get().refreshSocial()
      return { ok: true }
    }
    return { ok: false, reason: res.reason }
  },

  markNotificationRead: async (id) => {
    await ports.social.markNotificationRead(id)
    await get().refreshSocial()
  },

  createRoom: async (gameId, maxPlayers) => {
    const res = await ports.room.createRoom(gameId as any, maxPlayers)
    if (res.ok) {
      set({ currentRoom: res.room })
      try { localStorage.setItem(LAST_ROOM_KEY, res.room.id) } catch { /* ignore */ }
      return res.room
    }
    return null
  },

  joinRoom: async (code) => {
    const res = await ports.room.joinRoom(code)
    if (res.ok) {
      set({ currentRoom: res.room })
      try { localStorage.setItem(LAST_ROOM_KEY, res.room.id) } catch { /* ignore */ }
      return { ok: true, room: res.room }
    }
    return { ok: false, error: res.error }
  },

  refreshRoom: async (roomId) => {
    const room = await ports.room.getRoom(roomId)
    set({ currentRoom: room })
    if (room) {
      try { localStorage.setItem(LAST_ROOM_KEY, room.id) } catch { /* ignore */ }
    }
  },

  leaveRoom: async (roomId) => {
    const res = await ports.room.leaveRoom(roomId)
    if (res.ok) {
      set({ currentRoom: null, currentSessionId: null, gameState: null })
      try { localStorage.removeItem(LAST_ROOM_KEY) } catch { /* ignore */ }
      return { ok: true }
    }
    return { ok: false, reason: res.reason }
  },

  toggleReady: async (roomId) => {
    const res = await ports.room.toggleReady(roomId)
    if (res.ok) {
      set({ currentRoom: res.room })
      return { ok: true, room: res.room }
    }
    return { ok: false, reason: res.reason }
  },

  inviteFriends: async (roomId, friendIds) => {
    const res = await ports.room.inviteFriends(roomId, friendIds)
    if (res.ok) {
      await get().refreshSocial()
      return { ok: true }
    }
    return { ok: false, reason: res.reason }
  },

  fillBots: async (roomId) => {
    const res = await ports.room.fillBots(roomId)
    if (res.ok) {
      set({ currentRoom: res.room })
      return { ok: true, room: res.room }
    }
    return { ok: false, reason: res.reason }
  },

  removeBot: async (roomId, botId) => {
    const res = await ports.room.removeBot(roomId, botId)
    if (res.ok) {
      set({ currentRoom: res.room })
      return { ok: true, room: res.room }
    }
    return { ok: false, reason: res.reason }
  },

  kickPlayer: async (roomId, userId) => {
    const res = await ports.room.kickPlayer(roomId, userId)
    if (res.ok) {
      set({ currentRoom: res.room })
      return { ok: true, room: res.room }
    }
    return { ok: false, reason: res.reason }
  },

  transferHost: async (roomId, userId) => {
    const res = await ports.room.transferHost(roomId, userId)
    if (res.ok) {
      set({ currentRoom: res.room })
      return { ok: true, room: res.room }
    }
    return { ok: false, reason: res.reason }
  },

  resetRoom: async (roomId) => {
    const res = await ports.room.resetRoom(roomId)
    if (res.ok) {
      set({ currentRoom: res.room, currentSessionId: null, gameState: null, gameWinners: [], gameEvents: [] })
      return { ok: true, room: res.room }
    }
    return { ok: false, reason: res.reason }
  },

  startGame: async (roomId) => {
    const res = await ports.game.startGame(roomId)
    if (res.ok) {
      set({ currentSessionId: res.sessionId, gameState: res.gameState, gameWinners: [], gameEvents: [] })
      try { localStorage.setItem(LAST_SESSION_KEY, res.sessionId) } catch { /* ignore */ }
      await get().refreshRoom(roomId)
      return { ok: true, sessionId: res.sessionId, gameState: res.gameState }
    }
    return { ok: false, reason: res.reason }
  },

  refreshGameState: async (sessionId) => {
    const res = await ports.game.getGameState(sessionId)
    if (res.ok) {
      set({ gameState: res.state })
      if (res.state.winners) {
        set({ gameWinners: res.state.winners as string[] })
      }
    }
  },

  submitGameAction: async (sessionId, action, payload) => {
    const res = await ports.game.submitAction(sessionId, action, payload)
    if (res.ok) {
      set({ gameState: res.state })
      if (res.state.winners) {
        set({ gameWinners: res.state.winners as string[] })
      }
      return { ok: true, state: res.state }
    }
    return { ok: false, error: res.error }
  },

  setRoom: (room) => {
    set({ currentRoom: room })
    if (room) {
      try { localStorage.setItem(LAST_ROOM_KEY, room.id) } catch { /* ignore */ }
    }
  },

  addNotification: (n) => {
    const current = get().notifications
    set({ notifications: [n, ...current] })
  },

  setGameState: (state) => set({ gameState: state }),

  setScenario: (s) => {
    ports.scenario.setScenario(s)
    set({ scenario: s })
  },

  setRealtimeStatus: (status) => set({ realtimeStatus: status }),

  updateSettings: (partial) => {
    const next = { ...get().settings, ...partial }
    saveSettings(next)
    set({ settings: next })
  },

  addGameEvent: (event) => {
    const current = get().gameEvents
    set({ gameEvents: [...current.slice(-49), event] })
  },

  clearGameEvents: () => set({ gameEvents: [] }),
}))
