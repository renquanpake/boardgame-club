import type {
  UserProfile, AvatarId, Friend, FriendRequest, Notification, Room, Seat, GameId, Invite
} from './types.js'
import {
  hashPassword, verifyPassword, generateToken, generateId,
} from './security.js'
import {
  loadUsers, upsertUser, loadFriendships, addFriendship, removeFriendship,
  loadFriendRequests, addFriendRequest, updateFriendRequest,
  loadRooms, upsertRoom, deleteRoom, loadGameSessions, upsertGameSession,
  flush, type PersistedUser,
} from './persistence.js'

// ---------- User record (with hashed password) ----------

export interface UserRecord extends UserProfile {
  passwordHash: string
  createdAt: number
}

// ---------- In-memory state ----------

export const users: Map<string, UserRecord> = new Map()
export const accounts: Map<string, { userId: string }> = new Map() // account -> userId (password stored in user record)
export const sessions: Map<string, { token: string; userId: string; createdAt: number }> = new Map()
export const tokenToUserId: Map<string, string> = new Map()

export const friendships: Map<string, Set<string>> = new Map() // userId -> Set<friendId>
export const friendRequests: FriendRequest[] = []
export const notifications: Map<string, Notification[]> = new Map() // userId -> notifications
export const invites: Invite[] = []

export const rooms: Map<string, Room> = new Map()
export const roomsByCode: Map<string, string> = new Map()
export const kickedUsers: Map<string, Set<string>> = new Map() // roomId -> Set<userId>

export const gameSessions: Map<string, import('./types.js').GameSession> = new Map()
export const roomToSession: Map<string, string> = new Map()

// Event sequence counter per room
export const roomEventSeqs: Map<string, number> = new Map()

// ---------- Room code generation ----------

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function generateRoomCode(): string {
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  }
  if (roomsByCode.has(code)) return generateRoomCode()
  return code
}

// ---------- Default max players ----------

export function defaultMaxPlayers(gameId: GameId): number {
  if (gameId === 'dou') return 3
  if (gameId === 'avalon') return 10
  if (gameId === 'spy') return 8
  if (gameId === 'liar') return 4
  return 8
}

// ---------- Helpers ----------

export function toUserProfile(u: UserRecord): UserProfile {
  const { passwordHash: _ph, createdAt: _ca, ...rest } = u
  return rest
}

export function getFriendsOf(userId: string): Friend[] {
  const friendIds = friendships.get(userId)
  if (!friendIds) return []
  const result: Friend[] = []
  for (const fid of friendIds) {
    const u = users.get(fid)
    if (!u) continue
    result.push({
      ...toUserProfile(u),
      status: u.online ? (u.inGame ? 'in-game' : 'online') : 'offline',
      mutualFriends: 0,
    })
  }
  return result
}

export function getNotificationsFor(userId: string): Notification[] {
  return notifications.get(userId) ?? []
}

export function addNotification(userId: string, n: Notification) {
  const list = notifications.get(userId) ?? []
  list.unshift(n)
  notifications.set(userId, list)
}

export function getRelationship(myId: string, otherId: string): import('./types.js').RelationshipStatus {
  if (myId === otherId) return 'stranger'
  const myFriends = friendships.get(myId)
  if (myFriends?.has(otherId)) return 'friend'
  const sent = friendRequests.find(r => r.fromUser.id === myId && r.toUserId === otherId && r.status === 'pending')
  if (sent) return 'request-sent'
  const recv = friendRequests.find(r => r.fromUser.id === otherId && r.toUserId === myId && r.status === 'pending')
  if (recv) return 'request-received'
  return 'stranger'
}

export function nextRoomEventSeq(roomId: string): number {
  const seq = (roomEventSeqs.get(roomId) ?? 0) + 1
  roomEventSeqs.set(roomId, seq)
  return seq
}

export function persistRoom(room: Room) {
  upsertRoom({
    id: room.id,
    code: room.code,
    gameId: room.gameId,
    hostId: room.hostId,
    seats: room.seats.map(s => ({
      index: s.index,
      userId: s.userId,
      nickname: s.nickname,
      avatarId: s.avatarId,
      isHost: s.isHost,
      isReady: s.isReady,
      isBot: s.isBot,
    })),
    maxPlayers: room.maxPlayers,
    status: room.status,
    isPublic: room.isPublic,
    createdAt: room.createdAt,
    settings: room.settings,
    sessionId: room.sessionId ?? null,
  })
}

export function persistGameSession(session: import('./types.js').GameSession) {
  upsertGameSession({
    id: session.id,
    roomId: session.roomId,
    gameId: session.gameId,
    players: session.players,
    status: session.status,
    winners: session.winners,
    createdAt: session.createdAt,
    actions: session.actions,
  })
}

// ---------- Initialize from persistence ----------

export function initFromPersistence() {
  // Load users
  const persistedUsers = loadUsers()
  for (const pu of persistedUsers) {
    const userRecord: UserRecord = {
      id: pu.id,
      account: pu.account,
      nickname: pu.nickname,
      avatarId: pu.avatarId as AvatarId,
      online: false,
      inGame: false,
      passwordHash: pu.passwordHash,
      createdAt: pu.createdAt,
    }
    users.set(pu.id, userRecord)
    accounts.set(pu.account, { userId: pu.id })
  }

  // Load friendships
  const persistedFriendships = loadFriendships()
  for (const fs of persistedFriendships) {
    if (!friendships.has(fs.userId)) friendships.set(fs.userId, new Set())
    friendships.get(fs.userId)!.add(fs.friendId)
  }

  // Load friend requests
  const persistedRequests = loadFriendRequests()
  for (const pr of persistedRequests) {
    const fromUser = users.get(pr.fromUserId)
    if (!fromUser) continue
    friendRequests.push({
      id: pr.id,
      fromUser: toUserProfile(fromUser),
      toUserId: pr.toUserId,
      createdAt: pr.createdAt,
      status: pr.status,
    })
  }

  // Load rooms (only non-finished)
  const persistedRooms = loadRooms()
  for (const pr of persistedRooms) {
    const room: Room = {
      id: pr.id,
      code: pr.code,
      gameId: pr.gameId as GameId,
      hostId: pr.hostId,
      seats: pr.seats.map(s => ({
        index: s.index,
        userId: s.userId,
        nickname: s.nickname,
        avatarId: s.avatarId as AvatarId | null,
        isHost: s.isHost,
        isReady: s.isReady,
        isBot: s.isBot,
      })),
      maxPlayers: pr.maxPlayers,
      status: pr.status as Room['status'],
      isPublic: pr.isPublic,
      createdAt: pr.createdAt,
      settings: pr.settings,
      sessionId: pr.sessionId ?? null,
    }
    // Reset playing rooms to waiting on restart (game state is lost)
    if (room.status === 'playing') {
      room.status = 'waiting'
      // Reset ready states for non-bot players
      for (const seat of room.seats) {
        if (!seat.isBot) seat.isReady = seat.isHost
      }
      room.sessionId = null
    }
    // Remove empty rooms
    const hasPlayers = room.seats.some(s => s.userId !== null)
    if (hasPlayers || room.status === 'waiting') {
      rooms.set(room.id, room)
      roomsByCode.set(room.code, room.id)
    }
  }

  // Load game sessions
  const persistedSessions = loadGameSessions()
  for (const ps of persistedSessions) {
    gameSessions.set(ps.id, {
      id: ps.id,
      roomId: ps.roomId,
      gameId: ps.gameId as GameId,
      players: ps.players,
      status: ps.status as 'playing' | 'finished',
      winners: ps.winners,
      createdAt: ps.createdAt,
      actions: ps.actions,
    })
    roomToSession.set(ps.roomId, ps.id)
  }

  console.log(`[state] Loaded ${users.size} users, ${friendships.size / 2} friendships, ${rooms.size} rooms from persistence`)
}

// ---------- Seed demo data (only if no persisted data) ----------

const SEED_PASSWORD_HASH = hashPassword('123456')

const seedUsers: PersistedUser[] = [
  { id: 'u1', account: 'alice', nickname: '爱丽丝', avatarId: 'cat', passwordHash: SEED_PASSWORD_HASH, createdAt: Date.now() },
  { id: 'u2', account: 'bob', nickname: '鲍勃', avatarId: 'fox', passwordHash: SEED_PASSWORD_HASH, createdAt: Date.now() },
  { id: 'u3', account: 'charlie', nickname: '查理', avatarId: 'owl', passwordHash: SEED_PASSWORD_HASH, createdAt: Date.now() },
  { id: 'u4', account: 'diana', nickname: '戴安娜', avatarId: 'bear', passwordHash: SEED_PASSWORD_HASH, createdAt: Date.now() },
  { id: 'u5', account: 'eve', nickname: '伊芙', avatarId: 'rabbit', passwordHash: SEED_PASSWORD_HASH, createdAt: Date.now() },
  { id: 'u6', account: 'frank', nickname: '弗兰克', avatarId: 'panda', passwordHash: SEED_PASSWORD_HASH, createdAt: Date.now() },
  { id: 'u7', account: 'grace', nickname: '格蕾丝', avatarId: 'tiger', passwordHash: SEED_PASSWORD_HASH, createdAt: Date.now() },
  { id: 'u8', account: 'henry', nickname: '亨利', avatarId: 'penguin', passwordHash: SEED_PASSWORD_HASH, createdAt: Date.now() },
]

export function initSeed() {
  // Only seed if no users exist
  if (users.size > 0) return

  for (const su of seedUsers) {
    const userRecord: UserRecord = {
      id: su.id,
      account: su.account,
      nickname: su.nickname,
      avatarId: su.avatarId as AvatarId,
      online: false,
      inGame: false,
      passwordHash: su.passwordHash,
      createdAt: su.createdAt,
    }
    users.set(su.id, userRecord)
    accounts.set(su.account, { userId: su.id })
    upsertUser(su)
  }

  // Seed friendships: u1 is friends with u2,u4,u6,u3,u5
  const u1Friends = ['u2', 'u4', 'u6', 'u3', 'u5']
  for (const fid of u1Friends) {
    addFriendship('u1', fid)
    if (!friendships.has('u1')) friendships.set('u1', new Set())
    friendships.get('u1')!.add(fid)
    if (!friendships.has(fid)) friendships.set(fid, new Set())
    friendships.get(fid)!.add('u1')
  }

  // Seed friend request: u7 → u1
  const u7 = users.get('u7')!
  const fr: FriendRequest = {
    id: generateId('fr'),
    fromUser: toUserProfile(u7),
    toUserId: 'u1',
    createdAt: Date.now() - 3600_000,
    status: 'pending',
  }
  friendRequests.push(fr)
  addFriendRequest({
    id: fr.id,
    fromUserId: 'u7',
    toUserId: 'u1',
    createdAt: fr.createdAt,
    status: 'pending',
  })

  // Seed notifications for u1
  notifications.set('u1', [
    {
      id: generateId('n'),
      type: 'friend-request',
      title: '格蕾丝 想加你为好友',
      body: '格蕾丝 发来了好友申请',
      createdAt: Date.now() - 3600_000,
      read: false,
      data: { requestId: fr.id },
    },
    {
      id: generateId('n'),
      type: 'system',
      title: '欢迎来到桌游会所',
      body: '探索五扇入口，找到属于你的桌游之夜',
      createdAt: Date.now() - 7200_000,
      read: false,
    },
  ])

  flush()
  console.log('[state] Seeded demo data')
}

// Re-export security functions for convenience
export { hashPassword, verifyPassword, generateToken, generateId, flush }
