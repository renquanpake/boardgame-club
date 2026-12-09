import { test, expect } from '@playwright/test'
import { signinOrRegister, freshQaAccount } from './helpers'

// ---------- E2E tests ----------

// Fresh stranger account: seed users have pre-existing relationships with
// alice, so searching a fixed name finds no "加好友" button. Second account
// joins alice's room by code — host alice must NOT leave first, an empty room
// is destroyed server-side and the code would be dead. Names are unique per
// run (see freshQaAccount) so past runs' friend requests don't leak in.
const QA_STRANGER = freshQaAccount()
const QA_JOINER = freshQaAccount()

test.describe('Full user flow', () => {
  test('login to room code join', async ({ page, context }) => {
    test.setTimeout(90000)

    // Clear storage and go to auth
    await context.clearCookies()
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })

    // Login
    await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
    await page.fill('input[aria-label="账号"]', 'alice')
    await page.fill('input[aria-label="密码"]', '123456')
    await page.click('button[type="submit"]')
    await page.waitForURL('**/lobby', { timeout: 15000 })

    // Verify five entrances
    await page.waitForSelector('.lobby-room-entry', { timeout: 10000 })
    const doors = page.locator('.lobby-room-entry')
    await expect(doors).toHaveCount(5)

    // Register a fresh stranger via API to ensure user exists for friend search
    await signinOrRegister(QA_STRANGER)

    // Search and add friend — must work deterministically
    await page.goto('http://localhost:5174/friends', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('input[aria-label="搜索用户"]', { timeout: 10000 })
    await page.fill('input[aria-label="搜索用户"]', QA_STRANGER)
    // Wait for search results to appear
    await page.waitForSelector('button:has-text("加好友")', { timeout: 10000 })
    const addButtons = page.locator('button:has-text("加好友")')
    await expect(addButtons.first()).toBeVisible({ timeout: 5000 })
    await addButtons.first().click()
    // Verify friend request was sent — look for a confirmation
    await page.waitForSelector('text=/已.*发送|等待.*确认/', { timeout: 5000 })

    // Create room
    await page.goto('http://localhost:5174/lobby', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.lobby-room-entry', { timeout: 15000 })
    await page.locator('.lobby-room-entry').first().click()
    await page.waitForURL('**/room/**', { timeout: 30000 })
    await page.waitForSelector('.text-room-code', { timeout: 10000 })

    // Get room code
    const codeElement = page.locator('.text-room-code').first()
    await expect(codeElement).toBeVisible({ timeout: 5000 })
    const roomCode = ((await codeElement.textContent()) || '').trim()
    expect(roomCode).toMatch(/^[A-Z2-9]{6}$/)

    // Copy room code — must verify button exists and works
    const copyButton = page.locator('button:has-text("复制车次号")')
    await expect(copyButton).toBeVisible({ timeout: 5000 })
    await copyButton.click()
    // Verify copy feedback (button text changes or toast appears)
    await page.waitForSelector('text=/已复制|复制成功/', { timeout: 5000 })

    // Invite friends — must verify dialog opens
    const inviteButton = page.locator('button:has-text("邀请好友")')
    await expect(inviteButton).toBeVisible({ timeout: 5000 })
    await inviteButton.click()
    // Verify invite dialog is visible
    await page.waitForSelector('[role="dialog"], .fixed.inset-0', { timeout: 5000 })
    // Close dialog
    await page.keyboard.press('Escape')
    await page.waitForSelector('[role="dialog"], .fixed.inset-0', { state: 'detached', timeout: 5000 })

    // A second user joins by room code — alice stays host so the room survives
    const joiner = await signinOrRegister(QA_JOINER)

    // Sign out alice, sign in as the joiner
    await page.locator('button[aria-label="退出登录"]').click()
    await page.waitForURL('**/auth', { timeout: 10000 })
    await page.waitForSelector('input[aria-label="账号"]', { timeout: 10000 })
    await page.fill('input[aria-label="账号"]', joiner.user.account)
    await page.fill('input[aria-label="密码"]', '123456')
    await page.click('button[type="submit"]')
    await page.waitForURL('**/lobby', { timeout: 15000 })

    // Join by room code
    await page.click('a[href="/join"]')
    await page.waitForURL('**/join')
    await page.waitForSelector('input[aria-label*="房间码"]', { timeout: 10000 })
    const inputs = page.locator('input[aria-label*="房间码"]')
    const inputCount = await inputs.count()
    expect(inputCount).toBeGreaterThan(0)
    for (let i = 0; i < Math.min(6, inputCount); i++) {
      await inputs.nth(i).fill(roomCode[i])
    }
    await page.click('button:has-text("进入房间")')
    await page.waitForURL('**/room/**', { timeout: 15000 })
    await expect(page.locator('.text-room-code')).toBeVisible({ timeout: 10000 })

    // Verify the joiner landed in alice's room (same code)
    const joinedCode = ((await page.locator('.text-room-code').first().textContent()) || '').trim()
    expect(joinedCode).toBe(roomCode)

    // Exit room — non-host leave keeps the room alive for the host
    await page.locator('button:has-text("离开房间")').click()
    await page.waitForURL('**/lobby', { timeout: 10000 })
  })

  test('mobile flow at 390x844', async ({ page, context }) => {
    test.setTimeout(90000)
    await page.setViewportSize({ width: 390, height: 844 })

    await context.clearCookies()
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })

    await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
    await page.fill('input[aria-label="账号"]', 'alice')
    await page.fill('input[aria-label="密码"]', '123456')
    await page.click('button[type="submit"]')
    await page.waitForURL('**/lobby', { timeout: 15000 })

    const doors = page.locator('.lobby-room-entry')
    await expect(doors).toHaveCount(5)

    await page.locator('.lobby-room-entry').first().click()
    await page.waitForURL('**/room/**', { timeout: 15000 })
    await expect(page.locator('.text-room-code')).toBeVisible({ timeout: 10000 })
  })

  test('tablet flow at 768x1024', async ({ page, context }) => {
    test.setTimeout(90000)
    await page.setViewportSize({ width: 768, height: 1024 })

    await context.clearCookies()
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })

    await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
    await page.fill('input[aria-label="账号"]', 'alice')
    await page.fill('input[aria-label="密码"]', '123456')
    await page.click('button[type="submit"]')
    await page.waitForURL('**/lobby', { timeout: 15000 })

    const doors = page.locator('.lobby-room-entry')
    await expect(doors).toHaveCount(5)

    // Verify all 5 game names are visible at this viewport
    const bodyText = await page.textContent('body')
    expect(bodyText).toContain('斗地主')
    expect(bodyText).toContain('UNO')
    expect(bodyText).toContain('阿瓦隆')
    expect(bodyText).toContain('谁是卧底')
    expect(bodyText).toContain('骗子酒馆')

    await page.locator('.lobby-room-entry').first().click()
    await page.waitForURL('**/room/**', { timeout: 15000 })
    await expect(page.locator('.text-room-code')).toBeVisible({ timeout: 10000 })

    // Verify room UI is usable at tablet size — leave button visible
    await expect(page.locator('button:has-text("离开房间")')).toBeVisible({ timeout: 5000 })
  })

  test('register flow', async ({ page, context }) => {
    test.setTimeout(90000)

    await context.clearCookies()
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })

    await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
    // Switch to register mode
    await page.click('button:has-text("注册")')

    // Wait for register form to appear — nickname field becomes visible
    await page.waitForSelector('input[aria-label="昵称"]', { timeout: 5000 })

    const uniqueAccount = 'e2euser' + Date.now()
    await page.fill('input[aria-label="账号"]', uniqueAccount)
    await page.fill('input[aria-label="昵称"]', '测试用户')

    const passwordInputs = page.locator('input[type="password"]')
    await passwordInputs.first().fill('test1234')
    const pwCount = await passwordInputs.count()
    expect(pwCount).toBeGreaterThanOrEqual(1)
    if (pwCount > 1) {
      await passwordInputs.nth(1).fill('test1234')
    }

    // Check agreement checkbox if present
    const checkboxes = page.locator('input[type="checkbox"]')
    const cbCount = await checkboxes.count()
    if (cbCount > 0) {
      await checkboxes.last().check()
    }

    await page.click('button:has-text("注册并上车")')
    await page.waitForURL('**/lobby', { timeout: 15000 })

    // Verify we're actually in the lobby
    await page.waitForSelector('.lobby-room-entry', { timeout: 10000 })
    await expect(page.locator('.lobby-room-entry')).toHaveCount(5)
  })

  test('profile editing flow', async ({ page, context }) => {
    test.setTimeout(90000)

    await context.clearCookies()
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
    await page.goto('http://localhost:5174/auth', { waitUntil: 'domcontentloaded' })

    await page.waitForSelector('input[aria-label="账号"]', { timeout: 15000 })
    await page.fill('input[aria-label="账号"]', 'alice')
    await page.fill('input[aria-label="密码"]', '123456')
    await page.click('button[type="submit"]')
    await page.waitForURL('**/lobby', { timeout: 15000 })

    // Open profile editor from header
    const profileButton = page.locator('button[aria-label="编辑资料"]')
    await expect(profileButton).toBeVisible({ timeout: 5000 })
    await profileButton.click({ force: true })

    // Wait for nickname input to appear
    const nicknameInput = page.locator('input[aria-label="昵称"]')
    await expect(nicknameInput).toBeVisible({ timeout: 5000 })

    // Change nickname
    const newNickname = '爱丽丝改'
    await nicknameInput.fill(newNickname)

    // Click save
    const saveButton = page.locator('button:has-text("保存")')
    await expect(saveButton).toBeVisible({ timeout: 5000 })
    await saveButton.evaluate((el: HTMLElement) => el.click())

    // Wait for save to complete — look for success feedback or updated header
    await page.waitForSelector(`text=${newNickname}`, { timeout: 5000 })

    // Verify nickname persisted — check body text
    const bodyText = await page.textContent('body')
    expect(bodyText).toContain(newNickname)
  })
})
