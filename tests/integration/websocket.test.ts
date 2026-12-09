import { describe, beforeAll, afterAll, it, expect } from 'vitest'
import WebSocket from 'ws'
import {
  startTestServer, stopTestServer, apiCall, registerUser,
  type TestContext,
} from '../server/helpers.js'

let ctx: TestContext
const messageQueues = new WeakMap<WebSocket, Array<{ event?: string; [key: string]: unknown }>>()

beforeAll(async () => {
  ctx = await startTestServer(0)
}, 30000)

afterAll(() => {
  stopTestServer()
}, 10000)

/** Connect a WebSocket client */
function connectWs(port: number, token: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${port}/ws?token=${token}`)
    const queue: Array<{ event?: string; [key: string]: unknown }> = []
    messageQueues.set(ws, queue)
    ws.on('message', (data: Buffer) => {
      try { queue.push(JSON.parse(data.toString())) } catch { /* ignore */ }
    })
    ws.on('open', () => resolve(ws))
    ws.on('error', reject)
    setTimeout(() => reject(new Error('WS connection timeout')), 5000)
  })
}

/** Wait for a specific event on a WebSocket */
function waitForEvent(ws: WebSocket, eventName: string, timeoutMs = 5000): Promise<any> {
  const takeQueuedEvent = () => {
    const queue = messageQueues.get(ws) ?? []
    const index = queue.findIndex((message) => message.event === eventName)
    return index >= 0 ? queue.splice(index, 1)[0] : undefined
  }
  const queued = takeQueuedEvent()
  if (queued) return Promise.resolve(queued)

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      ws.removeListener('message', onMessage)
      reject(new Error(`等待事件 ${eventName} 超时 (${timeoutMs}ms)`))
    }, timeoutMs)

    const onMessage = () => {
      const message = takeQueuedEvent()
      if (!message) return
      clearTimeout(timeout)
      ws.removeListener('message', onMessage)
      resolve(message)
    }
    ws.on('message', onMessage)
    onMessage()
  })
}

describe('WebSocket 基础', () => {
  it('有效 Token 连接成功并收到 connected 事件', async () => {
    const { token, user } = await registerUser(ctx.baseUrl, 'ws1')
    const ws = await connectWs(ctx.port, token)
    const msg = await waitForEvent(ws, 'connected')
    expect(msg.userId).toBe(user.id)
    ws.close()
  })

  it('无效 Token 连接被拒绝', async () => {
    await new Promise<void>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${ctx.port}/ws?token=invalid`)
      ws.on('close', (code) => {
        expect(code).toBe(4002)
        resolve()
      })
      ws.on('error', () => { /* ignore */ })
    })
  })

  it('无 Token 连接被拒绝', async () => {
    await new Promise<void>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${ctx.port}/ws`)
      ws.on('close', (code) => {
        expect(code).toBe(4001)
        resolve()
      })
      ws.on('error', () => { /* ignore */ })
    })
  })

  it('Ping/Pong 心跳', async () => {
    const { token } = await registerUser(ctx.baseUrl, 'ws2')
    const ws = await connectWs(ctx.port, token)
    // Drain connected event
    await waitForEvent(ws, 'connected')

    ws.send(JSON.stringify({ type: 'ping' }))
    const msg = await waitForEvent(ws, 'pong')
    expect(msg.event).toBe('pong')
    ws.close()
  })
})

describe('WebSocket 房间广播', () => {
  it('两客户端收到房间更新事件', async () => {
    const a = await registerUser(ctx.baseUrl, 'ws3a')
    const b = await registerUser(ctx.baseUrl, 'ws3b')

    const wsA = await connectWs(ctx.port, a.token)
    const wsB = await connectWs(ctx.port, b.token)
    await waitForEvent(wsA, 'connected')
    await waitForEvent(wsB, 'connected')

    // a creates a room
    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }

    // Register listeners before the action that broadcasts.
    const roomUpdateA = waitForEvent(wsA, 'room:updated')
    const roomUpdateB = waitForEvent(wsB, 'room:updated')

    // b joins via code
    const joinRes = await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)
    expect((joinRes.data as { ok: boolean }).ok).toBe(true)

    // Both should receive room:updated events
    const [msgA, msgB] = await Promise.all([roomUpdateA, roomUpdateB])

    const roomA = msgA.data
    const roomB = msgB.data
    expect(roomA.id).toBe(createData.room.id)
    expect(roomB.id).toBe(createData.room.id)

    // Both should see both players in the room
    const seatsA = roomA.seats as Array<{ userId: string | null }>
    const seatsB = roomB.seats as Array<{ userId: string | null }>
    expect(seatsA.some(s => s.userId === b.user.id)).toBe(true)
    expect(seatsB.some(s => s.userId === b.user.id)).toBe(true)

    wsA.close()
    wsB.close()
  })

  it('动作同步：准备状态变化广播', async () => {
    const a = await registerUser(ctx.baseUrl, 'ws4a')
    const b = await registerUser(ctx.baseUrl, 'ws4b')

    const wsA = await connectWs(ctx.port, a.token)
    const wsB = await connectWs(ctx.port, b.token)
    await waitForEvent(wsA, 'connected')
    await waitForEvent(wsB, 'connected')

    // Create room and have b join
    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }
    const joinedA = waitForEvent(wsA, 'room:updated')
    const joinedB = waitForEvent(wsB, 'room:updated')
    await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)

    // Drain room:updated from join
    await Promise.all([joinedA, joinedB])

    // b toggles ready — both should receive room:updated
    const readyUpdateA = waitForEvent(wsA, 'room:updated')
    const readyUpdateB = waitForEvent(wsB, 'room:updated')
    await apiCall(ctx.baseUrl, 'POST', `/api/room/${createData.room.id}/ready`, {}, b.token)

    const [readyA, readyB] = await Promise.all([readyUpdateA, readyUpdateB])

    const seatsA = readyA.data.seats as Array<{ userId: string | null; isReady: boolean }>
    const seatsB = readyB.data.seats as Array<{ userId: string | null; isReady: boolean }>

    const bSeatA = seatsA.find(s => s.userId === b.user.id)
    const bSeatB = seatsB.find(s => s.userId === b.user.id)
    expect(bSeatA?.isReady).toBe(true)
    expect(bSeatB?.isReady).toBe(true)

    wsA.close()
    wsB.close()
  })
})

describe('WebSocket 重连与快照恢复', () => {
  it('断线重连后收到房间快照', async () => {
    const a = await registerUser(ctx.baseUrl, 'ws5a')
    const b = await registerUser(ctx.baseUrl, 'ws5b')

    // Create room and have both join
    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }
    await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)

    // a connects
    const wsA1 = await connectWs(ctx.port, a.token)
    await waitForEvent(wsA1, 'connected')
    await waitForEvent(wsA1, 'room:updated')

    // a disconnects
    wsA1.close()
    await new Promise(r => setTimeout(r, 500))

    // a reconnects — should receive room:updated with current room state
    const wsA2 = await connectWs(ctx.port, a.token)
    await waitForEvent(wsA2, 'connected')
    const roomMsg = await waitForEvent(wsA2, 'room:updated')

    const room = roomMsg.data
    expect(room.id).toBe(createData.room.id)
    // Both players should still be in the room
    const seats = room.seats as Array<{ userId: string | null }>
    expect(seats.some(s => s.userId === a.user.id)).toBe(true)
    expect(seats.some(s => s.userId === b.user.id)).toBe(true)

    wsA2.close()
  })

  it('restore-room 消息返回当前房间状态', async () => {
    const a = await registerUser(ctx.baseUrl, 'ws6a')

    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string } }

    const wsA = await connectWs(ctx.port, a.token)
    await waitForEvent(wsA, 'connected')
    // Drain initial room:updated
    await waitForEvent(wsA, 'room:updated')

    // Request restore
    const restoredRoom = waitForEvent(wsA, 'room:updated')
    wsA.send(JSON.stringify({ type: 'restore-room', roomId: createData.room.id }))
    const msg = await restoredRoom
    expect(msg.data.id).toBe(createData.room.id)

    wsA.close()
  })

  it('快捷短语广播到同房间成员', async () => {
    const a = await registerUser(ctx.baseUrl, 'ws7a')
    const b = await registerUser(ctx.baseUrl, 'ws7b')

    const wsA = await connectWs(ctx.port, a.token)
    const wsB = await connectWs(ctx.port, b.token)
    await waitForEvent(wsA, 'connected')
    await waitForEvent(wsB, 'connected')

    // a creates room, b joins
    const createRes = await apiCall(ctx.baseUrl, 'POST', '/api/room', { gameId: 'uno' }, a.token)
    const createData = createRes.data as { ok: boolean; room: { id: string; code: string } }
    const joinedA = waitForEvent(wsA, 'room:updated')
    const joinedB = waitForEvent(wsB, 'room:updated')
    await apiCall(ctx.baseUrl, 'POST', '/api/room/join', { code: createData.room.code }, b.token)

    // Drain initial room updates
    await Promise.all([joinedA, joinedB])

    // a sends valid quick phrase
    const phraseEvent = waitForEvent(wsB, 'quick-phrase')
    wsA.send(JSON.stringify({
      type: 'quick-phrase',
      roomId: createData.room.id,
      phrase: '好牌！',
      emoji: '👍',
    }))

    // b should receive quick-phrase event with server-assigned identity
    const phraseMsg = await phraseEvent
    expect(phraseMsg.data.roomId).toBe(createData.room.id)
    expect(phraseMsg.data.userId).toBe(a.user.id)
    expect(phraseMsg.data.phrase).toBe('好牌！')
    expect(phraseMsg.data.emoji).toBe('👍')
    expect(phraseMsg.data.nickname).toBe(a.user.nickname)
    expect(typeof phraseMsg.data.timestamp).toBe('number')

    // a sends invalid free-text phrase — should be rejected
    const noFreeText = new Promise<boolean>((resolve) => {
      const handler = (data: Buffer) => {
        try {
          const msg = JSON.parse(data.toString())
          if (msg.event === 'quick-phrase') {
            wsB.removeListener('message', handler)
            resolve(false)
          }
        } catch { /* ignore */ }
      }
      wsB.on('message', handler)
      setTimeout(() => {
        wsB.removeListener('message', handler)
        resolve(true)
      }, 1000)
    })
    wsA.send(JSON.stringify({
      type: 'quick-phrase',
      roomId: createData.room.id,
      phrase: '自由聊天文本',
      emoji: '👍',
    }))
    const unexpected = await noFreeText
    expect(unexpected).toBe(true)

    // a sends cross-room phrase — should be ignored
    wsA.send(JSON.stringify({
      type: 'quick-phrase',
      roomId: 'nonexistent-room',
      phrase: '好牌！',
      emoji: '👍',
    }))

    await new Promise(r => setTimeout(r, 500))

    // a sends duplicate within 2s — should be rate-limited
    const noRateLimitedDuplicate = new Promise<boolean>((resolve) => {
      const handler = (data: Buffer) => {
        try {
          const msg = JSON.parse(data.toString())
          if (msg.event === 'quick-phrase') {
            wsB.removeListener('message', handler)
            resolve(false)
          }
        } catch { /* ignore */ }
      }
      wsB.on('message', handler)
      setTimeout(() => {
        wsB.removeListener('message', handler)
        resolve(true)
      }, 1000)
    })
    wsA.send(JSON.stringify({
      type: 'quick-phrase',
      roomId: createData.room.id,
      phrase: '好牌！',
      emoji: '👍',
    }))
    const rateLimited = await noRateLimitedDuplicate
    expect(rateLimited).toBe(true)

    wsA.close()
    wsB.close()
  })
})
