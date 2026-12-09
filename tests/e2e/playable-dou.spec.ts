import { test, expect } from '@playwright/test'
import { signinOrRegister, apiCall } from './helpers'

// Browser smoke test: login → create dou room → API join bob/charlie → start → /play/dou → call landlord → play
// Requires: backend on :3001, frontend on :5174

test('dou playable end-to-end', async ({ page, context }) => {
  test.setTimeout(120000)

  // 1. Clear storage and login as alice
  await context.clearCookies()
  await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })

  await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
  await page.fill('input[aria-label="账号"]', 'alice')
  await page.fill('input[aria-label="密码"]', '123456')
  await page.click('button[type="submit"]')
  await page.waitForURL('**/lobby', { timeout: 15000 })

  // 2. Create dou room (first door = dou)
  await page.waitForSelector('.lobby-room-entry', { timeout: 10000 })
  await page.locator('.lobby-room-entry').first().click()
  await page.waitForURL('**/room/**', { timeout: 15000 })
  await page.waitForSelector('.text-room-code', { timeout: 10000 })

  // Extract room code and room ID from URL
  const roomUrl = page.url()
  const roomId = roomUrl.split('/room/')[1]
  const roomCode = ((await page.locator('.text-room-code').first().textContent()) || '').trim()
  expect(roomCode).toMatch(/^[A-Z2-9]{6}$/)

  // 3. Register bob and charlie first (ensure they exist), then get their tokens
  const bob = await signinOrRegister('bob', '123456')
  const charlie = await signinOrRegister('charlie', '123456')

  const bobJoin = await apiCall('/api/room/join', {
    method: 'POST',
    body: JSON.stringify({ code: roomCode }),
  }, bob.token)
  expect(bobJoin.ok).toBe(true)

  const bobReady = await apiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, bob.token)
  expect(bobReady.ok).toBe(true)

  const charlieJoin = await apiCall('/api/room/join', {
    method: 'POST',
    body: JSON.stringify({ code: roomCode }),
  }, charlie.token)
  expect(charlieJoin.ok).toBe(true)

  const charlieReady = await apiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, charlie.token)
  expect(charlieReady.ok).toBe(true)

  // 4. Reload room page to sync state
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.text-room-code', { timeout: 10000 })

  // 5. Click Start game
  const startButton = page.locator('button:has-text("开始游戏")')
  await expect(startButton).toBeVisible({ timeout: 10000 })
  await startButton.click()

  // 6. Must reach /play/dou/
  await page.waitForURL('**/play/dou/**', { timeout: 15000 })

  // 7. Bid 3 points — the engine awards the landlord instantly on a max bid,
  //    so no further bids are needed and the playing phase starts right away.
  await page.waitForSelector('button[aria-label="叫地主3分"]', { timeout: 10000 })
  await expect(page.locator('button[aria-label="叫地主3分"]')).toBeVisible()
  await expect(page.locator('button[aria-label="不叫"]')).toBeVisible()
  await page.locator('button[aria-label="叫地主3分"]').click()

  // Wait until the bid shows up in the event log (proves the action round-tripped)
  await page.waitForSelector('text=/叫地主/', { timeout: 10000 })

  // 8. Playing phase — alice won the bid and leads: 出牌 / 过牌
  //    (anchor the name so the quick-phrase "快出牌" button doesn't match)
  const playButton = page.getByRole('button', { name: /^出牌/ })
  const passButton = page.getByRole('button', { name: '过牌' })
  await expect(playButton).toBeVisible({ timeout: 15000 })
  await expect(passButton).toBeVisible()

  // Should have selectable hand cards (PlayingCard renders divs, not buttons)
  const cardCount = await page.locator('.playing-card:not(.playing-card-small)').count()
  expect(cardCount).toBeGreaterThan(0)

  // Verify the URL is still /play/dou/
  expect(page.url()).toContain('/play/dou/')
})
