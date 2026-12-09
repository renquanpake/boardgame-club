import { expect, test } from '@playwright/test'

const API = 'http://localhost:3001'
// Dev server (5174): the production bundle on :3001 is built without
// VITE_USE_HTTP=true in local runs, so it would talk to the mock adapter.
const FE = 'http://localhost:5174'
const OUT = 'e2e-screenshots/final-immersive'

async function apiCall(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(options.headers as Record<string, string> ?? {}) }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const resp = await fetch(`${API}${path}`, { ...options, headers })
  const text = await resp.text()
  let data: any = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  if (!resp.ok) throw new Error(`API ${path} HTTP ${resp.status}: ${JSON.stringify(data)}`)
  return data
}

async function signin(account: string) {
  const res = await apiCall('/api/auth/signin', { method: 'POST', body: JSON.stringify({ account, password: '123456' }) })
  if (!res.ok) throw new Error(`Login failed: ${res.error}`)
  return { token: res.token, userId: res.user.id }
}

async function loginUI(page: any, context: any) {
  await context.clearCookies()
  await page.goto(`${FE}/auth`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  await page.goto(`${FE}/auth`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
  await page.fill('input[aria-label="账号"]', 'alice')
  await page.fill('input[aria-label="密码"]', '123456')
  await page.click('button[type="submit"]')
  await page.waitForURL('**/lobby', { timeout: 20000 })
}

const GAMES = [
  { id: 'dou', name: 'dou', doorIndex: 0, bots: ['bob', 'charlie'], minPlayers: 3 },
  { id: 'uno', name: 'uno', doorIndex: 1, bots: ['bob', 'charlie', 'diana'], minPlayers: 4 },
  { id: 'avalon', name: 'avalon', doorIndex: 2, bots: ['bob', 'charlie', 'diana', 'eve'], minPlayers: 5 },
  { id: 'spy', name: 'spy', doorIndex: 3, bots: ['bob', 'charlie', 'diana'], minPlayers: 4 },
  { id: 'liar', name: 'liar', doorIndex: 4, bots: ['bob', 'charlie'], minPlayers: 3 },
]

const RESOLUTIONS = [
  { w: 1440, h: 900, label: '1440x900' },
  { w: 768, h: 1024, label: '768x1024' },
  { w: 390, h: 844, label: '390x844' },
]

test.describe('Final Immersive Visual Screenshots', () => {
  test('capture all 5 games at 3 resolutions', async ({ page, context }) => {
    test.setTimeout(600000)

    for (const game of GAMES) {
      // Login fresh for each game
      await loginUI(page, context)

      // Create room by clicking game door
      await page.waitForSelector('.lobby-room-entry', { timeout: 10000 })
      await page.locator('.lobby-room-entry').nth(game.doorIndex).click()
      await page.waitForURL('**/room/**', { timeout: 15000 })
      await page.waitForSelector('.text-room-code', { timeout: 10000 })

      const roomUrl = page.url()
      const roomId = roomUrl.split('/room/')[1]
      const roomCode = ((await page.locator('.text-room-code').first().textContent()) || '').trim()

      // Join bots via API
      const botTokens: Array<{ token: string; userId: string }> = []
      for (const botAccount of game.bots) {
        const botAuth = await signin(botAccount)
        botTokens.push(botAuth)
        await apiCall('/api/room/join', { method: 'POST', body: JSON.stringify({ code: roomCode }) }, botAuth.token)
        await apiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, botAuth.token)
      }

      // Ready alice via API
      const aliceAuth = await signin('alice')
      await apiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, aliceAuth.token)

      // Start game via API
      try {
        await apiCall('/api/game/start', { method: 'POST', body: JSON.stringify({ roomId }) }, aliceAuth.token)
      } catch (e) {
        // Game might auto-start when all ready
      }

      await page.waitForTimeout(2000)

      // Navigate to play page
      await page.goto(`${FE}/play/${game.id}/${roomId}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await page.waitForTimeout(3000)

      await expect(page.locator('.game-scene')).toBeVisible()
      await expect(page.getByText('页面遇到问题')).toHaveCount(0)
      await expect(page.locator('body')).not.toContainText('Cannot read properties of undefined')

      // Take screenshots at 3 resolutions
      for (const res of RESOLUTIONS) {
        await page.setViewportSize({ width: res.w, height: res.h })
        await page.waitForTimeout(1500)
        await page.screenshot({ path: `${OUT}/${game.name}-${res.label}.png` })
      }

      // Clean up - go back to lobby
      await page.goto(`${FE}/lobby`, { waitUntil: 'domcontentloaded', timeout: 15000 })
      await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
    }
  })

  test('UNO special card effect + Liar risk state', async ({ page, context }) => {
    test.setTimeout(300000)

    // --- UNO: play until a special card is on top ---
    await loginUI(page, context)
    await page.waitForSelector('.lobby-room-entry', { timeout: 10000 })
    await page.locator('.lobby-room-entry').nth(1).click()
    await page.waitForURL('**/room/**', { timeout: 15000 })
    await page.waitForSelector('.text-room-code', { timeout: 10000 })

    const roomUrl = page.url()
    const roomId = roomUrl.split('/room/')[1]
    const roomCode = ((await page.locator('.text-room-code').first().textContent()) || '').trim()

    const bob = await signin('bob')
    const charlie = await signin('charlie')
    const diana = await signin('diana')

    for (const u of [bob, charlie, diana]) {
      await apiCall('/api/room/join', { method: 'POST', body: JSON.stringify({ code: roomCode }) }, u.token)
      await apiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, u.token)
    }
    const aliceAuth = await signin('alice')
    await apiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, aliceAuth.token)
    try { await apiCall('/api/game/start', { method: 'POST', body: JSON.stringify({ roomId }) }, aliceAuth.token) } catch {}

    await page.waitForTimeout(2000)
    await page.goto(`${FE}/play/uno/${roomId}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(3000)
    await expect(page.locator('.scene-uno')).toBeVisible()

    // Try to play a special card if we have one
    const specialCards = page.locator('.uno-card-special:not([disabled])')
    const specialCount = await specialCards.count()
    if (specialCount > 0) {
      await specialCards.first().click()
      await page.waitForTimeout(2000)
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `${OUT}/uno-special-card-effect-1440x900.png` })

    // --- Liar's Tavern: reach penalty/challenge state ---
    await page.goto(`${FE}/lobby`, { waitUntil: 'domcontentloaded', timeout: 15000 })
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
    await loginUI(page, context)
    await page.waitForSelector('.lobby-room-entry', { timeout: 10000 })
    await page.locator('.lobby-room-entry').nth(4).click()
    await page.waitForURL('**/room/**', { timeout: 15000 })
    await page.waitForSelector('.text-room-code', { timeout: 10000 })

    const liarUrl = page.url()
    const liarRoomId = liarUrl.split('/room/')[1]
    const liarCode = ((await page.locator('.text-room-code').first().textContent()) || '').trim()

    const liarBob = await signin('bob')
    const liarCharlie = await signin('charlie')
    for (const u of [liarBob, liarCharlie]) {
      await apiCall('/api/room/join', { method: 'POST', body: JSON.stringify({ code: liarCode }) }, u.token)
      await apiCall(`/api/room/${liarRoomId}/ready`, { method: 'POST' }, u.token)
    }
    const liarAlice = await signin('alice')
    await apiCall(`/api/room/${liarRoomId}/ready`, { method: 'POST' }, liarAlice.token)
    try { await apiCall('/api/game/start', { method: 'POST', body: JSON.stringify({ roomId: liarRoomId }) }, liarAlice.token) } catch {}

    await page.waitForTimeout(2000)
    await page.goto(`${FE}/play/liar/${liarRoomId}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(3000)
    await expect(page.locator('.scene-liar')).toBeVisible()
    await expect(page.getByText('页面遇到问题')).toHaveCount(0)

    // Play some cards then challenge
    const handCards = page.locator('.card-btn')
    const cardCount = await handCards.count()
    if (cardCount > 0) {
      // Select up to 3 cards
      for (let i = 0; i < Math.min(3, cardCount); i++) {
        await handCards.nth(i).click()
      }
      // Try to play (only when it is our turn — button disabled otherwise)
      const playBtn = page.locator('button:has-text("暗出"):not([disabled])')
      if (await playBtn.count() > 0) {
        await playBtn.click()
        await page.waitForTimeout(1000)
      }
      // The challenge window only opens after a claim; skip if it never enables
      const challengeBtn = page.locator('button:has-text("质疑"):not([disabled])')
      try {
        await challengeBtn.first().click({ timeout: 5000 })
        await page.waitForTimeout(2000)
      } catch {
        // 质疑窗口未开启 — 按当前牌局状态采集截图
      }
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `${OUT}/liar-risk-challenge-1440x900.png` })
  })
})
