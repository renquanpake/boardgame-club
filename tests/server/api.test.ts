import { describe, beforeAll, afterAll, it, expect } from 'vitest'
import {
  startTestServer, stopTestServer, apiCall, registerUser, loginUser,
  type TestContext,
} from './helpers.js'

let ctx: TestContext

beforeAll(async () => {
  ctx = await startTestServer(0)
}, 30000)

afterAll(() => {
  stopTestServer()
}, 10000)

describe('认证 API', () => {
  it('注册新用户成功', async () => {
    const { token, user } = await registerUser(ctx.baseUrl, 'testuser1')
    expect(token).toBeTruthy()
    expect(user.id).toBeTruthy()
    expect(user.account).toBe('testuser1')
  })

  it('重复注册同一账号失败', async () => {
    await registerUser(ctx.baseUrl, 'testuser2')
    const res = await apiCall(ctx.baseUrl, 'POST', '/api/auth/signup', {
      account: 'testuser2',
      password: '123456',
      nickname: 'testuser2',
      avatarId: 'cat',
    })
    const data = res.data as { ok: boolean; error?: string }
    expect(data.ok).toBe(false)
    expect(data.error).toBe('account-taken')
  })

  it('登录已注册用户成功', async () => {
    await registerUser(ctx.baseUrl, 'testuser3')
    const { token, user } = await loginUser(ctx.baseUrl, 'testuser3')
    expect(token).toBeTruthy()
    expect(user.account).toBe('testuser3')
  })

  it('错误密码登录失败', async () => {
    await registerUser(ctx.baseUrl, 'testuser4')
    const res = await apiCall(ctx.baseUrl, 'POST', '/api/auth/signin', {
      account: 'testuser4',
      password: 'wrongpassword',
    })
    const data = res.data as { ok: boolean; error?: string }
    expect(data.ok).toBe(false)
  })

  it('无 Token 访问受保护路由返回 401', async () => {
    const res = await apiCall(ctx.baseUrl, 'GET', '/api/social/friends')
    expect(res.status).toBe(401)
  })

  it('无效 Token 访问受保护路由返回 401', async () => {
    const res = await apiCall(ctx.baseUrl, 'GET', '/api/social/friends', undefined, 'invalid_token')
    expect(res.status).toBe(401)
  })

  it('会话检查返回当前用户', async () => {
    const { token, user } = await registerUser(ctx.baseUrl, 'testuser5')
    const res = await apiCall(ctx.baseUrl, 'GET', '/api/auth/session', undefined, token)
    const data = res.data as { id: string; account: string }
    expect(data.id).toBe(user.id)
    expect(data.account).toBe('testuser5')
  })

  it('编辑资料后昵称持久化', async () => {
    const { token, user } = await registerUser(ctx.baseUrl, 'testuser6')
    const res = await apiCall(ctx.baseUrl, 'PUT', '/api/auth/profile', {
      nickname: '新昵称',
      avatarId: 'fox',
    }, token)
    const data = res.data as { ok: boolean; user: { nickname: string } }
    expect(data.ok).toBe(true)
    expect(data.user.nickname).toBe('新昵称')

    // Verify persistence by checking session
    const sessionRes = await apiCall(ctx.baseUrl, 'GET', '/api/auth/session', undefined, token)
    const sessionData = sessionRes.data as { nickname: string }
    expect(sessionData.nickname).toBe('新昵称')
  })

  it('无效昵称被拒绝', async () => {
    const { token } = await registerUser(ctx.baseUrl, 'testuser7')
    const res = await apiCall(ctx.baseUrl, 'PUT', '/api/auth/profile', {
      nickname: 'a',
      avatarId: 'cat',
    }, token)
    const data = res.data as { ok: boolean; error?: string }
    expect(data.ok).toBe(false)
    expect(data.error).toBe('invalid-nickname')
  })
})

describe('好友系统 API', () => {
  it('搜索用户返回结果', async () => {
    const { token } = await registerUser(ctx.baseUrl, 'friend1')
    await registerUser(ctx.baseUrl, 'friend2')
    const res = await apiCall(ctx.baseUrl, 'GET', '/api/social/search?q=friend2', undefined, token)
    const data = res.data as Array<{ user: { account: string }; relationship: string }>
    expect(data.length).toBeGreaterThan(0)
    expect(data.some(r => r.user.account === 'friend2')).toBe(true)
  })

  it('发送好友申请并接受', async () => {
    const a = await registerUser(ctx.baseUrl, 'fa1')
    const b = await registerUser(ctx.baseUrl, 'fb1')

    // a sends friend request to b
    const sendRes = await apiCall(ctx.baseUrl, 'POST', '/api/social/friend-request', {
      userId: b.user.id,
    }, a.token)
    const sendData = sendRes.data as { ok: boolean; request?: { id: string } }
    expect(sendData.ok).toBe(true)
    expect(sendData.request).toBeTruthy()

    // b checks pending requests
    const reqRes = await apiCall(ctx.baseUrl, 'GET', '/api/social/friend-requests', undefined, b.token)
    const reqData = reqRes.data as Array<{ id: string; fromUser: { id: string } }>
    expect(reqData.length).toBeGreaterThan(0)
    const req = reqData.find(r => r.fromUser.id === a.user.id)
    expect(req).toBeTruthy()

    // b accepts
    const acceptRes = await apiCall(ctx.baseUrl, 'POST', `/api/social/friend-request/${req!.id}/accept`, {}, b.token)
    const acceptData = acceptRes.data as { ok: boolean }
    expect(acceptData.ok).toBe(true)

    // Verify friendship
    const friendsRes = await apiCall(ctx.baseUrl, 'GET', '/api/social/friends', undefined, a.token)
    const friends = friendsRes.data as Array<{ id: string }>
    expect(friends.some(f => f.id === b.user.id)).toBe(true)
  })

  it('已是好友不能重复发送申请', async () => {
    const a = await registerUser(ctx.baseUrl, 'fa2')
    const b = await registerUser(ctx.baseUrl, 'fb2')

    // Establish friendship
    const sendRes = await apiCall(ctx.baseUrl, 'POST', '/api/social/friend-request', { userId: b.user.id }, a.token)
    const sendData = sendRes.data as { ok: boolean; request: { id: string } }
    await apiCall(ctx.baseUrl, 'POST', `/api/social/friend-request/${sendData.request.id}/accept`, {}, b.token)

    // Try to send again
    const retryRes = await apiCall(ctx.baseUrl, 'POST', '/api/social/friend-request', { userId: b.user.id }, a.token)
    const retryData = retryRes.data as { ok: boolean; reason?: string }
    expect(retryData.ok).toBe(false)
  })

  it('删除好友', async () => {
    const a = await registerUser(ctx.baseUrl, 'fa3')
    const b = await registerUser(ctx.baseUrl, 'fb3')

    const sendRes = await apiCall(ctx.baseUrl, 'POST', '/api/social/friend-request', { userId: b.user.id }, a.token)
    const sendData = sendRes.data as { ok: boolean; request: { id: string } }
    await apiCall(ctx.baseUrl, 'POST', `/api/social/friend-request/${sendData.request.id}/accept`, {}, b.token)

    // Delete friend
    const delRes = await apiCall(ctx.baseUrl, 'DELETE', `/api/social/friend/${b.user.id}`, undefined, a.token)
    const delData = delRes.data as { ok: boolean }
    expect(delData.ok).toBe(true)

    // Verify no longer friends
    const friendsRes = await apiCall(ctx.baseUrl, 'GET', '/api/social/friends', undefined, a.token)
    const friends = friendsRes.data as Array<{ id: string }>
    expect(friends.some(f => f.id === b.user.id)).toBe(false)
  })
})

describe('房间系统 API', () => {
  it('创建房间成功', async () => {
    const { token, user } = await registerUser(ctx.baseUrl, 'room1')
    const res = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, token)
    const data = res.data as { ok: boolean; room: { id: string; code: string; gameId: string; seats: unknown[]; hostId: string } }
    expect(data.ok).toBe(true)
    expect(data.room.code).toMatch(/^[A-Z0-9]{6}$/)
    expect(data.room.gameId).toBe('uno')
    expect(data.room.hostId).toBe(user.id)
    expect(data.room.seats.length).toBeGreaterThan(0)
  })

  it('通过房间码加入房间', async () => {
    const a = await registerUser(ctx.baseUrl, 'room2a')
    const b = await registerUser(ctx.baseUrl, 'room2b')

    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { code: string } }

    const joinRes = await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)
    const joinData = joinRes.data as { ok: boolean; room: { seats: Array<{ userId: string | null }> } }
    expect(joinData.ok).toBe(true)
    expect(joinData.room.seats.some(s => s.userId === b.user.id)).toBe(true)
  })

  it('房间满时加入失败', async () => {
    const a = await registerUser(ctx.baseUrl, 'room3a')
    const b = await registerUser(ctx.baseUrl, 'room3b')

    // Create a 2-player room (liar has min 2)
    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'liar', maxPlayers: 2 }, a.token)
    const createData = createRes.data as { ok: boolean; room: { code: string } }

    // Fill with b
    await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)

    // c tries to join — should fail
    const c = await registerUser(ctx.baseUrl, 'room3c')
    const joinRes = await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, c.token)
    const joinData = joinRes.data as { ok: boolean; error?: string }
    expect(joinData.ok).toBe(false)
    expect(joinData.error).toBe('room-full')
  })

  it('房主可以踢人', async () => {
    const a = await registerUser(ctx.baseUrl, 'room4a')
    const b = await registerUser(ctx.baseUrl, 'room4b')

    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }

    await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)

    // a kicks b
    const kickRes = await apiCall(ctx.baseUrl, 'POST', `/api/room/${createData.room.id}/kick`, { userId: b.user.id }, a.token)
    const kickData = kickRes.data as { ok: boolean; room: { seats: Array<{ userId: string | null }> } }
    expect(kickData.ok).toBe(true)
    expect(kickData.room.seats.some(s => s.userId === b.user.id)).toBe(false)

    // b tries to rejoin — should be blocked
    const rejoinRes = await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)
    const rejoinData = rejoinRes.data as { ok: boolean; error?: string }
    expect(rejoinData.ok).toBe(false)
    expect(rejoinData.error).toBe('room-kicked')
  })

  it('非房主不能踢人', async () => {
    const a = await registerUser(ctx.baseUrl, 'room5a')
    const b = await registerUser(ctx.baseUrl, 'room5b')

    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }

    await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)

    // b tries to kick a
    const kickRes = await apiCall(ctx.baseUrl, 'POST', `/api/room/${createData.room.id}/kick`, { userId: a.user.id }, b.token)
    const kickData = kickRes.data as { ok: boolean; reason?: string }
    expect(kickData.ok).toBe(false)
    expect(kickData.reason).toContain('房主')
  })

  it('房主退出后房主移交', async () => {
    const a = await registerUser(ctx.baseUrl, 'room6a')
    const b = await registerUser(ctx.baseUrl, 'room6b')

    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }

    await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)

    // a leaves
    await apiCall(ctx.baseUrl, 'POST', `/api/room/${createData.room.id}/leave`, {}, a.token)

    // Check room — b should be new host
    const roomRes = await apiCall(ctx.baseUrl, 'GET', `/api/room/${createData.room.id}`, undefined, b.token)
    const room = roomRes.data as { hostId: string; seats: Array<{ userId: string | null; isHost: boolean }> }
    expect(room.hostId).toBe(b.user.id)
    expect(room.seats.find(s => s.userId === b.user.id)?.isHost).toBe(true)
  })

  it('准备/取消准备', async () => {
    const a = await registerUser(ctx.baseUrl, 'room7a')
    const b = await registerUser(ctx.baseUrl, 'room7b')

    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }

    await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)

    // b toggles ready
    const readyRes = await apiCall(ctx.baseUrl, 'POST', `/api/room/${createData.room.id}/ready`, {}, b.token)
    const readyData = readyRes.data as { ok: boolean; room: { seats: Array<{ userId: string | null; isReady: boolean }> } }
    expect(readyData.ok).toBe(true)
    expect(readyData.room.seats.find(s => s.userId === b.user.id)?.isReady).toBe(true)

    // b toggles unready
    const unreadyRes = await apiCall(ctx.baseUrl, 'POST', `/api/room/${createData.room.id}/ready`, {}, b.token)
    const unreadyData = unreadyRes.data as { ok: boolean; room: { seats: Array<{ userId: string | null; isReady: boolean }> } }
    expect(unreadyData.ok).toBe(true)
    expect(unreadyData.room.seats.find(s => s.userId === b.user.id)?.isReady).toBe(false)
  })

  it('添加和移除机器人', async () => {
    const a = await registerUser(ctx.baseUrl, 'room8a')

    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'liar', maxPlayers: 2 }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; seats: Array<{ userId: string | null; isBot: boolean }> } }

    // Fill bots
    const fillRes = await apiCall(ctx.baseUrl, 'POST', `/api/room/${createData.room.id}/fill-bots`, {}, a.token)
    const fillData = fillRes.data as { ok: boolean; room: { seats: Array<{ userId: string | null; isBot: boolean }> } }
    expect(fillData.ok).toBe(true)
    expect(fillData.room.seats.filter(s => s.isBot).length).toBe(1)

    // Remove bot
    const botId = fillData.room.seats.find(s => s.isBot)?.userId
    const removeRes = await apiCall(ctx.baseUrl, 'DELETE', `/api/room/${createData.room.id}/bots/${botId}`, undefined, a.token)
    const removeData = removeRes.data as { ok: boolean; room: { seats: Array<{ userId: string | null; isBot: boolean }> } }
    expect(removeData.ok).toBe(true)
    expect(removeData.room.seats.filter(s => s.isBot).length).toBe(0)
  })

  it('并发最后一席加入', async () => {
    const a = await registerUser(ctx.baseUrl, 'concurrent_a')
    const b = await registerUser(ctx.baseUrl, 'concurrent_b')
    const c = await registerUser(ctx.baseUrl, 'concurrent_c')

    // Create a 3-player room
    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'liar', maxPlayers: 3 }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }

    // b and c try to join concurrently
    const [joinB, joinC] = await Promise.all([
      apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token),
      apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, c.token),
    ])

    const joinBData = joinB.data as { ok: boolean }
    const joinCData = joinC.data as { ok: boolean }

    // At least one should succeed; the last seat should be taken
    expect(joinBData.ok || joinCData.ok).toBe(true)

    // Check room to verify exactly 3 players
    const roomRes = await apiCall(ctx.baseUrl, 'GET', `/api/room/${createData.room.id}`, undefined, a.token)
    const room = roomRes.data as { seats: Array<{ userId: string | null }> }
    const occupied = room.seats.filter(s => s.userId !== null).length
    expect(occupied).toBe(3)
  })
})

describe('持久化恢复', () => {
  it('服务器重启后用户数据保留', async () => {
    // Register a user on the current server
    const { user, token } = await registerUser(ctx.baseUrl, 'persist1')
    expect(token).toBeTruthy()

    // Verify session works
    const sessionRes = await apiCall(ctx.baseUrl, 'GET', '/api/auth/session', undefined, token)
    const sessionData = sessionRes.data as { id: string }
    expect(sessionData.id).toBe(user.id)

    // Wait for debounced persistence write to complete (500ms debounce + margin)
    await new Promise(r => setTimeout(r, 1500))

    // Save the data directory for reuse
    const savedDataDir = ctx.dataDir

    // Stop and restart server — reuse SAME data dir for persistence test
    stopTestServer()
    await new Promise(r => setTimeout(r, 4000))

    // Restart with the same data directory to verify persistence
    ctx = await startTestServer(0, savedDataDir)

    // The restarted server should have loaded persisted user data from disk
    const { user: persistedUser } = await loginUser(ctx.baseUrl, 'persist1')
    expect(persistedUser).toBeTruthy()
    expect(persistedUser.account).toBe('persist1')
  })
})
