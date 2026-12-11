import { test, expect } from '@playwright/test'

// Guards the PRODUCTION bundle (dist served by the backend on :3001).
// Every other spec drives the Vite dev server on :5174, which never exercises
// rollup output — a prod-only React wiring bug (manualChunks export collision)
// shipped twice behind green dev runs. This spec fails if dist is broken.
// PREREQUISITE: npm run build must have run (test:all does it first).

const PROD = 'http://localhost:3001'

test.describe('Production bundle', () => {
  test('cover renders with visible headings and no page errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(`${PROD}/`, { waitUntil: 'networkidle' })

    // The user's actual bug report: "刚打开这个网页就看不见文字" — the heading
    // spans stayed at opacity 0 because heroReveal lost its 100% keyframe.
    const headings = page.locator('h1 span')
    await expect(headings).toHaveCount(2)
    await expect(headings.first()).toHaveText('桌游收藏馆')
    await expect(headings.first()).toHaveCSS('opacity', '1')
    expect(errors, `page errors: ${errors.join('; ')}`).toHaveLength(0)
  })

  test('login flow works end to end on the built bundle', async ({ page }) => {
    await page.goto(`${PROD}/auth`, { waitUntil: 'networkidle' })
    await page.fill('input[aria-label="账号"]', 'alice')
    await page.fill('input[aria-label="密码"]', '123456')
    await page.click('button[type=submit]')
    await page.waitForURL('**/lobby', { timeout: 15000 })
    await expect(page.getByText('今晚想进哪节车厢？')).toBeVisible()
  })
})