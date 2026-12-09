// Domain types for the board game club frontend
// These are semantic types, not API DTOs

export type AvatarId = 'cat' | 'fox' | 'owl' | 'bear' | 'rabbit' | 'panda' | 'tiger' | 'penguin'

export interface UserProfile {
  id: string
  account: string
  nickname: string
  avatarId: AvatarId
  online: boolean
  inGame: boolean
}

export type FriendStatus = 'online' | 'in-game' | 'offline'

export interface Friend extends UserProfile {
  status: FriendStatus
  remark?: string
  mutualFriends?: number
}

export type RelationshipStatus =
  | 'stranger'
  | 'request-sent'
  | 'request-received'
  | 'friend'
  | 'blocked'

export interface SearchResult {
  user: UserProfile
  relationship: RelationshipStatus
  mutualFriends: number
}

export interface FriendRequest {
  id: string
  fromUser: UserProfile
  toUserId: string
  createdAt: number
  status: 'pending' | 'accepted' | 'rejected'
}

export type GameId = 'dou' | 'uno' | 'avalon' | 'spy' | 'liar'

export type RoomStatus = 'waiting' | 'playing' | 'finished'

export interface Seat {
  index: number
  userId: string | null
  nickname: string | null
  avatarId: AvatarId | null
  isHost: boolean
  isReady: boolean
  isBot: boolean
}

export interface Room {
  id: string
  code: string
  gameId: GameId
  hostId: string
  seats: Seat[]
  maxPlayers: number
  status: RoomStatus
  isPublic: boolean
  createdAt: number
  settings: Record<string, unknown>
  sessionId?: string | null
  eventSeq?: number
}

export interface Invite {
  id: string
  roomId: string
  roomCode: string
  gameId: GameId
  fromUser: UserProfile
  toUserId: string
  createdAt: number
  expiresAt: number
}

export interface Notification {
  id: string
  type: 'friend-request' | 'invite' | 'system'
  title: string
  body: string
  createdAt: number
  read: boolean
  data?: Record<string, unknown>
}

export type AuthError =
  | 'empty-fields'
  | 'account-not-found'
  | 'password-wrong'
  | 'account-taken'
  | 'network-delay'
  | 'password-mismatch'
  | 'invalid-account'
  | 'weak-password'
  | 'invalid-nickname'

export type RoomJoinError =
  | 'invalid-code'
  | 'room-not-found'
  | 'room-full'
  | 'room-playing'
  | 'room-kicked'
  | 'version-mismatch'

export type Scenario =
  | 'normal'
  | 'password-error'
  | 'account-not-found'
  | 'register-conflict'
  | 'search-empty'
  | 'invite-rejected'
  | 'room-full'
  | 'network-slow'

export type RealtimeStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'

export type GameState = Record<string, unknown>

export interface GameStartResult {
  ok: true
  sessionId: string
  gameState: GameState
}
export interface GameActionResult {
  ok: true
  state: GameState
}
