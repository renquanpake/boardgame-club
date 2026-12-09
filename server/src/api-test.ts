// HTTP API smoke test — tests the full REST API flow
// Run: npx tsx src/api-test.ts (server must be running on port 3001)

const API = 'http://localhost:3001'

let passed = 0
let failed = 0

function assert(condition: boolean, msg: string) {
  if (condition) {
    console.log(`  ✓ ${msg}`)
    passed++
  } else {
    console.log(`  ✗ ${msg}`)
    failed++
  }
}

async function api(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> ?? {}),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const resp = await fetch(`${API}${path}`, { ...options, headers })
  const text = await resp.text()
  return text ? JSON.parse(text) : null
}

async function main() {
  console.log('=== HTTP API Smoke Test ===\n')

  // Auth
  console.log('--- Auth ---')
  const signin = await api('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify({ account: 'demo', password: 'demo123' }),
  })
  assert(signin.ok, 'signin with demo account')
  assert(signin.user.account === 'alice', 'user is alice')
  const token = signin.token

  const session = await api('/api/auth/session', {}, token)
  assert(session !== null, 'restore session')
  assert(session.id === 'u1', 'session user is u1')

  // Social
  console.log('\n--- Social ---')
  const friends = await api('/api/social/friends', {}, token)
  assert(Array.isArray(friends), 'get friends')
  assert(friends.length > 0, 'has seeded friends')

  const frReqs = await api('/api/social/friend-requests', {}, token)
  assert(Array.isArray(frReqs), 'get friend requests')
  assert(frReqs.length > 0, 'has pending friend request')

  const notifications = await api('/api/social/notifications', {}, token)
  assert(Array.isArray(notifications), 'get notifications')

  const search = await api('/api/social/search?q=grace', {}, token)
  assert(Array.isArray(search), 'search users')
  assert(search.length > 0, 'found grace')

  // Room
  console.log('\n--- Room ---')
  const createRoom = await api('/api/room', {
    method: 'POST',
    body: JSON.stringify({ gameId: 'dou' }),
  }, token)
  assert(createRoom.ok, 'create dou room')
  assert(createRoom.room.code.length === 6, 'room code is 6 chars')
  assert(createRoom.room.code.match(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/), 'room code charset correct')
  assert(createRoom.room.maxPlayers === 3, 'dou max players is 3')
  assert(createRoom.room.seats[0].userId === 'u1', 'host in seat 0')
  assert(createRoom.room.seats[0].isHost === true, 'seat 0 is host')
  assert(createRoom.room.seats[0].isReady === true, 'host is ready')
  const roomId = createRoom.room.id
  const roomCode = createRoom.room.code

  const getRoom = await api(`/api/room/${roomId}`, {}, token)
  assert(getRoom !== null, 'get room by id')

  // Join with second user
  const signin2 = await api('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify({ account: 'bob', password: '123456' }),
  })
  assert(signin2.ok, 'signin as bob')
  const token2 = signin2.token

  const join = await api('/api/room/join', {
    method: 'POST',
    body: JSON.stringify({ code: roomCode }),
  }, token2)
  assert(join.ok, 'bob joins room')
  assert(join.room.seats[1].userId === 'u2', 'bob in seat 1')

  // Join with third user
  const signin3 = await api('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify({ account: 'charlie', password: '123456' }),
  })
  assert(signin3.ok, 'signin as charlie')
  const token3 = signin3.token

  const join3 = await api('/api/room/join', {
    method: 'POST',
    body: JSON.stringify({ code: roomCode }),
  }, token3)
  assert(join3.ok, 'charlie joins room')
  assert(join3.room.seats[2].userId === 'u3', 'charlie in seat 2')

  // Toggle ready for bob and charlie
  const ready2 = await api(`/api/room/${roomId}/ready`, { method: 'POST' }, token2)
  assert(ready2.ok, 'bob toggles ready')

  const ready3 = await api(`/api/room/${roomId}/ready`, { method: 'POST' }, token3)
  assert(ready3.ok, 'charlie toggles ready')

  // Start game
  console.log('\n--- Game Start (dou) ---')
  const startGame = await api('/api/game/start', {
    method: 'POST',
    body: JSON.stringify({ roomId }),
  }, token)
  assert(startGame.ok, 'host starts game')
  assert(startGame.gameState.phase === 'bidding', 'game starts in bidding phase')
  assert(startGame.gameState.myHand.length === 17, 'player has 17 cards')
  const sessionId = startGame.sessionId

  // Valid action: call landlord
  const callRes = await api(`/api/game/${sessionId}/action`, {
    method: 'POST',
    body: JSON.stringify({ action: 'call', payload: {} }),
  }, token)
  assert(callRes.ok, 'p1 calls landlord')
  assert(callRes.state.phase === 'playing', 'phase is playing after call')

  // Invalid action: p2 plays out of turn
  const invalidRes = await api(`/api/game/${sessionId}/action`, {
    method: 'POST',
    body: JSON.stringify({ action: 'pass', payload: {} }),
  }, token2)
  assert(!invalidRes.ok, 'p2 cannot act on p1s turn')

  // Test other game types
  console.log('\n--- Game Start (uno) ---')
  const unoRoom = await api('/api/room', {
    method: 'POST',
    body: JSON.stringify({ gameId: 'uno' }),
  }, token)
  assert(unoRoom.ok, 'create uno room')
  const unoJoin = await api('/api/room/join', {
    method: 'POST',
    body: JSON.stringify({ code: unoRoom.room.code }),
  }, token2)
  assert(unoJoin.ok, 'bob joins uno room')
  await api(`/api/room/${unoRoom.room.id}/ready`, { method: 'POST' }, token2)
  const unoStart = await api('/api/game/start', {
    method: 'POST',
    body: JSON.stringify({ roomId: unoRoom.room.id }),
  }, token)
  assert(unoStart.ok, 'start uno game')
  assert(unoStart.gameState.myHand.length === 7, 'uno player has 7 cards')

  // Invalid uno action
  const unoInvalid = await api(`/api/game/${unoStart.sessionId}/action`, {
    method: 'POST',
    body: JSON.stringify({ action: 'play', payload: { cardId: -999 } }),
  }, token2)
  assert(!unoInvalid.ok, 'invalid uno play rejected')

  console.log('\n--- Room Code Validation ---')
  // Invalid room codes with O/I/L/0/1
  for (const badCode of ['OOOOOO', 'IIIIII', 'LLLLLL', '000000', '111111']) {
    const badJoin = await api('/api/room/join', {
      method: 'POST',
      body: JSON.stringify({ code: badCode }),
    }, token2)
    assert(!badJoin.ok && badJoin.error === 'invalid-code', `${badCode} rejected as invalid-code`)
  }

  console.log('\n--- Host Permission (settings) ---')
  // Non-host (bob) tries to update settings
  const badSettings = await api(`/api/room/${roomId}/settings`, {
    method: 'PUT',
    body: JSON.stringify({ settings: { testKey: true } }),
  }, token2)
  assert(!badSettings.ok, 'non-host cannot update settings')
  assert(badSettings.reason === '只有房主可以修改设置', 'correct error message for non-host settings')

  // Verify settings unchanged
  const roomAfterBadUpdate = await api(`/api/room/${roomId}`, {}, token)
  assert(!roomAfterBadUpdate.settings?.testKey, 'settings unchanged after non-host attempt')

  console.log('\n--- Room Reset (play again) ---')
  const resetRes = await api(`/api/room/${roomId}/reset-room`, { method: 'POST' }, token)
  assert(resetRes.ok, 'host resets finished room')
  assert(resetRes.room.status === 'waiting', 'room status is waiting after reset')
  assert(resetRes.room.sessionId === null, 'room session cleared after reset')
  assert(resetRes.room.seats.every(s => s.isReady), 'all seats are ready after reset')

  // Non-host reset should be rejected
  const badReset = await api(`/api/room/${roomId}/reset-room`, { method: 'POST' }, token2)
  assert(!badReset.ok, 'non-host cannot reset room')
  assert(badReset.reason === '只有房主可以重置房间', 'correct error for non-host reset')

  console.log('\n=== Summary ===')
  console.log(`Passed: ${passed}, Failed: ${failed}`)
  if (failed > 0) {
    console.log('❌ SOME TESTS FAILED')
    process.exitCode = 1
  } else {
    console.log('✅ ALL TESTS PASSED')
  }
}

main().catch(err => {
  console.error('Test error:', err)
  process.exit(1)
})
