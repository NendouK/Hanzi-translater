import { test, expect } from '@playwright/test'
import { makeFixture } from './fixture.js'

test('local fallback text, real OCR and image preview (translation responses simulated)', async ({ page }) => {
  const submitted = []
  let stopped = false
  await page.addInitScript(() => Object.defineProperty(window, 'Translator', { configurable: true, value: undefined }))
  await page.route('**/api/local-translation/**', async route => {
    const req = route.request()
    if (stopped) return route.fulfill({ status: 503, json: { error: 'Stopped' } })
    if (req.url().endsWith('/languages')) return route.fulfill({ json: [
      { code: 'en', targets: ['zh'] }, { code: 'zh', targets: ['en'] },
    ] })
    const body = req.postDataJSON()
    submitted.push(body)
    const translations = { 'Are you still playing?': '你们还玩吗？', '你们还玩吗？': 'Are you still playing?',
      '设置': 'Settings', '任务': 'Missions', '活动': 'Events', '仓库': 'Inventory', '选项': 'Options' }
    return route.fulfill({ json: { translatedText: translations[body.q] ?? '[test] ' + body.q } })
  })
  await page.goto('/')
  const source = page.locator('#source')
  await source.fill('Are you still playing?')
  await page.locator('#translate').click()
  await expect(page.locator('#result')).toHaveValue('你们还玩吗？')
  await expect(page.locator('#text-mode .engine')).toContainText('Local LibreTranslate')
  await source.fill('你们还玩吗？')
  await page.locator('#translate').click()
  await expect(page.locator('#result')).toHaveValue('Are you still playing?')
  await page.locator('#image-tab').click()
  await page.locator('#file').setInputFiles(await makeFixture(page))
  // Use the packaged Tesseract path, independent of the scene model.
  await page.locator('#preset').selectOption('default')
  await page.locator('#read').click()
  await expect(page.locator('#image-status')).toContainText('4 translated', { timeout: 45_000 })
  // Textareas' edited values are properties; locate the known source row.
  const values = await page.locator('.correct textarea').evaluateAll(nodes => nodes.map(n => n.value))
  const index = values.indexOf('设置')
  expect(index).toBeGreaterThan(-1)
  await page.locator('.correct textarea').nth(index).fill('选项')
  await page.locator('.review-row').nth(index).locator('.retry').click()
  await expect(page.locator('.region-output').nth(index)).toHaveText('Options')
  await page.locator('.image-card [data-variant=translated]').click()
  await expect(page.locator('#image-preview')).toBeVisible()
  await expect(page.locator('#image-preview .full-label').filter({ hasText: 'Options' })).toBeVisible()
  await page.keyboard.press('Escape')
  expect(submitted.every(x => Object.keys(x).sort().join(',') === 'q,source,target')).toBe(true)
  expect(submitted.some(x => x.q === '选项')).toBe(true)
  stopped = true
  await page.locator('#text-tab').click()
  await source.fill('Hello again')
  await page.locator('#translate').click()
  await expect(page.locator('#text-status')).toContainText('Local LibreTranslate')
  await expect(page.locator('#result')).toHaveValue('')
})
