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
  GameState,
  GameStartResult,
  GameActionResult,
} from './types'

// Semantic ports — the frontend's contract with data layer
// Pages and components use these; they never touch fixtures or HTTP directly.

export interface AuthPort {
  signIn(account: string, password: string): Promise<{ ok: true; user: UserProfile } | { ok: false; error: AuthError }>
  signUp(account: string, nickname: string, password: string, avatarId: AvatarId): Promise<{ ok: true; user: UserProfile } | { ok: false; error: AuthError }>
  signOut(): Promise<void>
  restoreSession(): Promise<UserProfile | null>
  updateProfile(nickname: string, avatarId: AvatarId): Promise<{ ok: true; user: UserProfile } | { ok: false; error: AuthError }>
}

export interface SocialPort {
  searchUsers(query: string): Promise<SearchResult[]>
  sendFriendRequest(userId: string): Promise<{ ok: true; request: FriendRequest } | { ok: false; reason: string }>
  acceptFriendRequest(requestId: string): Promise<{ ok: true } | { ok: false; reason: string }>
  rejectFriendRequest(requestId: string): Promise<{ ok: true } | { ok: false; reason: string }>
  removeFriend(friendId: string): Promise<{ ok: true } | { ok: false; reason: string }>
  getFriends(): Promise<Friend[]>
  getFriendRequests(): Promise<FriendRequest[]>
  getNotifications(): Promise<Notification[]>
  markNotificationRead(id: string): Promise<void>
}

export interface RoomPort {
  createRoom(gameId: GameId, maxPlayers?: number): Promise<{ ok: true; room: Room } | { ok: false; reason: string }>
  joinRoom(code: string): Promise<{ ok: true; room: Room } | { ok: false; error: RoomJoinError }>
  getRoom(roomId: string): Promise<Room | null>
  leaveRoom(roomId: string): Promise<{ ok: true } | { ok: false; reason: string }>
  toggleReady(roomId: string): Promise<{ ok: true; room: Room } | { ok: false; reason: string }>
  inviteFriends(roomId: string, friendIds: string[]): Promise<{ ok: true; invites: Invite[] } | { ok: false; reason: string }>
  kickPlayer(roomId: string, userId: string): Promise<{ ok: true; room: Room } | { ok: false; reason: string }>
  transferHost(roomId: string, userId: string): Promise<{ ok: true; room: Room } | { ok: false; reason: string }>
  updateSettings(roomId: string, settings: Record<string, unknown>): Promise<{ ok: true; room: Room } | { ok: false; reason: string }>
  fillBots(roomId: string): Promise<{ ok: true; room: Room } | { ok: false; reason: string }>
  removeBot(roomId: string, botId: string): Promise<{ ok: true; room: Room } | { ok: false; reason: string }>
  resetRoom(roomId: string): Promise<{ ok: true; room: Room } | { ok: false; reason: string }>
}

export interface ScenarioPort {
  getScenario(): Scenario
  setScenario(s: Scenario): void
}

export interface GamePort {
  startGame(roomId: string): Promise<GameStartResult | { ok: false; reason: string }>
  getGameState(sessionId: string): Promise<{ ok: true; state: GameState } | { ok: false; reason: string }>
  submitAction(sessionId: string, action: string, payload: Record<string, unknown>): Promise<GameActionResult | { ok: false; error: string }>
  leaveGame(sessionId: string): Promise<{ ok: true } | { ok: false; reason: string }>
}

export type AppPorts = {
  auth: AuthPort
  social: SocialPort
  room: RoomPort
  scenario: ScenarioPort
  game: GamePort
}
