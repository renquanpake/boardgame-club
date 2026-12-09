import { test } from '@playwright/test'
import { signinOrRegister, apiCall } from './helpers'

const API = 'http://localhost:3001'
const FE = 'http://localhost:5174'
const OUT = 'D:/桌游/reports/screenshots/BG-ASSET-VISUAL-QA-ROUND2-20260720'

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

test.describe('Visual QA Round 2', () => {
  test('UNO opponent card backs + room wood texture', async ({ page, context }) => {
    test.setTimeout(180000)

    // --- Setup: login, create UNO room, join bots, start game ---
    await loginUI(page, context)

    // Create UNO room (second door = UNO)
    await page.waitForSelector('.game-card-3d', { timeout: 10000 })
    await page.locator('.game-card-3d').nth(1).click()
    await page.waitForURL('**/room/**', { timeout: 15000 })
    await page.waitForSelector('.text-room-code', { timeout: 10000 })

    const roomUrl = page.url()
    const roomId = roomUrl.split('/room/')[1]
    const roomCode = ((await page.locator('.text-room-code').first().textContent()) || '').trim()

    // Register and get tokens for bob, charlie, dave via API
    const bob = await signinOrRegister('bob', '123456')
    const charlie = await signinOrRegister('charlie', '123456')
    const dave = await signinOrRegister('dave', '123456')

    for (const u of [bob, charlie, dave]) {
      await apiCall('/api/room/join', { method: 'POST', body: JSON.stringify({ code: roomCode }) }, u.token)
      await apiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, u.token)
    }

    // Ready alice via API
    const aliceAuth = await signinOrRegister('alice', '123456')
    await apiCall(`/api/room/${roomId}/ready`, { method: 'POST' }, aliceAuth.token)

    // Screenshot: room page with wood texture at 1440x900
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `${OUT}/room-uno-1440x900-wood-table.png` })

    // Start game via correct API endpoint
    await apiCall('/api/game/start', { method: 'POST', body: JSON.stringify({ roomId }) }, aliceAuth.token)
    await page.waitForTimeout(2000)

    // Navigate to play page
    await page.goto(`${FE}/play/uno/${roomId}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(3000)

    // Screenshot: UNO at 1440x900
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `${OUT}/uno-playing-1440x900-opponent-card-backs.png` })

    // Screenshot: UNO at 768x1024
    await page.setViewportSize({ width: 768, height: 1024 })
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `${OUT}/uno-playing-768x1024-multi-seat.png` })

    // Screenshot: UNO at 390x844
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `${OUT}/uno-playing-390x844-hand-scroll.png` })
  })
})
