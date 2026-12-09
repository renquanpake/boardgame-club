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
  await page.waitForSelector('.game-card-3d', { timeout: 10000 })
  await page.locator('.game-card-3d').first().click()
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

  // 7. Must see buttons "叫地主" and "不叫"
  await page.waitForSelector('button:has-text("叫地主")', { timeout: 10000 })
  await expect(page.locator('button:has-text("叫地主")')).toBeVisible()
  await expect(page.locator('button:has-text("不叫")')).toBeVisible()

  // 8. Click "叫地主" → must enter play-card state
  await page.locator('button:has-text("叫地主")').click()

  // Wait for playing phase — should see "出牌" and "过牌" buttons
  await page.waitForSelector('button:has-text("出牌")', { timeout: 10000 })
  await expect(page.locator('button:has-text("出牌")')).toBeVisible()
  await expect(page.locator('button:has-text("过牌")')).toBeVisible()

  // Should have selectable hand cards
  const cardButtons = page.locator('button[class*="rounded-lg border"]')
  const cardCount = await cardButtons.count()
  expect(cardCount).toBeGreaterThan(0)

  // Verify the URL is still /play/dou/
  expect(page.url()).toContain('/play/dou/')
})
