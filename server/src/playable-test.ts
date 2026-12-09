// Playable smoke test — verifies all 5 games have at least one valid action path
// Run: npx tsx src/playable-test.ts (server must be running on port 3001)

const API = 'http://localhost:3001'

let passed = 0
let failed = 0

function assert(condition: boolean, msg: string) {
  if (condition) { console.log(`  ✓ ${msg}`); passed++ }
  else { console.log(`  ✗ ${msg}`); failed++ }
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

async function signin(account: string, password = '123456') {
  const res = await api('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify({ account, password }),
  })
  return { token: res.token, userId: res.user.id }
}

async function createRoomAndStart(token: string, gameId: string, joinTokens: { token: string; userId: string }[]) {
  const room = await api('/api/room', {
    method: 'POST',
    body: JSON.stringify({ gameId }),
  }, token)
  for (const j of joinTokens) {
    await api('/api/room/join', {
      method: 'POST',
      body: JSON.stringify({ code: room.room.code }),
    }, j.token)
    await api(`/api/room/${room.room.id}/ready`, { method: 'POST' }, j.token)
  }
  const start = await api('/api/game/start', {
    method: 'POST',
    body: JSON.stringify({ roomId: room.room.id }),
  }, token)
  return { roomId: room.room.id, sessionId: start.sessionId, gameState: start.gameState }
}

async function main() {
  console.log('=== Playable Smoke Test (All 5 Games) ===\n')

  const alice = await signin('alice')
  const bob = await signin('bob')
  const charlie = await signin('charlie')
  const diana = await signin('diana')
  const eve = await signin('eve')
  const frank = await signin('frank')

  // ===== DOU (3 players) =====
  console.log('--- 斗地主 (dou) ---')
  {
    const { sessionId, gameState } = await createRoomAndStart(alice.token, 'dou', [bob, charlie])
    assert(gameState.phase === 'bidding', 'starts in bidding')
    assert(gameState.myHand.length === 17, '17 cards each')
    assert(gameState.players.length === 3, '3 players')

    // Alice calls landlord
    const callRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'call', payload: {} }),
    }, alice.token)
    assert(callRes.ok, 'call succeeds')
    assert(callRes.state.phase === 'playing', 'enters playing')
    assert(callRes.state.landlord === alice.userId, 'alice is landlord')
    assert(callRes.state.myHand.length === 20, 'landlord has 20 cards')
    // Cards must include id
    assert(callRes.state.myHand.every((c: any) => c.id !== undefined), 'cards include id')

    // Alice plays a single card
    const cardId = callRes.state.myHand[0].id
    const playRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'play', payload: { cards: [cardId] } }),
    }, alice.token)
    assert(playRes.ok, 'play single card succeeds')
  }
  console.log()

  // ===== UNO (2 players) =====
  console.log('--- UNO (uno) ---')
  {
    const { sessionId, gameState } = await createRoomAndStart(alice.token, 'uno', [bob])
    assert(gameState.phase === 'playing', 'starts in playing')
    assert(gameState.myHand.length === 7, '7 cards each')
    assert(gameState.topCard !== null, 'top card exists')

    // Alice draws
    const drawRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'draw', payload: {} }),
    }, alice.token)
    assert(drawRes.ok, 'draw succeeds')

    // Bob's turn now — try to play a card
    const bobState = await api(`/api/game/${sessionId}`, {}, bob.token)
    if (bobState.ok) {
      const hand = bobState.state.myHand
      // Try playing each card until one works
      let played = false
      for (const card of hand) {
        const playRes = await api(`/api/game/${sessionId}/action`, {
          method: 'POST',
          body: JSON.stringify({ action: 'play', payload: { cardId: card.id, color: card.color === 'wild' ? 'red' : card.color } }),
        }, bob.token)
        if (playRes.ok) {
          played = true
          break
        }
      }
      assert(played, 'bob can play a valid card')
    }
  }
  console.log()

  // ===== AVALON (5 players) =====
  console.log('--- 阿瓦隆 (avalon) ---')
  {
    const { sessionId, gameState } = await createRoomAndStart(alice.token, 'avalon', [bob, charlie, diana, eve])
    assert(gameState.phase === 'night', 'starts in night')
    assert(gameState.myRole !== null, 'role assigned')

    // Start → proposal
    const startRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'start', payload: {} }),
    }, alice.token)
    assert(startRes.ok, 'start succeeds')
    assert(startRes.state.phase === 'proposal', 'enters proposal')

    // Leader proposes team (2 players for 5-player game, mission 0)
    const leader = startRes.state.leader
    const leaderUser = leader === alice.userId ? alice : leader === bob.userId ? bob : leader === charlie.userId ? charlie : leader === diana.userId ? diana : eve
    const team = gameState.players.slice(0, 2)
    const proposeRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'propose', payload: { team } }),
    }, leaderUser.token)
    assert(proposeRes.ok, 'propose team succeeds')
    assert(proposeRes.state.phase === 'vote', 'enters vote')
    // Votes hidden during vote phase
    assert(proposeRes.state.proposal.votes === null, 'votes hidden during vote')

    // All vote approve
    const voters = [alice, bob, charlie, diana, eve]
    let voteOk = true
    for (const v of voters) {
      const voteRes = await api(`/api/game/${sessionId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action: 'vote', payload: { approve: true } }),
      }, v.token)
      if (!voteRes.ok) { voteOk = false; break }
    }
    assert(voteOk, 'all vote approve succeeds')

    // After all votes, should enter mission phase
    const afterVote = await api(`/api/game/${sessionId}`, {}, alice.token)
    assert(afterVote.state.phase === 'mission', 'enters mission after approval')

    // Mission action — 'mission' (not 'mission-action')
    const missionMember = team[0]
    const missionUser = missionMember === alice.userId ? alice : missionMember === bob.userId ? bob : missionMember === charlie.userId ? charlie : missionMember === diana.userId ? diana : eve
    const missionRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'mission', payload: { success: true } }),
    }, missionUser.token)
    assert(missionRes.ok, 'mission action with name "mission" succeeds')

    const otherMember = team[1]
    const otherUser = otherMember === alice.userId ? alice : otherMember === bob.userId ? bob : otherMember === charlie.userId ? charlie : otherMember === diana.userId ? diana : eve
    const missionRes2 = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'mission', payload: { success: true } }),
    }, otherUser.token)
    assert(missionRes2.ok, 'second mission action succeeds')
  }
  console.log()

  // ===== SPY (4 players) =====
  console.log('--- 谁是卧底 (spy) ---')
  {
    const { sessionId, gameState } = await createRoomAndStart(alice.token, 'spy', [bob, charlie, diana])
    assert(gameState.phase === 'describe', 'starts in describe')
    assert(gameState.myWord !== undefined, 'word assigned')

    // p1 describes
    const descRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'describe', payload: { text: '是一种液体' } }),
    }, alice.token)
    assert(descRes.ok, 'describe succeeds')

    // Each player describes in turn
    const players = [alice, bob, charlie, diana]
    let descOk = true
    for (let i = 1; i < players.length; i++) {
      const res = await api(`/api/game/${sessionId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action: 'describe', payload: { text: `描述${i}` } }),
      }, players[i].token)
      if (!res.ok) { descOk = false; break }
    }
    assert(descOk, 'all players describe')

    // Should be in vote phase now
    const afterDesc = await api(`/api/game/${sessionId}`, {}, alice.token)
    assert(afterDesc.state.phase === 'vote', 'enters vote after all describe')

    // Vote
    const voteRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'vote', payload: { targetId: bob.userId } }),
    }, alice.token)
    assert(voteRes.ok, 'vote succeeds')
  }
  console.log()

  // ===== LIAR (2 players) =====
  console.log('--- 骗子酒馆 (liar) ---')
  {
    const { sessionId, gameState } = await createRoomAndStart(alice.token, 'liar', [bob])
    assert(gameState.phase === 'play', 'starts in play')
    assert(gameState.myHand.length > 0, 'has cards')
    assert(gameState.targetFace !== null, 'target face set')

    // Alice plays a card
    const cardId = gameState.myHand[0].id
    const playRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'play', payload: { cardIds: [cardId] } }),
    }, alice.token)
    assert(playRes.ok, 'play card succeeds')

    // Bob challenges
    const challengeRes = await api(`/api/game/${sessionId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'challenge', payload: {} }),
    }, bob.token)
    assert(challengeRes.ok, 'challenge succeeds')
    assert(challengeRes.state.lastResult !== null, 'challenge result exists')
  }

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
  process.exitCode = 1
})
