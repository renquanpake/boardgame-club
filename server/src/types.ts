// Shared types — kept in sync with frontend src/game-runtime/types.ts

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

// Game session types
export interface GameAction {
  userId: string
  action: string
  payload: Record<string, unknown>
  timestamp: number
}

export interface GameSession {
  id: string
  roomId: string
  gameId: GameId
  players: string[]
  status: 'playing' | 'finished'
  winners: string[]
  createdAt: number
  actions: GameAction[]
}

// Per-user filtered game state returned to frontend
export type GameState = Record<string, unknown>
