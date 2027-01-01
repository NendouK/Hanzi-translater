import { expect, test } from '@playwright/test'
import { makeFixture } from './fixture.js'

// This file checks the app under deterministic model conditions. Only
// tests/native.js assesses real translations. Both OCR engines run unmodified here.
async function open(page, mode = 'unsupported') {
  await page.addInitScript(scenario => {
    const control = window.testModel = { calls: [], pause: false, failAt: 0 }
    const model = {
      async availability() { return 'available' },
      async create({ sourceLanguage, targetLanguage }) {
        return {
          async translate(text) {
            const count = control.calls.push([sourceLanguage, targetLanguage, text])
            // An uncooperative provider can finish after a job is cancelled.
            if (control.pause) await new Promise(resolve => { control.release = resolve })
            if (control.failAt === count) throw new DOMException('Test failure', 'NetworkError')
            return '[test ' + targetLanguage + '] ' + text
          },
          destroy() {},
        }
      },
    }
    Object.defineProperty(window, 'Translator', { configurable: true, value: scenario === 'shim' ? model : undefined })
  }, mode)
  await page.goto('/')
  await expect(page.locator('#source')).toBeVisible()
}

const errors = new WeakMap()
test.beforeEach(async ({ page, context, baseURL }) => {
  const issues = []
  errors.set(page, issues)
  page.on('pageerror', e => issues.push(e.message))
  page.on('console', e => { if (e.type() === 'error') issues.push(e.text()) })
  await context.grantPermissions(['clipboard-write', 'clipboard-read'], { origin: baseURL })
})

test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
})

async function selectFile(page, fixture) {
  await page.locator('#file').setInputFiles(fixture)
  await expect(page.locator('#filename')).toHaveText(fixture.name)
}

async function expectImage(page) {
  await expect(page.locator('#dimensions')).toContainText('1280 × 720')
  const image = page.locator('.image-card img').first()
  await expect(image).toBeVisible()
  expect(await image.evaluate(img => [img.naturalWidth, img.naturalHeight])).toEqual([1280, 720])
  const rect = await image.boundingBox()
  expect(Math.abs(rect.width - rect.height * 16 / 9)).toBeLessThan(1)
}

async function expectClipboard(page, value) {
  // Windows may expose LF-separated clipboard lines as CRLF.
  await expect.poll(async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(value)
}

test('T06 • optional Tesseract block preset still reads the menu', async ({ page }) => {
  await open(page)
  await page.locator('#image-tab').click()
  await selectFile(page, await makeFixture(page))
  await expect(page.locator('#preset')).toHaveValue('scene')
  await page.locator('#preset').selectOption('default')
  await page.locator('#ocr-only').click()
  await expect(page.locator('.correct textarea')).toHaveCount(5, { timeout: 30000 })
  expect(await page.locator('.correct textarea').evaluateAll(nodes => nodes.map(n => n.value)))
    .toEqual(['LEVEL 19', '设置', '任务', '活动', '仓库'])
})

test('T07 • optional game terms preserve Chrome wording and manual edits (real OCR, translator shim)', async ({ page }) => {
  await open(page, 'shim')
  const at = selector => page.locator(selector)
  const click = selector => at(selector).click()
  await click('#image-tab')
  await selectFile(page, await makeFixture(page))
  await click('#read')
  await expect(at('#image-status')).toContainText('4 translated', { timeout: 30000 })
  const row = at('.review-row').nth(1)
  const overlay = at('.image-card [data-variant=translated] [data-region-id="2"]')
  const original = '[test en] 设置'
  await expect(row.locator('.region-output')).toHaveText(original)
  await click('#glossary')
  await at('#glossary-enable').check()
  await at('.glossary-row input[name=english]').first().fill('Options')
  await click('#glossary-add')
  await at('input[name=chinese]').last().fill('设置')
  await at('input[name=english]').last().fill('Duplicate')
  await click('#glossary-apply')
  await expect(at('#glossary-error')).toContainText('already')
  await at('.glossary-delete').last().click()
  await click('#glossary-apply')
  await expect(overlay).toContainText('Options')
  await expect(row.locator('.native-wording')).toContainText(original)
  await page.getByRole('button', { name: 'Edit translation of region 3' }).click()
  await at('#amend textarea').fill('Objectives')
  await click('#amend [value=save]')
  await click('#glossary')
  await at('#glossary-enable').uncheck()
  await click('#glossary-apply')
  await expect(row.locator('.region-output')).toHaveText(original)
  await expect(at('.region-output').nth(2)).toHaveText('Objectives')
  expect(await page.evaluate(() => window.testModel.calls.length)).toBe(4)
  await click('#image-swap')
  await expect(at('#glossary')).toBeHidden()
  await expect(row.locator('.native-wording')).toBeHidden()
})

test('T03 • IME, shortcuts, editing, swap and stale text cancellation (shim)', async ({ page }) => {
  await open(page, 'shim')
  const source = page.getByRole('textbox', { name: 'Source text' })
  const output = page.locator('#result')
  await source.fill('你们还玩吗？')
  await expect(source).toHaveAttribute('lang', 'zh-Hans')
  await source.dispatchEvent('compositionstart')
  await source.press('Control+Enter')
  await expect(output).toHaveValue('')
  await source.dispatchEvent('compositionend')
  await source.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true, isComposing: true })
  expect(await page.evaluate(() => window.testModel.calls)).toEqual([])
  await source.press('Control+Enter')
  await expect(output).toHaveValue('[test en] 你们还玩吗？')
  await page.locator('#text-swap').click()
  await expect(source).toHaveValue('[test en] 你们还玩吗？')
  await expect(source).toHaveAttribute('lang', 'en')
  await expect(page.locator('#text-auto')).not.toBeChecked()
  await expect(output).toHaveValue('')
  await source.fill('Play again?\nAK-47')
  await source.press('Meta+Enter')
  await expect(output).toHaveValue('[test zh] Play again?\nAK-47')
  await expect(output).toHaveAttribute('lang', 'zh-Hans')
  await source.fill('Different wording')
  await expect(output).toHaveValue('')
  await page.evaluate(() => { window.testModel.pause = true })
  await source.press('Control+Enter')
  await expect(page.locator('#translate')).toHaveText(/Cancel/)
  await source.fill('New message')
  await page.evaluate(() => window.testModel.release())
  await expect(output).toHaveValue('')
  await expect(page.locator('#result-copy')).toBeDisabled()
  await page.locator('#clear').click()
  await expect(source).toBeFocused()
  await expect(page.locator('#translate')).toBeDisabled()
})

test('T04, T18 • unsupported Translator leaves real OCR available, no content upload or persistence', async ({ page, context, baseURL }) => {
  const unexpected = []
  const downloads = new Set()
  context.on('request', request => {
    const url = new URL(request.url())
    if (!url.protocol.startsWith('http')) return
    if (url.origin !== new URL(baseURL).origin || request.method() !== 'GET' || request.postData()) {
      unexpected.push([request.method(), url.origin])
    }
    if (url.pathname.startsWith('/ocr/')) downloads.add(url.pathname)
  })
  await open(page)
  await page.locator('#source').fill('Are you still playing?')
  await page.locator('#translate').click()
  await expect(page.locator('#text-status')).toContainText(/desktop Chrome/)
  await expect(page.locator('#result')).toHaveValue('')
  await page.locator('#image-tab').click()
  await selectFile(page, await makeFixture(page))
  expect(downloads.size).toBe(0)
  await page.locator('#read').click()
  await expect(page.locator('#image-status')).toContainText(/desktop Chrome.*Extracted text/, { timeout: 30000 })
  const words = await page.locator('.correct textarea').evaluateAll(nodes => nodes.map(n => n.value))
  expect(words).toEqual(expect.arrayContaining(['设置', '任务', '活动', '仓库']))
  await expect(page.locator('.translation-back')).toHaveCount(0)
  await page.locator('#copy-ocr').click()
  await expectClipboard(page, words.join('\n'))
  await page.locator('.correct textarea').first().fill('可编辑')
  await expect(page.locator('.correct textarea').first()).toHaveValue('可编辑')
  await page.locator('#history').click()
  await expect(page.locator('#drawer')).toContainText('No translations yet')
  expect([...downloads]).toEqual(expect.arrayContaining(['/ocr/detect.ort', '/ocr/read.onnx', '/ocr/chars.txt']))
  expect(unexpected).toEqual([])
  expect(await page.evaluate(async () => ({
    persistent: Object.keys(localStorage), session: Object.keys(sessionStorage),
    databases: (await indexedDB.databases()).map(x => x.name), cache: await caches.keys(),
  }))).toEqual({ persistent: [], session: [], databases: [], cache: [] })
  await page.reload()
  await page.locator('#image-tab').click()
  await expect(page.locator('#drop-zone')).toBeVisible()
  await expect(page.locator('.review-row')).toHaveCount(0)
})

test('T05 • WebP picker, JPEG drop, real PNG Ctrl+V, clipboard button and ordinary paste', async ({ page }) => {
  await open(page)
  await page.evaluate(() => navigator.clipboard.writeText('ordinary text'))
  await page.locator('#source').press('Control+v')
  await expect(page.locator('#source')).toHaveValue('ordinary text')
  await page.locator('#image-tab').click()
  const fileChooser = page.waitForEvent('filechooser')
  await page.locator('#upload').click()
  await (await fileChooser).setFiles(await makeFixture(page, 'image/webp'))
  await expect(page.locator('#filename')).toHaveText('menu.webp')
  await expectImage(page)
  const jpeg = await makeFixture(page, 'image/jpeg')
  await page.evaluate(encoded => {
    const dataTransfer = new DataTransfer()
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
    dataTransfer.items.add(new File([bytes], 'drop.jpg', { type: 'image/jpeg' }))
    for (const type of ['dragover', 'drop']) {
      document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }))
    }
  }, jpeg.buffer.toString('base64'))
  await expect(page.locator('#filename')).toHaveText('drop.jpg')
  await expectImage(page)
  await page.locator('#remove').click()
  const png = await makeFixture(page)
  await page.evaluate(async encoded => {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
    const image = new Blob([bytes], { type: 'image/png' })
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })])
  }, png.buffer.toString('base64'))
  await page.keyboard.press('Control+v')
  await expectImage(page)
  await page.locator('#remove').click()
  await page.locator('#paste').click()
  await expectImage(page)
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'read', { value: async () => { throw new DOMException('Denied', 'NotAllowedError') } })
  })
  await page.locator('#paste').click()
  await expect(page.locator('#image-status')).toContainText(/Ctrl\+V.*Upload/)
  await expectImage(page)
})

test('T13 • replacement during OCR startup, cancellation and delayed region completion (real OCR, translator shim)', async ({ page }) => {
  await open(page, 'shim')
  await page.locator('#image-tab').click()
  const first = await makeFixture(page)
  const second = await makeFixture(page, 'image/jpeg')
  await selectFile(page, first)
  const gate = Promise.withResolvers()
  let loading = false
  await page.route('**/ocr/detect.ort', async route => {
    loading = true
    await gate.promise
    await route.continue()
  }, { times: 1 })
  const oldURL = await page.locator('.image-card img').first().getAttribute('src')
  await page.locator('#ocr-only').click()
  await expect.poll(() => loading).toBe(true)
  await selectFile(page, second)
  gate.resolve()
  await expect(page.locator('#inspector')).toBeHidden()
  expect(await page.locator('.image-card img').first().getAttribute('src')).not.toBe(oldURL)
  await page.evaluate(() => { window.testModel.pause = true })
  await page.locator('#read').click()
  await page.waitForFunction(() => window.testModel.calls.length === 1)
  await page.locator('#cancel').click()
  await page.evaluate(() => window.testModel.release())
  await expect(page.locator('#image-status')).toContainText('Cancelled')
  await expect(page.locator('#inspector')).toBeVisible()
  await page.locator('#translate-regions').click()
  await page.waitForFunction(() => window.testModel.calls.length === 2)
  await selectFile(page, first)
  await page.evaluate(() => window.testModel.release())
  await expect(page.locator('.review-row, .translation-back')).toHaveCount(0)
  await expect(page.locator('#read')).toBeEnabled()
  await expect(page.locator('#image-status')).toBeEmpty()
  await expectImage(page)
})

test('T14, T15 • failed-only retry, full overflow and editable copy (real OCR, translator shim)', async ({ page }) => {
  await open(page, 'shim')
  await page.locator('#image-tab').click()
  await selectFile(page, await makeFixture(page))
  await page.evaluate(() => { window.testModel.failAt = 2 })
  await page.locator('#read').click()
  await expect(page.locator('#image-status')).toContainText('1 failed', { timeout: 30000 })
  await expect(page.locator('.region-error:visible')).toContainText('retry')
  const before = await page.locator('.region-output').allTextContents()
  const calls = await page.evaluate(() => window.testModel.calls)
  await page.locator('#retry-failed').click()
  await expect(page.locator('#image-status')).toContainText('Ready')
  const after = await page.locator('.region-output').allTextContents()
  expect(await page.evaluate(() => window.testModel.calls)).toEqual([...calls, calls[1]])
  expect(after.filter((value, i) => value !== before[i])).toHaveLength(1)
  const first = page.locator('.review-row').first()
  const long = '很长的装备说明。'.repeat(90)
  await page.evaluate(text => navigator.clipboard.writeText(text), long)
  const editor = first.locator('.correct textarea')
  await editor.selectText()
  await editor.press('Control+v')
  await expect(editor).toHaveValue(long)
  await first.locator('.retry').click()
  const output = '[test en] ' + long
  await expect(first.locator('.region-output')).toHaveText(output)
  await expect(page.locator('.image-card .compact-label').first()).toHaveText('#1')
  await first.getByRole('button', { name: 'Copy translated region' }).click()
  await expectClipboard(page, output)
  await page.locator('#copy-all').click()
  await expectClipboard(page, [output, ...after.slice(1)].join('\n'))
  await first.locator('.select-region').click()
  await expect(page.locator('.image-card .is-selected')).toHaveCount(2)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('T14 • empty and damaged files preserve source, blurred input offers OCR recovery', async ({ page }) => {
  await open(page)
  await page.locator('#image-tab').click()
  await selectFile(page, await makeFixture(page))
  const status = page.locator('#image-status')
  await page.locator('#file').setInputFiles({ name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) })
  await expect(status).toContainText('empty')
  await page.locator('#file').setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('not an image') })
  await expect(status).toContainText(/valid PNG|damaged/)
  await expect(page.locator('#filename')).toHaveText('menu.png')
  await expectImage(page)
  const blurred = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 240
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#122636'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.filter = 'blur(18px)'
    ctx.fillStyle = '#a0cee2'
    ctx.font = '12px sans-serif'
    ctx.fillText('任务', 200, 125)
    return canvas.toDataURL().split(',')[1]
  })
  await selectFile(page, { name: 'blur.png', mimeType: 'image/png', buffer: Buffer.from(blurred, 'base64') })
  await page.locator('#ocr-only').click()
  await expect(status).toContainText(/No text found.*Crop.*Small text/i, { timeout: 30000 })
  await expect(page.locator('#filename')).toHaveText('blur.png')
  await expect(page.locator('#ocr-only')).toBeEnabled()
  await expect(page.locator('#crop')).toBeEnabled()
})

test('T15 • low-confidence flag and correction use an explicit inspector fixture', async ({ page }) => {
  await open(page)
  await page.evaluate(async () => {
    const { createInspector } = await import('/src/ui/regionInspector.js')
    const container = document.createElement('section')
    container.id = 'fixture'
    document.body.append(container)
    const region = { id: '1', sourceText: '仓库', correctedText: '仓库', confidence: 28 }
    const inspector = createInspector(container, {
      select() {}, edit(entry, value) { entry.correctedText = value }, retry() {},
    })
    inspector.update({ regions: [region], target: 'en' }, false)
  })
  await expect(page.locator('#fixture .confidence.low')).toHaveText('Review · OCR 28%')
  await page.locator('#fixture .correct textarea').fill('装备')
  await page.locator('#fixture .correct button').click()
  await expectClipboard(page, '装备')
})

test('T16, T17 • labeled keyboard navigation, state, mobile layout and motion preferences', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const starfield = () => page.locator('#sky canvas').last().evaluate(canvas => canvas.toDataURL())
  const still = await starfield()
  const input = page.getByRole('textbox', { name: 'Source text' })
  await input.fill('你们还玩吗？')
  await expect(input).toHaveAttribute('lang', 'zh-Hans')
  const text = page.getByRole('tab', { name: /^text$/i })
  const image = page.getByRole('tab', { name: /^image$/i })
  await text.press('ArrowRight')
  await expect(image).toBeFocused()
  await expect(image).toHaveCSS('outline-style', 'solid')
  await expect(image).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: 'Upload' })).toBeVisible()
  await selectFile(page, await makeFixture(page))
  await expect(page.getByRole('button', { name: /Original screenshot.*enlarge/ })).toBeVisible()
  await image.press('Home')
  await expect(input).toHaveValue('你们还玩吗？')
  await expect(text).toHaveAttribute('aria-selected', 'true')
  await text.press('End')
  await expectImage(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect((await starfield()) === still).toBe(true)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(async () => (await starfield()) !== still).toBe(true)
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('checkbox', { name: 'Motion' }).uncheck()
  expect((await starfield()) === still).toBe(true)
  await page.getByRole('checkbox', { name: 'Night sky' }).uncheck()
  await expect(page.locator('#sky')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#settings')).toBeFocused()
  await page.reload()
  await expect(page.locator('#sky')).toBeHidden()
  await expect(page.locator('#source')).toBeEditable()
})

test('T16 • Chrome accessibility tree follows keyboard focus across the viewer and inspector', async ({ page, context }) => {
  await open(page, 'shim')
  const cdp = await context.newCDPSession(page)
  await cdp.send('Accessibility.enable')
  async function focused(role, name) {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    return nodes.some(n => !n.ignored && n.role.value === role && name.test(n.name?.value) &&
      n.properties?.some(p => p.name === 'focused' && p.value.value))
  }
  await page.locator('#text-tab').press('ArrowRight')
  await expect.poll(() => focused('tab', /image/i)).toBe(true)
  await selectFile(page, await makeFixture(page))
  await page.locator('#read').click()
  await expect(page.locator('#image-status')).toContainText('4 translated · 1 unchanged', { timeout: 30000 })
  await page.locator('.image-card [data-variant=translated]').focus()
  await expect.poll(() => focused('button', /Translated screenshot/)).toBe(true)
  await page.keyboard.press('Enter')
  await expect.poll(() => focused('button', /Close preview/)).toBe(true)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect.poll(() => focused('button', /Inspect/)).toBe(true)
  await page.keyboard.press('Enter')
  await expect.poll(() => focused('textbox', /Correct OCR region 2/)).toBe(true)
  await expect(page.locator('.correct textarea').nth(1)).toHaveValue('设置')
  await cdp.detach()
})

test('Listen chooses the requested voice, stops and disables missing voices (speech shim)', async ({ page }) => {
  await page.addInitScript(() => {
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
    const speech = new EventTarget()
    speech.getVoices = () => [{ lang: 'zh-CN' }, { lang: 'en-US' }]
    speech.speak = utterance => { window.spoken = [utterance.voice.lang, utterance.text] }
    speech.cancel = () => { window.spoken = null }
    Object.defineProperty(window, 'speechSynthesis', { value: speech })
  })
  await open(page)
  await page.locator('#source').fill('你们还玩吗？')
  await page.locator('#source-listen').click()
  expect(await page.evaluate(() => window.spoken)).toEqual(['zh-CN', '你们还玩吗？'])
  await page.getByRole('button', {name: 'Stop speaking'}).click()
  expect(await page.evaluate(() => window.spoken)).toBeNull()
  await page.locator('#source').fill('Test phrase')
  await page.locator('#source-listen').click()
  expect(await page.evaluate(() => window.spoken)).toEqual(['en-US', 'Test phrase'])
  await page.locator('#image-tab').click()
  expect(await page.evaluate(() => window.spoken)).toBeNull()
  await page.evaluate(() => {
    speechSynthesis.getVoices = () => []
    speechSynthesis.dispatchEvent(new Event('voiceschanged'))
  })
  await page.locator('#text-tab').click()
  await expect(page.locator('#source-listen')).toBeDisabled()
  await expect(page.locator('#source-listen')).toHaveAttribute('title', /No en-US/)
})

test('T18 • history is bounded, copyable, restorable, removable and session-only (shim)', async ({ page }) => {
  await open(page, 'shim')
  const source = page.locator('#source')
  for (let i = 0; i < 31; i++) {
    await source.fill('Entry ' + i + ' <b>literal</b>')
    await source.press('Control+Enter')
    await expect(page.locator('#result')).toHaveValue('[test zh] Entry ' + i + ' <b>literal</b>')
  }
  await page.locator('#history').click()
  const rows = page.locator('.history-item')
  await expect(rows).toHaveCount(30)
  await expect(rows.locator('b')).toHaveCount(0)
  await expect(rows.last()).toContainText('Entry 1 <b>literal</b>')
  await rows.first().getByRole('button', { name: 'Copy translation' }).click()
  await expectClipboard(page, '[test zh] Entry 30 <b>literal</b>')
  await rows.first().getByRole('button', { name: 'Delete translation' }).click()
  await expect(rows).toHaveCount(29)
  await rows.first().getByRole('button', { name: 'Restore' }).click()
  await expect(source).toHaveValue('Entry 29 <b>literal</b>')
  await expect(page.locator('#result')).toHaveValue('[test zh] Entry 29 <b>literal</b>')
  await page.locator('#history').click()
  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(rows).toHaveCount(0)
  await page.keyboard.press('Escape')
  await source.fill('session check')
  await source.press('Control+Enter')
  await expect(page.locator('#result')).toHaveValue('[test zh] session check')
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('session check')
  await page.reload()
  await page.locator('#history').click()
  await expect(page.locator('#drawer')).toContainText('No translations yet')
})
