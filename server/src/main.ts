import express from 'express'
import compression from 'compression'
import http from 'http'
import { WebSocketServer, WebSocket } from 'ws'
import { URL } from 'url'
import {
  users, accounts, sessions, tokenToUserId,
  friendships, friendRequests, notifications, invites,
  rooms, roomsByCode, kickedUsers,
  gameSessions, roomToSession, roomEventSeqs,
  initFromPersistence, initSeed, generateRoomCode, defaultMaxPlayers,
  toUserProfile, getFriendsOf, getNotificationsFor, addNotification,
  getRelationship, persistRoom, persistGameSession,
  nextRoomEventSeq, flush,
} from './state.js'
import { createEngine, gameMinPlayers } from './games/index.js'
import type { GameEngine } from './games/index.js'
import type {
  UserProfile, AvatarId, Friend, FriendRequest, Notification, Room, Seat, GameId,
  SearchResult, Invite, GameSession, GameState,
} from './types.js'
import {
  hashPassword, verifyPassword, generateToken, generateId,
  checkRateLimit, validateAccount, validateNickname, validatePassword,
  isSessionExpired, SESSION_MAX_AGE,
} from './security.js'
import { BotScheduler, getBotName, getBotAvatar } from './bots.js'

// ---------- Engine instances (in-memory, keyed by sessionId) ----------
const engines: Map<string, GameEngine> = new Map()

// ---------- Bot scheduler ----------
const botScheduler = new BotScheduler()

// ---------- WebSocket connections per user ----------
const userSockets: Map<string, Set<WebSocket>> = new Map()

// ---------- Realtime helpers ----------

function notifyUser(userId: string, event: string, data: unknown, seq?: number) {
  const sockets = userSockets.get(userId)
  if (!sockets) return
  const msg = JSON.stringify({ event, data, seq })
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) ws.send(msg)
  }
}

function notifyRoom(roomId: string, event: string, data: unknown) {
  const room = rooms.get(roomId)
  if (!room) return
  const seq = nextRoomEventSeq(roomId)
  for (const seat of room.seats) {
    if (seat.userId) notifyUser(seat.userId, event, data, seq)
  }
}

function notifyGameSession(sessionId: string, event: string, data: unknown) {
  const session = gameSessions.get(sessionId)
  if (!session) return
  for (const userId of session.players) {
    notifyUser(userId, event, data)
  }
}

// ---------- Auth middleware ----------

function getAuthUser(req: express.Request): UserProfile | null {
  const auth = req.headers.authorization
  if (!auth) return null
  const token = auth.replace('Bearer ', '')
  const session = sessions.get(token)
  if (!session) return null
  if (isSessionExpired(session.createdAt)) {
    sessions.delete(token)
    tokenToUserId.delete(token)
    return null
  }
  const userId = tokenToUserId.get(token)
  if (!userId) return null
  const user = users.get(userId)
  if (!user) return null
  return toUserProfile(user)
}

function requireAuth(req: express.Request, res: express.Response): UserProfile | null {
  const user = getAuthUser(req)
  if (!user) {
    res.status(401).json({ ok: false, error: '未登录或会话已过期' })
    return null
  }
  return user
}

// ---------- Bot helpers ----------

function getBotIds(sessionId: string): string[] {
  const session = gameSessions.get(sessionId)
  if (!session) return []
  const room = rooms.get(session.roomId)
  if (!room) return []
  return room.seats.filter(s => s.isBot && s.userId).map(s => s.userId!)
}

function scheduleBotActions(sessionId: string) {
  const session = gameSessions.get(sessionId)
  if (!session || session.status === 'finished') return
  const engine = engines.get(sessionId)
  if (!engine) return

  const botIds = getBotIds(sessionId)
  if (botIds.length === 0) return

  botScheduler.scheduleBots(sessionId, session.gameId, botIds, engine, (botId, action, payload) => {
    const result = engine.submitAction(botId, action, payload)
    if (!result.ok) {
      // Bot action failed — try a fallback pass action
      const fallback = engine.submitAction(botId, 'pass', {})
      if (!fallback.ok) return // Give up silently
    }

    // Log action
    session.actions.push({
      userId: botId, action, payload,
      timestamp: Date.now(),
    })

    // Check if game finished
    if (engine.isFinished()) {
      session.status = 'finished'
      session.winners = engine.getWinners()
      const room = rooms.get(session.roomId)
      if (room) {
        room.status = 'finished'
        persistRoom(room)
      }
      persistGameSession(session)
      botScheduler.cancel(sessionId)
      for (const pid of session.players) {
        notifyUser(pid, 'game:finished', { sessionId, winners: session.winners, state: engine.getState(pid) })
      }
      // Notify room
      if (room) notifyRoom(room.id, 'room:updated', room)
    } else {
      // Notify all players of state update
      for (const pid of session.players) {
        notifyUser(pid, 'game:updated', { sessionId, state: engine.getState(pid) })
      }
    }
  })
}

// ---------- App setup ----------

initFromPersistence()
initSeed()

const app = express()
app.use(express.json())
app.use(compression())

// CORS
app.use((_req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*')
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (_req.method === 'OPTIONS') {
    res.sendStatus(200)
    return
  }
  next()
})

const PORT = parseInt(process.env.PORT ?? '3001')

// ============ HEALTH CHECK ============

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, users: users.size, rooms: rooms.size })
})

// ============ AUTH ROUTES ============

app.post('/api/auth/signin', (req, res) => {
  const { account, password } = req.body ?? {}
  if (!account?.trim() || !password?.trim()) {
    return res.json({ ok: false, error: 'empty-fields' })
  }

  const rl = checkRateLimit('login', req.ip ?? 'unknown')
  if (!rl.allowed) {
    return res.json({ ok: false, error: '操作过于频繁，请稍后再试' })
  }

  const acct = accounts.get(account)
  if (!acct) {
    // Don't reveal whether account exists — return same error as wrong password
    return res.json({ ok: false, error: 'account-or-password-wrong' })
  }

  const user = users.get(acct.userId)
  if (!user) return res.json({ ok: false, error: 'account-or-password-wrong' })

  if (!verifyPassword(password, user.passwordHash)) {
    return res.json({ ok: false, error: 'account-or-password-wrong' })
  }

  user.online = true
  const token = generateToken()
  sessions.set(token, { token, userId: user.id, createdAt: Date.now() })
  tokenToUserId.set(token, user.id)

  res.json({ ok: true, user: toUserProfile(user), token })
})

app.post('/api/auth/signup', (req, res) => {
  const { account, nickname, password, avatarId } = req.body ?? {}

  if (!account?.trim() || !nickname?.trim() || !password?.trim()) {
    return res.json({ ok: false, error: 'empty-fields' })
  }

  const rl = checkRateLimit('register', req.ip ?? 'unknown')
  if (!rl.allowed) {
    return res.json({ ok: false, error: '操作过于频繁，请稍后再试' })
  }

  if (!validateAccount(account)) {
    return res.json({ ok: false, error: 'invalid-account' })
  }
  if (!validateNickname(nickname)) {
    return res.json({ ok: false, error: 'invalid-nickname' })
  }
  if (!validatePassword(password)) {
    return res.json({ ok: false, error: 'weak-password' })
  }
  if (accounts.has(account)) {
    return res.json({ ok: false, error: 'account-taken' })
  }

  const id = generateId('u')
  const newUser = {
    id, account, nickname: nickname.trim(),
    avatarId: avatarId as AvatarId,
    online: true, inGame: false,
    passwordHash: hashPassword(password),
    createdAt: Date.now(),
  }
  users.set(id, newUser)
  accounts.set(account, { userId: id })

  // Persist
  import('./persistence.js').then(({ upsertUser }) => {
    upsertUser({
      id, account, nickname: nickname.trim(),
      avatarId: avatarId as string,
      passwordHash: newUser.passwordHash,
      createdAt: newUser.createdAt,
    })
  })

  const token = generateToken()
  sessions.set(token, { token, userId: id, createdAt: Date.now() })
  tokenToUserId.set(token, id)

  res.json({ ok: true, user: toUserProfile(newUser), token })
})

app.post('/api/auth/signout', (req, res) => {
  const auth = req.headers.authorization
  if (auth) {
    const token = auth.replace('Bearer ', '')
    const session = sessions.get(token)
    if (session) {
      const user = users.get(session.userId)
      if (user) user.online = false
      sessions.delete(token)
      tokenToUserId.delete(token)
    }
  }
  res.json({ ok: true })
})

app.get('/api/auth/session', (req, res) => {
  const user = getAuthUser(req)
  if (!user) return res.json(null)
  const fullUser = users.get(user.id)
  if (fullUser) fullUser.online = true
  res.json(toUserProfile(fullUser!))
})

app.put('/api/auth/profile', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const { nickname, avatarId } = req.body ?? {}

  if (!nickname?.trim() || !validateNickname(nickname)) {
    return res.json({ ok: false, error: 'invalid-nickname' })
  }

  const fullUser = users.get(user.id)
  if (!fullUser) return res.json({ ok: false, error: 'account-not-found' })

  fullUser.nickname = nickname.trim()
  fullUser.avatarId = avatarId as AvatarId

  // Persist
  import('./persistence.js').then(({ upsertUser }) => {
    upsertUser({
      id: fullUser.id,
      account: fullUser.account,
      nickname: fullUser.nickname,
      avatarId: fullUser.avatarId,
      passwordHash: fullUser.passwordHash,
      createdAt: fullUser.createdAt,
    })
  })

  res.json({ ok: true, user: toUserProfile(fullUser) })
})

// ============ SOCIAL ROUTES ============

app.get('/api/social/search', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return

  const rl = checkRateLimit('search', user.id)
  if (!rl.allowed) {
    return res.json([])
  }

  const q = (req.query.q as string ?? '').trim()
  if (!q) return res.json([])

  const results: SearchResult[] = []
  const lowerQ = q.toLowerCase()
  for (const u of users.values()) {
    if (u.id === user.id) continue
    if (u.account.toLowerCase().includes(lowerQ) || u.nickname.includes(q)) {
      results.push({
        user: toUserProfile(u),
        relationship: getRelationship(user.id, u.id),
        mutualFriends: 0,
      })
    }
  }
  res.json(results)
})

app.post('/api/social/friend-request', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const { userId: targetId } = req.body ?? {}

  if (!targetId || targetId === user.id) {
    return res.json({ ok: false, reason: '不能添加自己为好友' })
  }

  const target = users.get(targetId)
  if (!target) return res.json({ ok: false, reason: '用户不存在' })

  // Check if already friends
  if (friendships.get(user.id)?.has(targetId)) {
    return res.json({ ok: false, reason: '已经是好友了' })
  }

  // Check existing pending request
  const existing = friendRequests.find(
    r => r.fromUser.id === user.id && r.toUserId === targetId && r.status === 'pending'
  )
  if (existing) return res.json({ ok: false, reason: '已发送过申请' })

  // Check if there's a reverse request
  const reverse = friendRequests.find(
    r => r.fromUser.id === targetId && r.toUserId === user.id && r.status === 'pending'
  )
  if (reverse) {
    return res.json({ ok: false, reason: '对方已向你发送申请，请直接处理' })
  }

  const req_: FriendRequest = {
    id: generateId('fr'),
    fromUser: user,
    toUserId: targetId,
    createdAt: Date.now(),
    status: 'pending',
  }
  friendRequests.push(req_)

  // Persist
  import('./persistence.js').then(({ addFriendRequest }) => {
    addFriendRequest({
      id: req_.id,
      fromUserId: user.id,
      toUserId: targetId,
      createdAt: req_.createdAt,
      status: 'pending',
    })
  })

  // Notify target
  const notif: Notification = {
    id: generateId('n'),
    type: 'friend-request',
    title: `${user.nickname} 想加你为好友`,
    body: `${user.nickname} 发来了好友申请`,
    createdAt: Date.now(),
    read: false,
    data: { requestId: req_.id },
  }
  addNotification(targetId, notif)
  notifyUser(targetId, 'notification', notif)

  // Also add a system notification for sender
  addNotification(user.id, {
    id: generateId('n'),
    type: 'system',
    title: `已向 ${target.nickname} 发送好友申请`,
    body: '等待对方确认',
    createdAt: Date.now(),
    read: false,
  })

  res.json({ ok: true, request: req_ })
})

app.post('/api/social/friend-request/:id/accept', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const fr = friendRequests.find(r => r.id === req.params.id)
  if (!fr) return res.json({ ok: false, reason: '申请不存在' })
  if (fr.toUserId !== user.id) return res.json({ ok: false, reason: '无权操作' })

  fr.status = 'accepted'

  // Add friendship both ways
  if (!friendships.has(user.id)) friendships.set(user.id, new Set())
  if (!friendships.has(fr.fromUser.id)) friendships.set(fr.fromUser.id, new Set())
  friendships.get(user.id)!.add(fr.fromUser.id)
  friendships.get(fr.fromUser.id)!.add(user.id)

  // Persist
  import('./persistence.js').then(({ addFriendship, updateFriendRequest }) => {
    addFriendship(user.id, fr.fromUser.id)
    updateFriendRequest(fr.id, 'accepted')
  })

  // Remove notification
  const userNotifs = notifications.get(user.id) ?? []
  notifications.set(user.id, userNotifs.filter(n => n.data?.requestId !== fr.id))

  // Notify sender
  notifyUser(fr.fromUser.id, 'friend:accepted', { userId: user.id, nickname: user.nickname })

  res.json({ ok: true })
})

app.post('/api/social/friend-request/:id/reject', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const fr = friendRequests.find(r => r.id === req.params.id)
  if (!fr) return res.json({ ok: false, reason: '申请不存在' })
  if (fr.toUserId !== user.id) return res.json({ ok: false, reason: '无权操作' })

  fr.status = 'rejected'
  const userNotifs = notifications.get(user.id) ?? []
  notifications.set(user.id, userNotifs.filter(n => n.data?.requestId !== fr.id))

  // Persist
  import('./persistence.js').then(({ updateFriendRequest }) => {
    updateFriendRequest(fr.id, 'rejected')
  })

  res.json({ ok: true })
})

app.delete('/api/social/friend/:friendId', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const friendId = req.params.friendId

  friendships.get(user.id)?.delete(friendId)
  friendships.get(friendId)?.delete(user.id)

  // Persist
  import('./persistence.js').then(({ removeFriendship }) => {
    removeFriendship(user.id, friendId)
  })

  res.json({ ok: true })
})

app.get('/api/social/friends', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  res.json(getFriendsOf(user.id))
})

app.get('/api/social/friend-requests', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const result = friendRequests.filter(r => r.toUserId === user.id && r.status === 'pending')
  res.json(result)
})

app.get('/api/social/notifications', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  res.json(getNotificationsFor(user.id))
})

app.put('/api/social/notifications/:id/read', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const list = notifications.get(user.id) ?? []
  const n = list.find(n => n.id === req.params.id)
  if (n) n.read = true
  res.json({ ok: true })
})

// ============ ROOM ROUTES ============

app.post('/api/room', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const { gameId, maxPlayers } = req.body ?? {}
  const gId = gameId as GameId
  if (!gId || !['dou', 'uno', 'avalon', 'spy', 'liar'].includes(gId)) {
    return res.json({ ok: false, reason: '无效的游戏类型' })
  }
  const max = maxPlayers ?? defaultMaxPlayers(gId)
  const code = generateRoomCode()
  const roomId = generateId('room')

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
    id: roomId, code, gameId: gId, hostId: user.id,
    seats, maxPlayers: max, status: 'waiting',
    isPublic: true, createdAt: Date.now(), settings: {},
    sessionId: null, eventSeq: 0,
  }

  rooms.set(roomId, room)
  roomsByCode.set(code, roomId)
  persistRoom(room)

  res.json({ ok: true, room })
})

app.post('/api/room/join', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return

  const rl = checkRateLimit('joinRoom', user.id)
  if (!rl.allowed) {
    return res.json({ ok: false, error: '操作过于频繁' })
  }

  const { code } = req.body ?? {}
  const normalized = (code as string)?.toUpperCase().trim()
  if (!normalized || !/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(normalized)) {
    return res.json({ ok: false, error: 'invalid-code' })
  }

  const roomId = roomsByCode.get(normalized)
  if (!roomId) return res.json({ ok: false, error: 'room-not-found' })

  const room = rooms.get(roomId)!
  if (room.status === 'playing') return res.json({ ok: false, error: 'room-playing' })

  const kicked = kickedUsers.get(roomId)
  if (kicked?.has(user.id)) return res.json({ ok: false, error: 'room-kicked' })

  // Already in room? Idempotent return
  const existingSeat = room.seats.find(s => s.userId === user.id)
  if (!existingSeat) {
    const emptySeat = room.seats.find(s => s.userId === null)
    if (!emptySeat) return res.json({ ok: false, error: 'room-full' })
    emptySeat.userId = user.id
    emptySeat.nickname = user.nickname
    emptySeat.avatarId = user.avatarId
    emptySeat.isReady = false
    emptySeat.isBot = false
  }

  persistRoom(room)
  notifyRoom(roomId, 'room:updated', room)
  res.json({ ok: true, room })
})

app.get('/api/room/:id', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json(null)

  const kicked = kickedUsers.get(req.params.id)
  if (kicked?.has(user.id)) return res.json(null)

  res.json(room)
})

app.post('/api/room/:id/leave', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })

  const seat = room.seats.find(s => s.userId === user.id)
  if (seat) {
    seat.userId = null
    seat.nickname = null
    seat.avatarId = null
    seat.isReady = false
    seat.isHost = false
    seat.isBot = false

    // Transfer host
    if (room.hostId === user.id) {
      const nextSeat = room.seats.find(s => s.userId !== null && !s.isBot)
      if (nextSeat) {
        nextSeat.isHost = true
        nextSeat.isReady = true
        room.hostId = nextSeat.userId!
      }
    }
  }

  // Clean up empty rooms
  const hasPlayers = room.seats.some(s => s.userId !== null && !s.isBot)
  if (!hasPlayers) {
    rooms.delete(req.params.id)
    roomsByCode.delete(room.code)
    kickedUsers.delete(req.params.id)
    import('./persistence.js').then(({ deleteRoom }) => deleteRoom(req.params.id))
  } else {
    persistRoom(room)
    notifyRoom(req.params.id, 'room:updated', room)
  }

  res.json({ ok: true })
})

app.post('/api/room/:id/ready', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })

  const seat = room.seats.find(s => s.userId === user.id)
  if (!seat) return res.json({ ok: false, reason: '不在房间中' })
  if (seat.isHost) return res.json({ ok: false, reason: '房主默认就绪' })
  if (room.status === 'finished') {
    const oldSessionId = roomToSession.get(room.id)
    if (oldSessionId) botScheduler.cancel(oldSessionId)
    roomToSession.delete(room.id)
    room.sessionId = null
    for (const seat of room.seats) {
      if (seat.userId !== null) seat.isReady = true
    }
    room.status = 'waiting'
    persistRoom(room)
    notifyRoom(req.params.id, 'room:updated', room)
    return res.json({ ok: true, room })
  }
  if (room.status !== 'waiting') return res.json({ ok: false, reason: '游戏已在进行中' })

  seat.isReady = !seat.isReady
  persistRoom(room)
  notifyRoom(req.params.id, 'room:updated', room)
  res.json({ ok: true, room })
})

app.post('/api/room/:id/reset-room', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })
  if (room.hostId !== user.id) return res.json({ ok: false, reason: '只有房主可以重置房间' })
  if (room.status !== 'finished') return res.json({ ok: false, reason: '房间未结束，无法重置' })

  // Cancel old session/bots
  const oldSessionId = roomToSession.get(room.id)
  if (oldSessionId) {
    botScheduler.cancel(oldSessionId)
    engines.delete(oldSessionId)
    gameSessions.delete(oldSessionId)
    roomToSession.delete(room.id)
  }

  // Reset room to waiting, keep seats and members
  room.sessionId = null
  room.status = 'waiting'
  for (const seat of room.seats) {
    if (seat.userId !== null) {
      seat.isReady = true
    }
  }

  persistRoom(room)
  notifyRoom(req.params.id, 'room:updated', room)
  res.json({ ok: true, room })
})

app.post('/api/room/:id/invite', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })

  const rl = checkRateLimit('invite', user.id)
  if (!rl.allowed) {
    return res.json({ ok: false, reason: '操作过于频繁' })
  }

  const { friendIds } = req.body ?? {}
  if (!Array.isArray(friendIds)) return res.json({ ok: false, reason: '参数错误' })

  const emptySeats = room.seats.filter(s => s.userId === null).length
  if (friendIds.length > emptySeats) {
    return res.json({ ok: false, reason: `空位不足，仅剩 ${emptySeats} 个座位` })
  }

  const newInvites: Invite[] = friendIds.map((fid: string) => {
    const invite: Invite = {
      id: generateId('inv'),
      roomId: req.params.id,
      roomCode: room.code,
      gameId: room.gameId,
      fromUser: user,
      toUserId: fid,
      createdAt: Date.now(),
      expiresAt: Date.now() + 600_000,
    }

    const notif: Notification = {
      id: generateId('n'),
      type: 'invite',
      title: `${user.nickname} 邀请你加入 ${room.code}`,
      body: `游戏：${room.gameId} · 房主：${user.nickname}`,
      createdAt: Date.now(),
      read: false,
      data: { inviteId: invite.id, roomId: req.params.id, roomCode: room.code },
    }
    addNotification(fid, notif)
    notifyUser(fid, 'notification', notif)

    return invite
  })

  invites.push(...newInvites)
  res.json({ ok: true, invites: newInvites })
})

app.post('/api/room/:id/kick', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })
  if (room.hostId !== user.id) return res.json({ ok: false, reason: '只有房主可以移出玩家' })

  const { userId: targetId } = req.body ?? {}
  const seat = room.seats.find(s => s.userId === targetId)
  if (!seat) return res.json({ ok: false, reason: '目标不在房间中' })

  seat.userId = null
  seat.nickname = null
  seat.avatarId = null
  seat.isReady = false
  seat.isHost = false
  seat.isBot = false

  if (!kickedUsers.has(req.params.id)) kickedUsers.set(req.params.id, new Set())
  kickedUsers.get(req.params.id)!.add(targetId)

  persistRoom(room)
  notifyRoom(req.params.id, 'room:updated', room)
  notifyUser(targetId, 'room:kicked', { roomId: req.params.id })
  res.json({ ok: true, room })
})

app.post('/api/room/:id/transfer', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })
  if (room.hostId !== user.id) return res.json({ ok: false, reason: '只有房主可以移交' })

  const { userId: targetId } = req.body ?? {}
  const oldHost = room.seats.find(s => s.userId === user.id)
  const newHost = room.seats.find(s => s.userId === targetId)
  if (!newHost) return res.json({ ok: false, reason: '目标玩家不在房间中' })

  if (oldHost) oldHost.isHost = false
  newHost.isHost = true
  newHost.isReady = true
  room.hostId = targetId

  persistRoom(room)
  notifyRoom(req.params.id, 'room:updated', room)
  res.json({ ok: true, room })
})

app.put('/api/room/:id/settings', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })
  if (room.hostId !== user.id) return res.json({ ok: false, reason: '只有房主可以修改设置' })

  const { settings } = req.body ?? {}
  room.settings = { ...room.settings, ...settings }

  persistRoom(room)
  notifyRoom(req.params.id, 'room:updated', room)
  res.json({ ok: true, room })
})

// ============ BOT ROUTES ============

app.post('/api/room/:id/fill-bots', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })
  if (room.hostId !== user.id) return res.json({ ok: false, reason: '只有房主可以添加电脑玩家' })
  if (room.status !== 'waiting') return res.json({ ok: false, reason: '游戏已在进行中' })

  const minP = gameMinPlayers[room.gameId]
  const currentPlayers = room.seats.filter(s => s.userId !== null).length
  const needed = Math.max(0, minP - currentPlayers)

  let botIndex = 0
  for (const seat of room.seats) {
    if (needed <= 0) break
    if (seat.userId === null) {
      const botId = `bot_${room.id}_${botIndex}`
      seat.userId = botId
      seat.nickname = getBotName(botIndex)
      seat.avatarId = getBotAvatar(botIndex) as AvatarId
      seat.isReady = true
      seat.isBot = true
      botIndex++
    }
  }

  persistRoom(room)
  notifyRoom(req.params.id, 'room:updated', room)
  res.json({ ok: true, room })
})

app.delete('/api/room/:id/bots/:botId', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const room = rooms.get(req.params.id)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })
  if (room.hostId !== user.id) return res.json({ ok: false, reason: '只有房主可以移除电脑玩家' })
  if (room.status !== 'waiting') return res.json({ ok: false, reason: '游戏已在进行中' })

  const seat = room.seats.find(s => s.userId === req.params.botId && s.isBot)
  if (!seat) return res.json({ ok: false, reason: '未找到该电脑玩家' })

  seat.userId = null
  seat.nickname = null
  seat.avatarId = null
  seat.isReady = false
  seat.isBot = false

  persistRoom(room)
  notifyRoom(req.params.id, 'room:updated', room)
  res.json({ ok: true, room })
})

// ============ GAME ROUTES ============

app.post('/api/game/start', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const { roomId } = req.body ?? {}
  const room = rooms.get(roomId)
  if (!room) return res.json({ ok: false, reason: '房间不存在' })
  if (room.hostId !== user.id) return res.json({ ok: false, reason: '只有房主可以开始游戏' })
  if (room.status !== 'waiting') return res.json({ ok: false, reason: '游戏已在进行中' })

  const occupiedSeats = room.seats.filter(s => s.userId !== null)
  const minP = gameMinPlayers[room.gameId]
  if (occupiedSeats.length < minP) {
    return res.json({ ok: false, reason: `至少需要${minP}名玩家` })
  }

  if (!occupiedSeats.every(s => s.isReady)) {
    return res.json({ ok: false, reason: '还有玩家未准备' })
  }

  const sessionId = generateId('gs')
  const playerIds = occupiedSeats.map(s => s.userId!)
  const engine = createEngine(room.gameId)

  try {
    engine.init(playerIds, room.settings)
  } catch (err) {
    return res.json({ ok: false, reason: (err as Error).message })
  }

  engines.set(sessionId, engine)
  const session: GameSession = {
    id: sessionId, roomId, gameId: room.gameId,
    players: playerIds, status: 'playing', winners: [],
    createdAt: Date.now(), actions: [],
  }
  gameSessions.set(sessionId, session)
  roomToSession.set(roomId, sessionId)
  room.sessionId = sessionId
  room.status = 'playing'

  persistRoom(room)
  persistGameSession(session)

  notifyRoom(roomId, 'room:updated', room)
  for (const pid of playerIds) {
    notifyUser(pid, 'game:started', { sessionId, gameState: engine.getState(pid) })
  }

  // Schedule bot actions if there are bots
  const botIds = occupiedSeats.filter(s => s.isBot).map(s => s.userId!)
  if (botIds.length > 0) {
    setTimeout(() => scheduleBotActions(sessionId), 500)
  }

  res.json({ ok: true, sessionId, gameState: engine.getState(user.id) })
})

app.get('/api/game/:sessionId', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const session = gameSessions.get(req.params.sessionId)
  if (!session) return res.json({ ok: false, reason: '游戏会话不存在' })
  if (!session.players.includes(user.id)) return res.json({ ok: false, reason: '你不在游戏中' })

  const engine = engines.get(req.params.sessionId)
  if (!engine) return res.json({ ok: false, reason: '引擎已失效' })
  res.json({ ok: true, state: engine.getState(user.id) })
})

app.post('/api/game/:sessionId/action', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const session = gameSessions.get(req.params.sessionId)
  if (!session) return res.json({ ok: false, reason: '游戏会话不存在' })
  if (!session.players.includes(user.id)) return res.json({ ok: false, reason: '你不在游戏中' })
  if (session.status === 'finished') return res.json({ ok: false, reason: '游戏已结束' })

  const engine = engines.get(req.params.sessionId)!
  const { action, payload } = req.body ?? {}
  const result = engine.submitAction(user.id, action ?? '', payload ?? {})
  if (!result.ok) return res.json(result)

  session.actions.push({
    userId: user.id, action, payload,
    timestamp: Date.now(),
  })

  const sid = req.params.sessionId

  if (engine.isFinished()) {
    session.status = 'finished'
    session.winners = engine.getWinners()
    const room = rooms.get(session.roomId)
    if (room) {
      room.status = 'finished'
      persistRoom(room)
    }
    persistGameSession(session)
    botScheduler.cancel(sid)
    for (const pid of session.players) {
      notifyUser(pid, 'game:finished', { sessionId: sid, winners: session.winners, state: engine.getState(pid) })
    }
    if (room) notifyRoom(room.id, 'room:updated', room)
  } else {
    for (const pid of session.players) {
      notifyUser(pid, 'game:updated', { sessionId: sid, state: engine.getState(pid) })
    }
    // Schedule bot actions if it's now a bot's turn
    const botIds = getBotIds(sid)
    if (botIds.length > 0) {
      setTimeout(() => scheduleBotActions(sid), 300)
    }
  }

  res.json(result)
})

app.post('/api/game/:sessionId/leave', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return
  const session = gameSessions.get(req.params.sessionId)
  if (!session) return res.json({ ok: false, reason: '游戏会话不存在' })

  // For now, leaving a game is allowed but doesn't end it
  res.json({ ok: true })
})

// ============ HTTP SERVER + WEBSOCKET ============

const server = http.createServer(app)

const wss = new WebSocketServer({ server, path: '/ws' })

wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
  const url = new URL(req.url ?? '', `http://${req.headers.host}`)
  const token = url.searchParams.get('token')

  if (!token) {
    ws.close(4001, '缺少认证令牌')
    return
  }

  const session = sessions.get(token)
  if (!session || isSessionExpired(session.createdAt)) {
    ws.close(4002, '认证已过期')
    return
  }

  const userId = tokenToUserId.get(token)
  if (!userId) {
    ws.close(4003, '无效令牌')
    return
  }

  // Register socket
  if (!userSockets.has(userId)) userSockets.set(userId, new Set())
  userSockets.get(userId)!.add(ws)

  // Mark user online
  const user = users.get(userId)
  if (user) {
    user.online = true
    // Notify friends of online status
    const friends = friendships.get(userId)
    if (friends) {
      for (const fid of friends) {
        notifyUser(fid, 'friend:status', { userId, status: 'online' })
      }
    }
  }

  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString())
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ event: 'pong' }))
      } else if (msg.type === 'restore-room') {
        // Client requests room snapshot after reconnect
        const room = rooms.get(msg.roomId)
        if (room) {
          ws.send(JSON.stringify({ event: 'room:updated', data: room }))
        }
      } else if (msg.type === 'restore-game') {
        // Client requests game snapshot after reconnect
        const session = gameSessions.get(msg.sessionId)
        if (session && session.players.includes(userId)) {
          const engine = engines.get(msg.sessionId)
          if (engine) {
            ws.send(JSON.stringify({
              event: 'game:updated',
              data: { sessionId: msg.sessionId, state: engine.getState(userId) },
            }))
          }
        }
      } else if (msg.type === 'quick-phrase') {
        // Authenticated quick phrase — ignore client-supplied userId/nickname/timestamp
        const roomId = msg.roomId as string | undefined
        const phrase = typeof msg.phrase === 'string' ? msg.phrase.trim() : ''
        const emoji = typeof msg.emoji === 'string' ? msg.emoji : ''
        const room = roomId ? rooms.get(roomId) : undefined
        const seat = room?.seats.find(s => s.userId === userId)
        if (!room || !seat || !roomId) return
        const allowedPhrases = new Set(['好牌！', '让我想想', '可惜了', '认输', '快出牌', '厉害'])
        const allowedEmojis = new Set(['👍', '🤔', '😅', '🏳️', '⚡', '🎉'])
        if (!allowedPhrases.has(phrase) || !allowedEmojis.has(emoji)) return

        const now = Date.now()
        const lastPhraseTime = (ws as any).__lastQuickPhraseTime as number | undefined
        if (lastPhraseTime && now - lastPhraseTime < 2000) return
        ;(ws as any).__lastQuickPhraseTime = now

        const nickname = seat.nickname ?? users.get(userId)?.nickname ?? userId
        notifyRoom(roomId, 'quick-phrase', {
          roomId,
          userId,
          nickname,
          phrase,
          emoji,
          timestamp: now,
        })
      }
    } catch {
      // ignore
    }
  })

  ws.on('close', () => {
    const sockets = userSockets.get(userId)
    if (sockets) {
      sockets.delete(ws)
      if (sockets.size === 0) {
        userSockets.delete(userId)
        const user = users.get(userId)
        if (user) {
          user.online = false
          // Notify friends of offline status
          const friends = friendships.get(userId)
          if (friends) {
            for (const fid of friends) {
              notifyUser(fid, 'friend:status', { userId, status: 'offline' })
            }
          }
        }
      }
    }
  })

  // Send initial connection ack
  ws.send(JSON.stringify({ event: 'connected', userId }))

  // Send current room state if user is in one
  for (const [roomId, room] of rooms) {
    if (room.seats.some(s => s.userId === userId)) {
      ws.send(JSON.stringify({ event: 'room:updated', data: room }))
      // Also send game state if there's an active session
      const sessionId = roomToSession.get(roomId)
      if (sessionId) {
        const session = gameSessions.get(sessionId)
        if (session && session.players.includes(userId)) {
          const engine = engines.get(sessionId)
          if (engine) {
            ws.send(JSON.stringify({
              event: 'game:updated',
              data: { sessionId, state: engine.getState(userId) },
            }))
          }
        }
      }
      break
    }
  }
})

// ============ STATIC FILE SERVING (production: serve frontend from same server) ============

import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distPath = path.join(__dirname, '..', '..', 'dist')

if (fs.existsSync(distPath)) {
  // Immutable fingerprinted assets: cache hard; index.html must revalidate.
  app.use(
    express.static(distPath, {
      maxAge: '1y',
      immutable: true,
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache')
        }
      },
    }),
  )
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'))
  })
  console.log(`Serving frontend from ${distPath}`)
}

// ============ GRACEFUL SHUTDOWN ============

function shutdown() {
  console.log('\n[server] Shutting down...')
  botScheduler.cancelAll()
  flush()
  server.close(() => {
    console.log('[server] Closed')
    process.exit(0)
  })
  // Force exit after 3s if server.close hangs
  setTimeout(() => process.exit(0), 3000)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

// ============ START SERVER ============

const HOST = process.env.BGC_TEST_MODE === 'true' ? '127.0.0.1' : '0.0.0.0'
server.listen(PORT, HOST, () => {
  console.log(`桌游服务器运行在 http://${HOST}:${PORT}`)
  console.log(`WebSocket 地址: ws://${HOST}:${PORT}/ws`)
  console.log(`数据目录: ${process.env.BGC_DATA_DIR ?? 'data/'}`)
})

export { app, server }
