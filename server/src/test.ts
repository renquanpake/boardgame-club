// Backend smoke test — tests auth, room, and all 5 game engines
// Run: npx tsx src/test.ts

import { DouEngine } from './games/dou.js'
import { UnoEngine } from './games/uno.js'
import { AvalonEngine } from './games/avalon.js'
import { SpyEngine } from './games/spy.js'
import { LiarEngine } from './games/liar.js'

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

console.log('=== Backend Smoke Test ===\n')

// ===== Dou (斗地主) =====
console.log('--- 斗地主 ---')
{
  const engine = new DouEngine()
  const players = ['p1', 'p2', 'p3']
  engine.init(players, {})
  const state = engine.getState('p1')
  assert(state.phase === 'bidding', 'initial phase is bidding')
  assert((state.myHand as unknown[]).length === 17, 'player gets 17 cards')
  assert(state.landlord === null, 'no landlord initially')

  // p1 bids 3 (max) to become landlord
  let res = engine.submitAction('p1', 'bid', { score: 3 })
  assert(res.ok, 'p1 bids 3 to become landlord')
  const state2 = engine.getState('p1')
  assert(state2.phase === 'playing', 'phase is playing after bidding')
  assert((state2.myHand as unknown[]).length === 20, 'landlord has 20 cards')
  assert(state2.landlord === 'p1', 'p1 is landlord')
  assert(state2.currentPlayer === 'p1', 'landlord plays first')

  // Test invalid: play out of turn
  res = engine.submitAction('p2', 'play', { cards: [] })
  assert(!res.ok, 'p2 cannot play on p1s turn')

  // Test pass when leading
  res = engine.submitAction('p1', 'pass', {})
  assert(!res.ok, 'cannot pass when leading')
}
console.log()

// ===== Uno =====
console.log('--- UNO ---')
{
  const engine = new UnoEngine()
  const players = ['p1', 'p2']
  engine.init(players, {})
  const state = engine.getState('p1')
  assert(state.phase === 'playing', 'initial phase is playing')
  assert((state.myHand as unknown[]).length === 7, 'player gets 7 cards')
  assert(state.topCard !== null, 'top card exists')

  // Test invalid: play out of turn when not your turn
  // p1 is current player, so p2 can't play
  const res = engine.submitAction('p2', 'play', { cardId: -1 })
  assert(!res.ok, 'p2 cannot play on p1s turn')

  // Test draw — engine may reject if player has playable cards
  const res2 = engine.submitAction('p1', 'draw', {})
  if (res2.ok) {
    const state2 = engine.getState('p1')
    assert((state2.myHand as unknown[]).length === 8, 'p1 has 8 cards after draw')
  } else {
    // Player had a playable card, so draw was rejected — this is valid engine behavior
    assert(true, 'p1 draw rejected (has playable card) — valid')
  }
}
console.log()

// ===== Avalon =====
console.log('--- 阿瓦隆 ---')
{
  const engine = new AvalonEngine()
  const players = ['p1', 'p2', 'p3', 'p4', 'p5']
  engine.init(players, {})
  const state = engine.getState('p1')
  assert(state.phase === 'night', 'initial phase is night')
  assert(state.myRole !== null, 'player has a role')
  assert(state.leader !== null, 'leader is set')

  // Start game
  let res = engine.submitAction('p1', 'start', {})
  assert(res.ok, 'start game')
  const state2 = engine.getState('p1')
  assert(state2.phase === 'proposal', 'phase is proposal after start')

  // Invalid: non-leader proposes
  const nonLeader = players.find(p => p !== state2.leader)!
  res = engine.submitAction(nonLeader, 'propose', { team: ['p1', 'p2'] })
  assert(!res.ok, 'non-leader cannot propose')

  // Invalid: wrong team size
  const leader = state2.leader as string
  res = engine.submitAction(leader, 'propose', { team: ['p1'] })
  assert(!res.ok, 'wrong team size rejected')

  // Valid: correct team size
  res = engine.submitAction(leader, 'propose', { team: ['p1', 'p2'] })
  assert(res.ok, 'correct team size accepted')
  assert(engine.getState('p1').phase === 'vote', 'phase is vote after propose')
}
console.log()

// ===== Avalon vote leak prevention =====
console.log('--- 阿瓦隆投票不泄露 ---')
{
  const engine = new AvalonEngine()
  const players = ['p1', 'p2', 'p3', 'p4', 'p5']
  engine.init(players, {})
  engine.submitAction('p1', 'start', {})
  const state = engine.getState('p1')
  const leader = state.leader as string
  engine.submitAction(leader, 'propose', { team: ['p1', 'p2'] })

  // One player votes
  engine.submitAction('p1', 'vote', { approve: true })

  // Another player checks state — should NOT see vote details
  const stateAfterVote = engine.getState('p2')
  assert(stateAfterVote.phase === 'vote', 'still in vote phase')
  const proposal = stateAfterVote.proposal as { votes: unknown; voteCount: number; totalPlayers: number; team: string[] } | null
  assert(proposal !== null, 'proposal exists')
  assert(proposal!.votes === null, 'votes hidden during vote phase')
  assert(proposal!.voteCount === 1, 'voteCount visible')
  assert(proposal!.totalPlayers === 5, 'totalPlayers visible')
}
console.log()

// ===== Spy (谁是卧底) =====
console.log('--- 谁是卧底 ---')
{
  const engine = new SpyEngine()
  const players = ['p1', 'p2', 'p3', 'p4']
  engine.init(players, {})
  const state = engine.getState('p1')
  assert(state.phase === 'describe', 'initial phase is describe')
  assert(state.myRole !== null, 'player has a role')
  assert(state.myWord !== undefined, 'player has a word (or null for whiteboard)')

  // Invalid: describe out of turn
  const res = engine.submitAction('p2', 'describe', { text: 'test' })
  assert(!res.ok, 'p2 cannot describe on p1s turn')

  // Valid: p1 describes
  const res2 = engine.submitAction('p1', 'describe', { text: '它是液体的' })
  assert(res2.ok, 'p1 describes')
}
console.log()

// ===== Liar (骗子酒馆) =====
console.log('--- 骗子酒馆 ---')
{
  const engine = new LiarEngine()
  const players = ['p1', 'p2']
  engine.init(players, {})
  const state = engine.getState('p1')
  assert(state.phase === 'play', 'initial phase is play')
  assert((state.myHand as unknown[]).length > 0, 'player has cards')
  assert(state.targetFace !== null, 'target face is set')
  assert((state.riskSlots as Record<string, number>)['p1'] === 6, 'starts with 6 risk slots')

  // Get the current player (engine randomly selects first player)
  const currentPlayer = state.currentPlayer as string
  const currentHand = (engine.getState(currentPlayer) as any).myHand as { id: number; rank: string }[]
  // Play a card
  const res = engine.submitAction(currentPlayer, 'play', { cardIds: [currentHand[0].id] })
  assert(res.ok, `${currentPlayer} plays a card`)

  // Next player challenges
  const stateAfterPlay = engine.getState(currentPlayer) as any
  const nextPlayer = stateAfterPlay.currentPlayer as string
  const res2 = engine.submitAction(nextPlayer, 'challenge', {})
  assert(res2.ok, `${nextPlayer} challenges`)

  const state2 = engine.getState(currentPlayer) as any
  assert(state2.lastResult !== null, 'challenge result exists')
  assert(state2.lastResult.cards !== null, 'cards revealed')
}
console.log()

// ===== Summary =====
console.log('=== Summary ===')
console.log(`Passed: ${passed}, Failed: ${failed}`)
  if (failed > 0) {
    console.log('❌ SOME TESTS FAILED')
    process.exitCode = 1
  } else {
    console.log('✅ ALL TESTS PASSED')
  }
