import { test } from '@playwright/test'
import { mkdirSync } from 'fs'
import { signinOrRegister } from './helpers'

const screenshotDir = 'D:/桌游/screenshots'
mkdirSync(screenshotDir, { recursive: true })

async function clearAndGoto(page: any, context: any, url: string) {
  await context.clearCookies()
  await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
}

async function login(page: any) {
  await page.fill('input[aria-label="账号"]', 'alice')
  await page.fill('input[aria-label="密码"]', '123456')
  await page.click('button[type="submit"]')
  await page.waitForURL('**/lobby', { timeout: 20000 })
  await page.waitForSelector('.game-card-3d', { timeout: 15000 })
}

test.describe('Screenshots', () => {
  test('desktop 1440x900', async ({ page, context }) => {
    test.setTimeout(120000)
    await page.setViewportSize({ width: 1440, height: 900 })

    // Auth page
    await clearAndGoto(page, context, 'http://localhost:5174/auth')
    await page.screenshot({ path: `${screenshotDir}/desktop-auth.png` })

    // Login
    await login(page)
    await page.screenshot({ path: `${screenshotDir}/desktop-lobby.png` })

    // Register grace for friend search
    await signinOrRegister('grace', '123456')

    // Friends page
    await page.locator('nav a[href="/friends"]').first().click()
    await page.waitForURL('**/friends')
    await page.waitForSelector('input[aria-label="搜索用户"]', { timeout: 15000 })
    await page.fill('input[aria-label="搜索用户"]', 'grace')
    await page.waitForSelector('button:has-text("加好友")', { timeout: 5000 })
    await page.screenshot({ path: `${screenshotDir}/desktop-friends.png` })

    // Join page
    await page.goto('http://localhost:5174/join', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('input[aria-label*="房间码"]', { timeout: 15000 })
    await page.screenshot({ path: `${screenshotDir}/desktop-join.png` })

    // Create room
    await page.goto('http://localhost:5174/lobby', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.game-card-3d', { timeout: 15000 })
    await page.locator('.game-card-3d').first().click()
    await page.waitForURL('**/room/**', { timeout: 30000 })
    await page.waitForSelector('.text-room-code', { timeout: 15000 })
    await page.screenshot({ path: `${screenshotDir}/desktop-room.png` })
  })

  test('tablet 768x1024', async ({ page, context }) => {
    test.setTimeout(120000)
    await page.setViewportSize({ width: 768, height: 1024 })

    // Auth page
    await clearAndGoto(page, context, 'http://localhost:5174/auth')
    await page.screenshot({ path: `${screenshotDir}/tablet-auth.png` })

    // Login
    await login(page)
    await page.screenshot({ path: `${screenshotDir}/tablet-lobby.png` })

    // Register grace for friend search
    await signinOrRegister('grace', '123456')

    // Friends page
    await page.locator('nav a[href="/friends"]').first().click()
    await page.waitForURL('**/friends')
    await page.waitForSelector('input[aria-label="搜索用户"]', { timeout: 15000 })
    await page.fill('input[aria-label="搜索用户"]', 'grace')
    await page.waitForSelector('button:has-text("加好友")', { timeout: 5000 })
    await page.screenshot({ path: `${screenshotDir}/tablet-friends.png` })

    // Create room
    await page.goto('http://localhost:5174/lobby', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.game-card-3d', { timeout: 15000 })
    await page.locator('.game-card-3d').first().click()
    await page.waitForURL('**/room/**', { timeout: 30000 })
    await page.waitForSelector('.text-room-code', { timeout: 15000 })
    await page.screenshot({ path: `${screenshotDir}/tablet-room.png` })
  })

  test('mobile 390x844', async ({ page, context }) => {
    test.setTimeout(120000)
    await page.setViewportSize({ width: 390, height: 844 })

    // Auth page
    await clearAndGoto(page, context, 'http://localhost:5174/auth')
    await page.screenshot({ path: `${screenshotDir}/mobile-auth.png` })

    // Login
    await login(page)
    await page.screenshot({ path: `${screenshotDir}/mobile-lobby.png` })

    // Register grace for friend search
    await signinOrRegister('grace', '123456')

    // Friends page - use mobile nav
    await page.locator('nav.sm\\:hidden a[href="/friends"]').click()
    await page.waitForURL('**/friends')
    await page.waitForSelector('input[aria-label="搜索用户"]', { timeout: 15000 })
    await page.fill('input[aria-label="搜索用户"]', 'grace')
    await page.waitForSelector('button:has-text("加好友")', { timeout: 5000 })
    await page.screenshot({ path: `${screenshotDir}/mobile-friends.png` })

    // Create room
    await page.goto('http://localhost:5174/lobby', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.game-card-3d', { timeout: 15000 })
    await page.locator('.game-card-3d').first().click()
    await page.waitForURL('**/room/**', { timeout: 30000 })
    await page.waitForSelector('.text-room-code', { timeout: 15000 })
    await page.screenshot({ path: `${screenshotDir}/mobile-room.png` })
  })
})
