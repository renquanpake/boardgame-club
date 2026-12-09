import type {
  UserProfile,
  Friend,
  FriendRequest,
  SearchResult,
  Room,
  Invite,
  Notification,
  AvatarId,
  GameId,
  AuthError,
  RoomJoinError,
  Scenario,
  Seat,
} from './types'
import type { AppPorts, AuthPort, SocialPort, RoomPort, ScenarioPort, GamePort } from './ports'
import {
  fixtureUsers,
  seedAccounts,
  fixtureFriends,
  fixtureFriendRequests,
  fixtureNotifications,
  generateRoomCode,
} from './fixtures'

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

const STORAGE_KEY = 'bgc_session'
const SCENARIO_KEY = 'bgc_scenario'
const PROFILE_KEY = 'bgc_profile'

// In-memory mutable state (resets on full reload but persists session in localStorage)
let currentUserId: string | null = null
let friends: Friend[] = [...fixtureFriends]
let friendRequests: FriendRequest[] = [...fixtureFriendRequests]
let notifications: Notification[] = [...fixtureNotifications]
let invites: Invite[] = []
let rooms: Map<string, Room> = new Map()
let roomsByCode: Map<string, string> = new Map() // code -> roomId
let scenario: Scenario = 'normal'

// Restore scenario from localStorage
try {
  const saved = localStorage.getItem(SCENARIO_KEY)
  if (saved) scenario = saved as Scenario
} catch {
  // ignore
}

function getCurrentUser(): UserProfile | null {
  if (!currentUserId) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        currentUserId = parsed.userId
      }
    } catch {
      // ignore
    }
  }
  if (!currentUserId) return null
  const u = fixtureUsers.find((x) => x.id === currentUserId)
  if (!u) return null
  // Apply persisted profile overrides (nickname/avatar)
  let profile: UserProfile = { ...u, online: true, inGame: false }
  try {
    const savedProfile = localStorage.getItem(PROFILE_KEY)
    if (savedProfile) {
      const overrides = JSON.parse(savedProfile)
      if (overrides.userId === currentUserId) {
        if (overrides.nickname) profile.nickname = overrides.nickname
        if (overrides.avatarId) profile.avatarId = overrides.avatarId
      }
    }
  } catch {
    // ignore
  }
  return profile
}

function saveSession(user: UserProfile | null) {
  try {
    if (user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ userId: user.id }))
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // ignore
  }
}

function getDelay(base: number): number {
  if (scenario === 'network-slow') return base * 3
  return base
}

// ---- AuthPort ----
const authPort: AuthPort = {
  async signIn(account, password) {
    await delay(getDelay(600))

    if (!account.trim() || !password.trim()) {
      return { ok: false, error: 'empty-fields' }
    }

    if (scenario === 'account-not-found') {
      return { ok: false, error: 'account-not-found' }
    }
    if (scenario === 'password-error') {
      return { ok: false, error: 'password-wrong' }
    }

    const seed = seedAccounts.find((s) => s.account === account)
    if (!seed) {
      return { ok: false, error: 'account-not-found' }
    }
    if (seed.password !== password) {
      return { ok: false, error: 'password-wrong' }
    }

    const user = fixtureUsers.find((u) => u.id === seed.userId)!
    currentUserId = user.id
    const profile: UserProfile = { ...user, online: true, inGame: false }
    saveSession(profile)
    return { ok: true, user: profile }
  },

  async signUp(account, nickname, password, avatarId) {
    await delay(getDelay(800))

    if (!account.trim() || !nickname.trim() || !password.trim()) {
      return { ok: false, error: 'empty-fields' }
    }
    if (account.length < 2) {
      return { ok: false, error: 'invalid-account' }
    }
    if (password.length < 4) {
      return { ok: false, error: 'weak-password' }
    }

    if (scenario === 'register-conflict' || seedAccounts.some((s) => s.account === account) || fixtureUsers.some((u) => u.account === account)) {
      return { ok: false, error: 'account-taken' }
    }

    const newUser: UserProfile = {
      id: 'u' + (fixtureUsers.length + 1),
      account,
      nickname,
      avatarId,
      online: true,
      inGame: false,
    }
    fixtureUsers.push(newUser)
    seedAccounts.push({ account, password, userId: newUser.id })
    currentUserId = newUser.id
    saveSession(newUser)
    return { ok: true, user: newUser }
  },

  async signOut() {
    await delay(200)
    currentUserId = null
    saveSession(null)
  },

  async restoreSession() {
    await delay(100)
    return getCurrentUser()
  },

  async updateProfile(nickname, avatarId) {
    await delay(300)
    const user = getCurrentUser()
    if (!user) return { ok: false, error: 'account-not-found' }

    if (!nickname.trim() || nickname.trim().length < 2 || nickname.trim().length > 12) {
      return { ok: false, error: 'invalid-nickname' }
    }

    const updated: UserProfile = {
      ...user,
      nickname: nickname.trim(),
      avatarId,
    }

    // Persist to localStorage
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify({
        userId: user.id,
        nickname: nickname.trim(),
        avatarId,
      }))
    } catch {
      // ignore
    }

    // Also update fixture user so other lookups reflect changes
    const fu = fixtureUsers.find((x) => x.id === user.id)
    if (fu) {
      fu.nickname = nickname.trim()
      fu.avatarId = avatarId
    }

    return { ok: true, user: updated }
  },
}

// ---- SocialPort ----
const socialPort: SocialPort = {
  async searchUsers(query) {
    await delay(getDelay(400))
    if (!query.trim()) return []

    const results: SearchResult[] = []
    for (const u of fixtureUsers) {
      if (u.id === currentUserId) continue
      if (u.account.toLowerCase().includes(query.toLowerCase()) || u.nickname.includes(query)) {
        let relationship: SearchResult['relationship'] = 'stranger'
        const isFriend = friends.some((f) => f.id === u.id)
        const sentReq = friendRequests.find((r) => r.fromUser.id === currentUserId && r.toUserId === u.id && r.status === 'pending')
        const recvReq = friendRequests.find((r) => r.fromUser.id === u.id && r.toUserId === currentUserId && r.status === 'pending')

        if (isFriend) relationship = 'friend'
        else if (sentReq) relationship = 'request-sent'
        else if (recvReq) relationship = 'request-received'

        results.push({
          user: u,
          relationship,
          mutualFriends: Math.floor(Math.random() * 4),
        })
      }
    }

    if (scenario === 'search-empty' && results.length > 0) {
      return []
    }

    return results
  },

  async sendFriendRequest(userId) {
    await delay(getDelay(300))
    const target = fixtureUsers.find((u) => u.id === userId)
    if (!target) return { ok: false, reason: '用户不存在' }

    const req: FriendRequest = {
      id: 'fr' + Date.now(),
      fromUser: getCurrentUser()!,
      toUserId: userId,
      createdAt: Date.now(),
      status: 'pending',
    }
    friendRequests.push(req)

    // Simulate the target "receiving" a notification
    notifications.unshift({
      id: 'n' + Date.now(),
      type: 'system',
      title: `已向 ${target.nickname} 发送好友申请`,
      body: '等待对方确认',
      createdAt: Date.now(),
      read: false,
    })

    return { ok: true, request: req }
  },

  async acceptFriendRequest(requestId) {
    await delay(getDelay(300))
    const req = friendRequests.find((r) => r.id === requestId)
    if (!req) return { ok: false, reason: '申请不存在' }

    req.status = 'accepted'
    const newFriend: Friend = {
      ...req.fromUser,
      status: req.fromUser.online ? 'online' : 'offline',
      mutualFriends: 0,
    }
    friends.push(newFriend)

    // Remove the notification
    notifications = notifications.filter((n) => n.data?.requestId !== requestId)

    return { ok: true }
  },

  async rejectFriendRequest(requestId) {
    await delay(getDelay(200))
    const req = friendRequests.find((r) => r.id === requestId)
    if (!req) return { ok: false, reason: '申请不存在' }

    req.status = 'rejected'
    notifications = notifications.filter((n) => n.data?.requestId !== requestId)

    return { ok: true }
  },

  async removeFriend(friendId) {
    await delay(getDelay(300))
    friends = friends.filter((f) => f.id !== friendId)
    return { ok: true }
  },

  async getFriends() {
    await delay(100)
    return [...friends]
  },

  async getFriendRequests() {
    await delay(100)
    return friendRequests.filter((r) => r.toUserId === currentUserId && r.status === 'pending')
  },

  async getNotifications() {
    await delay(100)
    return [...notifications]
  },

  async markNotificationRead(id) {
    await delay(50)
    notifications = notifications.map((n) => (n.id === id ? { ...n, read: true } : n))
  },
}

// ---- RoomPort ----
const roomPort: RoomPort = {
  async createRoom(gameId, maxPlayers) {
    await delay(getDelay(500))
    const user = getCurrentUser()
    if (!user) return { ok: false, reason: '未登录' }

    const max = maxPlayers ?? (gameId === 'dou' ? 3 : gameId === 'avalon' ? 10 : 8)
    const code = generateRoomCode()
    const roomId = 'room_' + Date.now()

    const seats: Seat[] = Array.from({ length: max }, (_, i) => ({
      index: i,
      userId: i === 0 ? user.id : null,
      nickname: i === 0 ? user.nickname : null,
      avatarId: i === 0 ? user.avatarId : null,
      isHost: i === 0,
      isReady: i === 0,
      isBot: false,
    }))

    const room: Room = {
      id: roomId,
      code,
      gameId,
      hostId: user.id,
      seats,
      maxPlayers: max,
      status: 'waiting',
      isPublic: true,
      createdAt: Date.now(),
      settings: {},
      sessionId: null,
    }

    rooms.set(roomId, room)
    roomsByCode.set(code, roomId)
    return { ok: true, room }
  },

  async joinRoom(code) {
    await delay(getDelay(500))
    const user = getCurrentUser()
    if (!user) return { ok: false, error: 'version-mismatch' }

    const normalized = code.toUpperCase().trim()
    if (!/^[A-Z2-9]{6}$/.test(normalized)) {
      return { ok: false, error: 'invalid-code' }
    }

    const roomId = roomsByCode.get(normalized)
    if (!roomId) {
      return { ok: false, error: 'room-not-found' }
    }

    const room = rooms.get(roomId)!
    if (scenario === 'room-full' && !room.seats.some((s) => s.userId === null)) {
      return { ok: false, error: 'room-full' }
    }
    if (room.status === 'playing') {
      return { ok: false, error: 'room-playing' }
    }

    // Already in room?
    const existingSeat = room.seats.find((s) => s.userId === user.id)
    if (!existingSeat) {
      const emptySeat = room.seats.find((s) => s.userId === null)
      if (!emptySeat) {
        return { ok: false, error: 'room-full' }
      }
      emptySeat.userId = user.id
      emptySeat.nickname = user.nickname
      emptySeat.avatarId = user.avatarId
      emptySeat.isReady = false
    }

    return { ok: true, room: { ...room } }
  },

  async getRoom(roomId) {
    await delay(100)
    return rooms.get(roomId) ?? null
  },

  async leaveRoom(roomId) {
    await delay(200)
    const user = getCurrentUser()
    if (!user) return { ok: false, reason: '未登录' }

    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }

    const seat = room.seats.find((s) => s.userId === user.id)
    if (seat) {
      seat.userId = null
      seat.nickname = null
      seat.avatarId = null
      seat.isReady = false
      seat.isHost = false

      // Transfer host if needed
      if (room.hostId === user.id) {
        const nextSeat = room.seats.find((s) => s.userId !== null)
        if (nextSeat) {
          nextSeat.isHost = true
          room.hostId = nextSeat.userId!
        }
      }
    }

// Keep room even if empty (so room code rejoin works in mock mode)

    return { ok: true }
  },

  async toggleReady(roomId) {
    await delay(200)
    const user = getCurrentUser()
    if (!user) return { ok: false, reason: '未登录' }

    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }

    const seat = room.seats.find((s) => s.userId === user.id)
    if (!seat) return { ok: false, reason: '不在房间中' }
    if (seat.isHost) return { ok: false, reason: '房主默认就绪' }

    seat.isReady = !seat.isReady
    return { ok: true, room: { ...room } }
  },

  async inviteFriends(roomId, friendIds) {
    await delay(getDelay(400))
    const user = getCurrentUser()
    if (!user) return { ok: false, reason: '未登录' }

    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }

    const emptySeats = room.seats.filter((s) => s.userId === null).length
    if (friendIds.length > emptySeats) {
      return { ok: false, reason: `空位不足，仅剩 ${emptySeats} 个座位` }
    }

    const newInvites: Invite[] = friendIds.map((fid) => {
      const friend = friends.find((f) => f.id === fid)
      const invite: Invite = {
        id: 'inv_' + Date.now() + '_' + fid,
        roomId,
        roomCode: room.code,
        gameId: room.gameId,
        fromUser: user,
        toUserId: fid,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000,
      }

      // Create a notification for the invited friend
      notifications.unshift({
        id: 'n' + Date.now() + fid,
        type: 'invite',
        title: `${user.nickname} 邀请你加入 ${room.code}`,
        body: `游戏：${room.gameId} · 房主：${user.nickname}`,
        createdAt: Date.now(),
        read: false,
        data: { inviteId: invite.id, roomId, roomCode: room.code },
      })

      return invite
    })

    invites.push(...newInvites)
    return { ok: true, invites: newInvites }
  },

  async kickPlayer(roomId, userId) {
    await delay(300)
    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }
    if (room.hostId !== currentUserId) return { ok: false, reason: '只有房主可以移出玩家' }

    const seat = room.seats.find((s) => s.userId === userId)
    if (seat) {
      seat.userId = null
      seat.nickname = null
      seat.avatarId = null
      seat.isReady = false
      seat.isHost = false
    }

    return { ok: true, room: { ...room } }
  },

  async transferHost(roomId, userId) {
    await delay(300)
    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }
    if (room.hostId !== currentUserId) return { ok: false, reason: '只有房主可以移交' }

    const oldHost = room.seats.find((s) => s.userId === currentUserId)
    const newHost = room.seats.find((s) => s.userId === userId)
    if (!newHost) return { ok: false, reason: '目标玩家不在房间中' }

    if (oldHost) oldHost.isHost = false
    newHost.isHost = true
    newHost.isReady = true
    room.hostId = userId

    return { ok: true, room: { ...room } }
  },

    async updateSettings(roomId, settings) {
    await delay(200)
    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }
    room.settings = { ...room.settings, ...settings }
    return { ok: true, room: { ...room } }
  },

  async fillBots(roomId) {
    await delay(200)
    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }
    return { ok: true, room: { ...room } }
  },

  async removeBot(roomId, _botId) {
    await delay(200)
    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }
    return { ok: true, room: { ...room } }
  },

  async resetRoom(roomId) {
    await delay(300)
    const room = rooms.get(roomId)
    if (!room) return { ok: false, reason: '房间不存在' }
    if (room.status !== 'finished') return { ok: false, reason: '房间未结束，无法重置' }
    room.status = 'waiting'
    room.sessionId = null
    for (const seat of room.seats) {
      if (seat.userId !== null) seat.isReady = true
    }
    return { ok: true, room: { ...room } }
  },
}

// ---- ScenarioPort ----
const scenarioPort: ScenarioPort = {
  getScenario() {
    return scenario
  },
  setScenario(s) {
    scenario = s
    try {
      localStorage.setItem(SCENARIO_KEY, s)
    } catch {
      // ignore
    }
  },
}

// ---- GamePort (mock: no-op, returns placeholder) ----
const gamePort: GamePort = {
  async startGame(_roomId) {
    return { ok: false, reason: 'Mock模式不支持游戏功能' }
  },
  async getGameState(_sessionId) {
    return { ok: false, reason: 'Mock模式不支持游戏功能' }
  },
  async submitAction(_sessionId, _action, _payload) {
    return { ok: false, error: 'Mock模式不支持游戏功能' }
  },
  async leaveGame(_sessionId) {
    return { ok: true }
  },
}

export const mockPorts: AppPorts = {
  auth: authPort,
  social: socialPort,
  room: roomPort,
  scenario: scenarioPort,
  game: gamePort,
}
