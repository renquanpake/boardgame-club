import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Data directory — can be overridden by BGC_DATA_DIR env var for test isolation
const DATA_DIR = process.env.BGC_DATA_DIR ?? path.join(__dirname, '..', '..', 'data')

export interface PersistedUser {
  id: string
  account: string
  nickname: string
  avatarId: string
  passwordHash: string
  createdAt: number
}

export interface PersistedFriendship {
  userId: string
  friendId: string
}

export interface PersistedFriendRequest {
  id: string
  fromUserId: string
  toUserId: string
  createdAt: number
  status: 'pending' | 'accepted' | 'rejected'
}

export interface PersistedRoom {
  id: string
  code: string
  gameId: string
  hostId: string
  seats: Array<{
    index: number
    userId: string | null
    nickname: string | null
    avatarId: string | null
    isHost: boolean
    isReady: boolean
    isBot: boolean
  }>
  maxPlayers: number
  status: string
  isPublic: boolean
  createdAt: number
  settings: Record<string, unknown>
  sessionId?: string | null
}

export interface PersistedGameSession {
  id: string
  roomId: string
  gameId: string
  players: string[]
  status: string
  winners: string[]
  createdAt: number
  actions: Array<{ userId: string; action: string; payload: Record<string, unknown>; timestamp: number }>
  engineSnapshot?: string
}

interface PersistenceData {
  users: PersistedUser[]
  friendships: PersistedFriendship[]
  friendRequests: PersistedFriendRequest[]
  rooms: PersistedRoom[]
  gameSessions: PersistedGameSession[]
}

const DATA_FILE = path.join(DATA_DIR, 'state.json')

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
}

function loadData(): PersistenceData {
  ensureDataDir()
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8')
    return JSON.parse(raw) as PersistenceData
  } catch {
    return { users: [], friendships: [], friendRequests: [], rooms: [], gameSessions: [] }
  }
}

let writeTimer: NodeJS.Timeout | null = null
let pendingData: PersistenceData | null = null

function scheduleWrite(data: PersistenceData) {
  pendingData = data
  // In test mode, write immediately to avoid race conditions with server shutdown
  if (process.env.BGC_TEST_MODE === 'true') {
    if (writeTimer) {
      clearTimeout(writeTimer)
      writeTimer = null
    }
    doWrite(pendingData)
    pendingData = null
    return
  }
  if (writeTimer) return
  writeTimer = setTimeout(() => {
    writeTimer = null
    if (pendingData) {
      doWrite(pendingData)
    }
  }, 500) // debounce writes by 500ms
}

function doWrite(data: PersistenceData) {
  ensureDataDir()
  // Atomic write: write to temp file, then rename
  const tmpFile = DATA_FILE + '.tmp'
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8')
  fs.renameSync(tmpFile, DATA_FILE)
}

export function flush() {
  if (writeTimer) {
    clearTimeout(writeTimer)
    writeTimer = null
  }
  if (pendingData) {
    doWrite(pendingData)
    pendingData = null
  }
}

// ---------- User persistence ----------

export function loadUsers(): PersistedUser[] {
  return loadData().users
}

export function saveUsers(users: PersistedUser[]) {
  const data = loadData()
  data.users = users
  scheduleWrite(data)
}

export function upsertUser(user: PersistedUser) {
  const data = loadData()
  const idx = data.users.findIndex(u => u.id === user.id)
  if (idx >= 0) data.users[idx] = user
  else data.users.push(user)
  scheduleWrite(data)
}

// ---------- Friendship persistence ----------

export function loadFriendships(): PersistedFriendship[] {
  return loadData().friendships
}

export function saveFriendships(friendships: PersistedFriendship[]) {
  const data = loadData()
  data.friendships = friendships
  scheduleWrite(data)
}

export function addFriendship(userId: string, friendId: string) {
  const data = loadData()
  const exists = data.friendships.some(f =>
    (f.userId === userId && f.friendId === friendId) ||
    (f.userId === friendId && f.friendId === userId)
  )
  if (!exists) {
    data.friendships.push({ userId, friendId })
    data.friendships.push({ userId: friendId, friendId: userId })
    scheduleWrite(data)
  }
}

export function removeFriendship(userId: string, friendId: string) {
  const data = loadData()
  data.friendships = data.friendships.filter(f =>
    !((f.userId === userId && f.friendId === friendId) ||
      (f.userId === friendId && f.friendId === userId))
  )
  scheduleWrite(data)
}

// ---------- Friend requests persistence ----------

export function loadFriendRequests(): PersistedFriendRequest[] {
  return loadData().friendRequests
}

export function saveFriendRequests(requests: PersistedFriendRequest[]) {
  const data = loadData()
  data.friendRequests = requests
  scheduleWrite(data)
}

export function addFriendRequest(req: PersistedFriendRequest) {
  const data = loadData()
  data.friendRequests.push(req)
  scheduleWrite(data)
}

export function updateFriendRequest(id: string, status: 'accepted' | 'rejected') {
  const data = loadData()
  const req = data.friendRequests.find(r => r.id === id)
  if (req) {
    req.status = status
    scheduleWrite(data)
  }
}

// ---------- Room persistence ----------

export function loadRooms(): PersistedRoom[] {
  return loadData().rooms
}

export function saveRooms(rooms: PersistedRoom[]) {
  const data = loadData()
  data.rooms = rooms
  scheduleWrite(data)
}

export function upsertRoom(room: PersistedRoom) {
  const data = loadData()
  const idx = data.rooms.findIndex(r => r.id === room.id)
  if (idx >= 0) data.rooms[idx] = room
  else data.rooms.push(room)
  scheduleWrite(data)
}

export function deleteRoom(roomId: string) {
  const data = loadData()
  data.rooms = data.rooms.filter(r => r.id !== roomId)
  scheduleWrite(data)
}

// ---------- Game session persistence ----------

export function loadGameSessions(): PersistedGameSession[] {
  return loadData().gameSessions
}

export function saveGameSessions(sessions: PersistedGameSession[]) {
  const data = loadData()
  data.gameSessions = sessions
  scheduleWrite(data)
}

export function upsertGameSession(session: PersistedGameSession) {
  const data = loadData()
  const idx = data.gameSessions.findIndex(s => s.id === session.id)
  if (idx >= 0) data.gameSessions[idx] = session
  else data.gameSessions.push(session)
  scheduleWrite(data)
}

export function deleteGameSession(sessionId: string) {
  const data = loadData()
  data.gameSessions = data.gameSessions.filter(s => s.id !== sessionId)
  scheduleWrite(data)
}

// ---------- Reset (for testing) ----------

export function resetPersistence() {
  ensureDataDir()
  fs.writeFileSync(DATA_FILE, JSON.stringify({
    users: [], friendships: [], friendRequests: [], rooms: [], gameSessions: []
  }, null, 2), 'utf-8')
  pendingData = null
  if (writeTimer) {
    clearTimeout(writeTimer)
    writeTimer = null
  }
}

export function getDataDir(): string {
  return DATA_DIR
}
