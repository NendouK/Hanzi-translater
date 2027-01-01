import { test, expect } from '@playwright/test'

// Isolate the actual viewer and CSS in Vite. These known regions are geometry
// fixtures. No test in this file evaluates OCR or translation quality.
const longText = 'This mission description contains more text than the button can show. '.repeat(24).trim()
const inline = (page, variant) => page.locator('.image-card [data-variant="' + variant + '"]')
const expanded = page => page.locator('#image-preview .image-stage')
const change = (page, values) => page.evaluate(patch => window.viewerFixture.update(patch), values)
const browserErrors = new WeakMap()

test.beforeEach(async ({ page }) => {
  const issues = []
  browserErrors.set(page, issues)
  page.on('pageerror', e => issues.push(e.message))
  page.on('console', e => { if (e.type() === 'error') issues.push(e.text()) })
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  await page.evaluate(async description => {
    const { createViewer } = await import('/src/ui/imageViewer.js')
    const container = document.createElement('div')
    container.style.margin = '24px'
    document.body.replaceChildren(container)

    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 540
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#0a2439'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = '#66dbef'
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2)
    ctx.fillStyle = '#ffffff'
    ctx.font = '32px sans-serif'
    const regions = [
      { id: 'a', sourceText: '设置', translatedText: 'Settings', confidence: 98, bbox: { x: 120, y: 120, width: 80, height: 40 } },
      { id: 'b', sourceText: '任务', translatedText: description, confidence: 24, bbox: { x: 700, y: 360, width: 80, height: 40 } },
    ]
    for (const { sourceText, bbox } of regions) ctx.fillText(sourceText, bbox.x, bbox.y + 32)
    const source = { width: canvas.width, height: canvas.height, url: canvas.toDataURL() }
    const state = {
      source, regions, crop: null, cropMode: false, selectedId: null,
      view: 'split', boxes: false, opacity: 0.85, target: 'en',
    }
    const update = patch => viewer.update(Object.assign(state, patch))
    const viewer = createViewer(container, {
      onCrop: crop => update({ crop, cropMode: false }),
      onCropMode: cropMode => update({ cropMode }),
      onSelect: selectedId => update({ selectedId }),
    })
    window.viewerFixture = { state, update }
    update({})
  }, longText)
})

test.afterEach(async ({ page }) => {
  // Exercise cleanup even though this isolated fixture removed the app DOM.
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')))
  expect(browserErrors.get(page)).toEqual([])
})

async function checkFit(page) {
  const stage = expanded(page)
  await expect(stage).toBeVisible()
  await expect.poll(async () => stage.evaluate(frame => {
    const image = frame.querySelector('img')
    const parent = frame.parentElement.getBoundingClientRect()
    const rect = image.getBoundingClientRect()
    const scale = Math.min(parent.width / 960, parent.height / 540)
    return image.naturalWidth === 960 && image.naturalHeight === 540 &&
      Math.abs(rect.width - scale * 960) < 1 && Math.abs(rect.height - scale * 540) < 1 &&
      Math.abs(rect.left - parent.left - (parent.width - rect.width) / 2) < 1 &&
      Math.abs(rect.top - parent.top - (parent.height - rect.height) / 2) < 1 &&
      rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight
  })).toBe(true)
}

async function checkAlignment(frame) {
  const image = await frame.locator('img').boundingBox()
  const overlay = await frame.locator('[data-region-id="a"] .translation-back').boundingBox()
  // The backing can grow symmetrically around the source to fit the English word.
  expect(Math.abs(overlay.x + overlay.width / 2 - image.x - image.width * 160 / 960)).toBeLessThan(1)
  expect(Math.abs(overlay.y + overlay.height / 2 - image.y - image.height * 140 / 540)).toBeLessThan(1)
}

test('T08 • both variants enlarge independently with aligned overlays', async ({ page }) => {
  for (const variant of ['original', 'translated']) {
    const button = inline(page, variant)
    await button.hover()
    await expect(button).toHaveCSS('cursor', 'zoom-in')
    const initial = await button.boundingBox()
    await button.click()
    const modal = expanded(page)
    await expect(modal).toHaveAttribute('data-variant', variant)
    await checkFit(page)
    expect((await modal.boundingBox()).width).toBeGreaterThan(initial.width)
    if (variant === 'translated') {
      await checkAlignment(button)
      await checkAlignment(modal)
      await expect(modal.locator('.full-label')).toHaveText('Settings')
    } else {
      await expect(modal.locator('.translation-back')).toHaveCount(0)
    }
    await page.locator('#preview-close').click()
    await expect(button).toBeFocused()
  }
})

test('T09 • clicking opposite corners opens the same full image', async ({ page }) => {
  const button = inline(page, 'translated')
  await expect(button).toBeVisible()
  const box = await button.boundingBox()
  await button.click({ position: { x: 4, y: 4 } })
  await checkFit(page)
  const first = await expanded(page).boundingBox()
  await page.keyboard.press('Escape')
  await button.click({ position: { x: box.width - 4, y: box.height - 4 } })
  await checkFit(page)
  expect(await expanded(page).boundingBox()).toEqual(first)
})

async function selectArea(page, frame) {
  await expect(frame).toHaveCSS('cursor', 'crosshair')
  const box = await frame.boundingBox()
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.75)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.25, { steps: 4 })
  await page.mouse.up()
  const crop = await page.evaluate(() => window.viewerFixture.state.crop)
  for (const [key, value] of Object.entries({ x: 240, y: 135, width: 480, height: 270 })) {
    expect(Math.abs(crop[key] - value)).toBeLessThan(4)
  }
  const rectangle = await frame.locator('.crop-rect').boundingBox()
  expect(Math.abs(rectangle.x - box.x - box.width / 4)).toBeLessThan(3)
  expect(Math.abs(rectangle.y - box.y - box.height / 4)).toBeLessThan(3)
}

test('T10 • inline and expanded crop map to intrinsic pixels without opening or closing the dialog', async ({ page }) => {
  await change(page, { cropMode: true })
  await selectArea(page, inline(page, 'original'))
  await expect(page.locator('#image-preview')).toBeHidden()
  await inline(page, 'translated').click()
  await checkFit(page)
  await expect(expanded(page).locator('.crop-rect')).toBeVisible()
  await page.locator('#preview-reset').click()
  await expect(page.locator('.crop-rect')).toHaveCount(0)
  await page.locator('#preview-crop').click()
  await checkFit(page)
  await selectArea(page, expanded(page))
  await expect(page.locator('#image-preview')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.image-card .crop-rect')).toHaveCount(2)
  await change(page, { cropMode: true, crop: null })
  const stage = inline(page, 'original')
  await stage.focus()
  await stage.press('ArrowRight')
  await stage.press('Shift+ArrowUp')
  await stage.press('Enter')
  await expect(page.locator('#image-preview')).toBeHidden()
  expect(await page.evaluate(() => window.viewerFixture.state.crop)).toEqual({ x: 245, y: 135, width: 480, height: 265 })
})

test('T11 • selection, crop and edits persist when switching variants and returning to Split', async ({ page }) => {
  await change(page, { crop: { x: 30, y: 50, width: 840, height: 450 }, selectedId: 'a' })
  for (const variant of ['original', 'translated']) {
    await inline(page, variant).click()
    await expect(expanded(page).locator('.is-selected')).toHaveAttribute('data-region-id', 'a')
    await page.keyboard.press('Escape')
    await expect(page.locator('.image-card')).toHaveCount(2)
  }
  await change(page, { view: 'original' })
  await expect(page.locator('.image-card')).toHaveCount(1)
  await page.evaluate(() => {
    window.viewerFixture.state.regions[0].translatedText = 'Options'
    window.viewerFixture.update({ view: 'translated' })
  })
  await expect(inline(page, 'translated').locator('.full-label')).toHaveText('Options')
  await change(page, { view: 'split' })
  await expect(page.locator('.image-card .crop-rect')).toHaveCount(2)
  await expect(inline(page, 'translated').locator('.is-selected .full-label')).toHaveText('Options')
})

test('T12 • keyboard, resize, backdrop, focus trap and dismissal', async ({ page }) => {
  const button = inline(page, 'translated')
  await button.focus()
  await page.keyboard.press('Enter')
  await checkFit(page)
  await expect(page.locator('#preview-close')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(expanded(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#preview-crop')).toBeFocused()
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    await checkFit(page)
    await checkAlignment(expanded(page))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await expect(page.locator('#image-preview input[type="range"]')).toHaveCount(0)
  await page.mouse.click(1, 1)
  await expect(page.locator('#image-preview')).toBeHidden()
  await expect(button).toBeFocused()
  await page.keyboard.press('Space')
  await checkFit(page)
  await page.keyboard.press('Escape')
  await expect(button).toBeFocused()
})

test.describe('Touch', () => {
  test.use({ hasTouch: true })
  test('T12 • tapping a stacked mobile viewer opens and closes the entire image', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await inline(page, 'translated').tap()
    await checkFit(page)
    await page.locator('#preview-close').tap()
    await expect(page.locator('#image-preview')).toBeHidden()
  })
})

test('T15 • compact callout and the selected full text survive enlargement and inspection', async ({ page }) => {
  await inline(page, 'translated').click()
  const frame = expanded(page)
  await expect(frame.locator('.compact-label')).toHaveText('#2')
  const marker = await frame.locator('.compact-label').boundingBox()
  await page.mouse.click(marker.x + marker.width / 2, marker.y + marker.height / 2)
  await expect(page.locator('.preview-words')).toHaveText('#2  ' + longText)
  await expect(frame.locator('.is-selected')).toHaveAttribute('data-region-id', 'b')
  await page.locator('#preview-inspect').click()
  await expect(page.locator('#image-preview')).toBeHidden()
  await expect(inline(page, 'translated').locator('.is-selected')).toHaveAttribute('data-region-id', 'b')
})
