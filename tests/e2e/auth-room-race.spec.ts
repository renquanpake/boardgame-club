import { expect, test } from '@playwright/test'

const FE = 'http://localhost:5174'

/**
 * Regression test for the room yank: AuthPage used to arm a 500ms
 * `navigate('/lobby')` timer on login success. The user effect unmounted the
 * page first, the async continuation then armed the timer on the dead
 * component, and the timer fired after the user had already created a room —
 * yanking them back to the lobby. Timers are gone; this test fails if any
 * delayed navigation reappears (the 800ms setTimeout floor makes the old race
 * deterministic).
 */
test('login then create a room: the room must survive', async ({ page }) => {
  test.setTimeout(120000)
  await page.addInitScript(() => {
    const orig = window.setTimeout
    window.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) =>
      orig(fn, Math.max(Number(ms) || 0, 800), ...args)) as typeof window.setTimeout
  })

  for (let i = 0; i < 3; i++) {
    await page.goto(`${FE}/auth`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
    await page.goto(`${FE}/auth`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
    await page.fill('input[aria-label="账号"]', 'alice')
    await page.fill('input[aria-label="密码"]', '123456')
    await page.click('button[type="submit"]')
    await page.waitForURL('**/lobby', { timeout: 20000 })
    await page.waitForSelector('.lobby-room-entry', { timeout: 10000 })
    await page.locator('.lobby-room-entry').nth(0).click()
    await page.waitForURL('**/room/**', { timeout: 15000 })
    await page.waitForSelector('.text-room-code', { timeout: 10000 })
    // Sit still long enough for any stale timer to fire and yank us out.
    await page.waitForTimeout(2500)
    expect(page.url()).toContain('/room/')
    await expect(page.locator('.text-room-code')).toBeVisible()
    await page.goto(`${FE}/lobby`, { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  }
})