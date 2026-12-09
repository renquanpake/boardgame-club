import type { UserProfile, Friend, FriendRequest, Notification } from './types'

// Deterministic mock data — reproducible across sessions
// Pages never read these directly; the mock adapter exposes them via semantic ports.

export const fixtureUsers: UserProfile[] = [
  { id: 'u1', account: 'alice', nickname: '爱丽丝', avatarId: 'cat', online: true, inGame: false },
  { id: 'u2', account: 'bob', nickname: '鲍勃', avatarId: 'fox', online: true, inGame: true },
  { id: 'u3', account: 'charlie', nickname: '查理', avatarId: 'owl', online: false, inGame: false },
  { id: 'u4', account: 'diana', nickname: '戴安娜', avatarId: 'bear', online: true, inGame: false },
  { id: 'u5', account: 'eve', nickname: '伊芙', avatarId: 'rabbit', online: false, inGame: false },
  { id: 'u6', account: 'frank', nickname: '弗兰克', avatarId: 'panda', online: true, inGame: false },
  { id: 'u7', account: 'grace', nickname: '格蕾丝', avatarId: 'tiger', online: true, inGame: false },
  { id: 'u8', account: 'henry', nickname: '亨利', avatarId: 'penguin', online: false, inGame: false },
]

// Pre-seeded account for easy login
export const seedAccounts = [
  { account: 'alice', password: '123456', userId: 'u1' },
  { account: 'bob', password: '123456', userId: 'u2' },
  { account: 'demo', password: 'demo123', userId: 'u1' },
]

export const fixtureFriends: Friend[] = [
  { ...fixtureUsers[1], status: 'in-game', mutualFriends: 2 },
  { ...fixtureUsers[3], status: 'online', mutualFriends: 1 },
  { ...fixtureUsers[5], status: 'online', mutualFriends: 0 },
  { ...fixtureUsers[2], status: 'offline', mutualFriends: 3 },
  { ...fixtureUsers[4], status: 'offline', mutualFriends: 0 },
]

export const fixtureFriendRequests: FriendRequest[] = [
  {
    id: 'fr1',
    fromUser: fixtureUsers[6],
    toUserId: 'u1',
    createdAt: Date.now() - 3600_000,
    status: 'pending',
  },
]

export const fixtureNotifications: Notification[] = [
  {
    id: 'n1',
    type: 'friend-request',
    title: '格蕾丝 想加你为好友',
    body: '格蕾丝 发来了好友申请',
    createdAt: Date.now() - 3600_000,
    read: false,
    data: { requestId: 'fr1' },
  },
  {
    id: 'n2',
    type: 'system',
    title: '欢迎来到桌游会所',
    body: '探索五扇入口，找到属于你的桌游之夜',
    createdAt: Date.now() - 7200_000,
    read: false,
  },
]

// Room code charset: exclude 0/O, 1/I/L
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function generateRoomCode(seed?: number): string {
  let code = ''
  let s = seed ?? Date.now()
  for (let i = 0; i < 6; i++) {
    s = (s * 9301 + 49297) % 233280
    const idx = Math.floor((s / 233280) * CODE_CHARS.length)
    code += CODE_CHARS[idx]
  }
  return code
}
