import { expect, test } from '@playwright/test'
import { expected, makeDenseFixture } from './denseFixture.js'

// SVG coordinates are intrinsic screenshot pixels, independent of the fitted
// panel width. Join the inspector and both SVG layers by ID, never by order.
async function boxes(page, variant, selector) {
  return page.locator('.image-card [data-variant="' + variant + '"] [data-region-id] ' + selector)
    .evaluateAll(rects => rects.map(rect => {
      const { x, y, width, height } = rect.getBBox()
      return { id: rect.closest('[data-region-id]').dataset.regionId, x, y, width, height }
    }))
}

test('T06, T07 • dense game menu labels, coordinates and selective overlays (real OCR, translator shim)', async ({ page }) => {
  test.setTimeout(180_000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()) })
  await page.addInitScript(() => {
    window.translationCalls = []
    Object.defineProperty(window, 'Translator', {
      configurable: true,
      value: {
        async availability() { return 'available' },
        async create({ sourceLanguage, targetLanguage }) {
          return {
            async translate(text) {
              const call = window.translationCalls.push({ sourceLanguage, targetLanguage, text })
              return 'Test ' + call
            },
            destroy() {},
          }
        },
      },
    })
  })

  await page.goto('/')
  await page.locator('#image-tab').click()
  const fixture = await makeDenseFixture(page)
  await page.locator('#file').setInputFiles(fixture)
  await expect(page.locator('#dimensions')).toContainText('1919 × 1079')
  // Keep the default OCR preset. No mocked OCR regions or preprocessed input.
  await page.locator('#ocr-only').click()
  await expect(page.locator('#translate-regions')).toBeVisible({ timeout: 150_000 })
  expect(await page.evaluate(() => window.translationCalls)).toEqual([])
  await expect(page.locator('.translation-back')).toHaveCount(0)

  const words = new Map(await page.locator('.correct textarea').evaluateAll(fields =>
    fields.map(field => [field.closest('.review-row').dataset.id, field.value])))
  const originals = await boxes(page, 'original', 'rect.region-outline')
  const matches = new Map()
  for (const { text, x, y } of expected) {
    // Require the exact label at the right position. An oversized line box
    // spanning adjacent menu items must not count just because it covers x,y.
    const region = originals.find(r => words.get(r.id) === text &&
      x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height &&
      Math.abs(r.x + r.width / 2 - x) <= 8 && Math.abs(r.y + r.height / 2 - y) <= 8)
    if (region) matches.set(text, region.id)
  }
  const missed = expected.filter(label => !matches.has(label.text)).map(label => label.text)
  const minimum = Math.ceil(0.85 * expected.length)
  console.log('Dense menu exact labels with aligned boxes:', matches.size, '/', expected.length, 'misses:', missed)
  expect.soft(matches.size, 'Missed or misplaced labels: ' + missed.join(', ')).toBeGreaterThanOrEqual(minimum)

  await page.locator('#translate-regions').click()
  await expect(page.locator('#image-status')).toContainText('Ready', { timeout: 15_000 })
  const calls = await page.evaluate(() => window.translationCalls)
  const han = /\p{Script=Han}/u
  expect(calls.filter(c => c.sourceLanguage !== 'zh' || c.targetLanguage !== 'en' || !han.test(c.text))).toEqual([])
  const overlays = await boxes(page, 'translated', 'rect.translation-back')
  const submitted = new Set(calls.map(c => c.text))
  const translated = new Set(overlays.map(r => r.id))
  const delivered = [...matches].filter(([text, id]) => submitted.has(text) && translated.has(id))
  expect(delivered.length).toBeGreaterThanOrEqual(minimum)
  // IDs, digits and other scripts can remain in the editable list. They must
  // not be painted over or cause a translation request in this direction.
  expect(overlays.filter(r => !han.test(words.get(r.id) ?? ''))).toEqual([])
  expect(overlays.filter(r => {
    const x = r.x + r.width / 2
    const y = r.y + r.height / 2
    return x >= 500 && x <= 1400 && y >= 170 && y <= 785
  })).toEqual([])
  expect(errors).toEqual([])
})
