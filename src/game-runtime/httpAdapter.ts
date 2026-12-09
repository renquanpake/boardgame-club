import type {
  UserProfile, Friend, FriendRequest, SearchResult, Room, Invite, Notification,
  AvatarId, GameId, AuthError, RoomJoinError, Scenario, GameState, GameStartResult, GameActionResult,
} from './types'
import type { AppPorts, AuthPort, SocialPort, RoomPort, ScenarioPort, GamePort } from './ports'
import { API_BASE, WS_BASE, getToken, setToken } from './httpRuntime'

async function apiCall<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> ?? {}),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const resp = await fetch(`${API_BASE}${path}`, { ...options, headers })
  const text = await resp.text()
  if (!text) return null as T
  // ponytail: parse JSON body regardless of status — backend returns {ok:false,...} on errors
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(`HTTP ${resp.status}`)
  }
}

// ponytail: safeApiCall wraps apiCall, returns fallback on network/parse error
async function safeApiCall<T>(path: string, options: RequestInit, fallback: T): Promise<T> {
  try {
    return await apiCall<T>(path, options)
  } catch {
    return fallback
  }
}

// ---- AuthPort ----
const authPort: AuthPort = {
  async signIn(account, password) {
    try {
      const res = await apiCall<{ ok: true; user: UserProfile; token: string } | { ok: false; error: AuthError }>('/api/auth/signin', {
        method: 'POST',
        body: JSON.stringify({ account, password }),
      })
      if (res.ok) {
        setToken(res.token)
        return { ok: true, user: res.user }
      }
      return res
    } catch {
      return { ok: false, error: 'network-delay' }
    }
  },

  async signUp(account, nickname, password, avatarId) {
    try {
      const res = await apiCall<{ ok: true; user: UserProfile; token: string } | { ok: false; error: AuthError }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ account, nickname, password, avatarId }),
      })
      if (res.ok) {
        setToken(res.token)
        return { ok: true, user: res.user }
      }
      return res
    } catch {
      return { ok: false, error: 'network-delay' }
    }
  },

  async signOut() {
    try { await apiCall('/api/auth/signout', { method: 'POST' }) } catch { /* ignore */ }
    setToken(null)
  },

  async restoreSession() {
    if (!getToken()) return null
    try {
      const user = await apiCall<UserProfile | null>('/api/auth/session')
      return user
    } catch {
      setToken(null)
      return null
    }
  },

  async updateProfile(nickname, avatarId) {
    return safeApiCall('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ nickname, avatarId }),
    }, { ok: false, error: 'network-delay' })
  },
}

// ---- SocialPort ----
const socialPort: SocialPort = {
  async searchUsers(query) {
    return safeApiCall<SearchResult[]>(`/api/social/search?q=${encodeURIComponent(query)}`, {}, [])
  },

  async sendFriendRequest(userId) {
    return safeApiCall('/api/social/friend-request', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }, { ok: false, reason: '网络错误' })
  },

  async acceptFriendRequest(requestId) {
    return safeApiCall(`/api/social/friend-request/${requestId}/accept`, { method: 'POST' }, { ok: false, reason: '网络错误' })
  },

  async rejectFriendRequest(requestId) {
    return safeApiCall(`/api/social/friend-request/${requestId}/reject`, { method: 'POST' }, { ok: false, reason: '网络错误' })
  },

  async removeFriend(friendId) {
    return safeApiCall(`/api/social/friend/${friendId}`, { method: 'DELETE' }, { ok: false, reason: '网络错误' })
  },

  async getFriends() {
    return safeApiCall<Friend[]>('/api/social/friends', {}, [])
  },

  async getFriendRequests() {
    return safeApiCall<FriendRequest[]>('/api/social/friend-requests', {}, [])
  },

  async getNotifications() {
    return safeApiCall<Notification[]>('/api/social/notifications', {}, [])
  },

  async markNotificationRead(id) {
    try { await apiCall(`/api/social/notifications/${id}/read`, { method: 'PUT' }) } catch { /* ignore */ }
  },
}

// ---- RoomPort ----
const roomPort: RoomPort = {
  async createRoom(gameId, maxPlayers) {
    return safeApiCall('/api/room', {
      method: 'POST',
      body: JSON.stringify({ gameId, maxPlayers }),
    }, { ok: false, reason: '网络错误' })
  },

  async joinRoom(code) {
    return safeApiCall('/api/room/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }, { ok: false, error: 'room-not-found' as RoomJoinError })
  },

  async getRoom(roomId) {
    return safeApiCall<Room | null>(`/api/room/${roomId}`, {}, null)
  },

  async leaveRoom(roomId) {
    return safeApiCall(`/api/room/${roomId}/leave`, { method: 'POST' }, { ok: false, reason: '网络错误' })
  },

  async toggleReady(roomId) {
    return safeApiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, { ok: false, reason: '网络错误' })
  },

  async inviteFriends(roomId, friendIds) {
    return safeApiCall(`/api/room/${roomId}/invite`, {
      method: 'POST',
      body: JSON.stringify({ friendIds }),
    }, { ok: false, reason: '网络错误' })
  },

  async kickPlayer(roomId, userId) {
    return safeApiCall(`/api/room/${roomId}/kick`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }, { ok: false, reason: '网络错误' })
  },

  async transferHost(roomId, userId) {
    return safeApiCall(`/api/room/${roomId}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }, { ok: false, reason: '网络错误' })
  },

  async updateSettings(roomId, settings) {
    return safeApiCall(`/api/room/${roomId}/settings`, {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }, { ok: false, reason: '网络错误' })
  },

  async fillBots(roomId) {
    return safeApiCall(`/api/room/${roomId}/fill-bots`, {
      method: 'POST',
    }, { ok: false, reason: '网络错误' })
  },

  async removeBot(roomId, botId) {
    return safeApiCall(`/api/room/${roomId}/bots/${botId}`, { method: 'DELETE' }, { ok: false, reason: '网络错误' })
  },

  async resetRoom(roomId) {
    return safeApiCall(`/api/room/${roomId}/reset-room`, { method: 'POST' }, { ok: false, reason: '网络错误' })
  },
}

// ---- ScenarioPort (no-op for HTTP adapter) ----
const scenarioPort: ScenarioPort = {
  getScenario() { return 'normal' },
  setScenario(_s) { /* no-op */ },
}

// ---- GamePort ----
const gamePort: GamePort = {
  async startGame(roomId) {
    return safeApiCall('/api/game/start', {
      method: 'POST',
      body: JSON.stringify({ roomId }),
    }, { ok: false, reason: '网络错误' })
  },

  async getGameState(sessionId) {
    return safeApiCall(`/api/game/${sessionId}`, {}, { ok: false, reason: '网络错误' })
  },

  async submitAction(sessionId, action, payload) {
    return safeApiCall(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, payload }),
    }, { ok: false, error: '网络错误' })
  },

  async leaveGame(sessionId) {
    return safeApiCall(`/api/game/${sessionId}/leave`, { method: 'POST' }, { ok: false, reason: '网络错误' })
  },
}

export const httpPorts: AppPorts = {
  auth: authPort,
  social: socialPort,
  room: roomPort,
  scenario: scenarioPort,
  game: gamePort,
}

export { WS_BASE, API_BASE, getToken as getHttpToken }
