import assert from 'node:assert/strict'
import test from 'node:test'
import { detectSource, pairFor } from '../src/core/language.js'
import { TranslationProvider } from '../src/core/translationProvider.js'
import { TranslationQueue } from '../src/core/translationQueue.js'

const en = pairFor('en')
const zh = pairFor('zh-Hans')

// This adapter only checks wiring. Its output cannot verify a language model.
function mockChrome(t, overrides = {}) {
  const calls = []
  const engine = {
    translate: async text => '[' + text + ']',
    destroy: t.mock.fn(),
  }
  globalThis.isSecureContext = true
  globalThis.Translator = {
    availability: async options => {
      calls.push(options)
      return 'downloadable'
    },
    create: async ({ sourceLanguage, targetLanguage, monitor }) => {
      calls.push({ sourceLanguage, targetLanguage })
      monitor({ addEventListener(name, fn) {
        assert.equal(name, 'downloadprogress')
        fn({ loaded: 0.6 })
      } })
      return engine
    },
    ...overrides,
  }
  t.after(() => {
    delete globalThis.Translator
    delete globalThis.isSecureContext
  })
  return { calls, engine, provider: new TranslationProvider() }
}

test('script heuristic defers short, mixed or identifier input to manual direction', () => {
  assert.equal(detectSource('Are you still playing?'), 'en')
  assert.equal(detectSource('你们还玩吗？'), 'zh-Hans')
  assert.equal(detectSource('@Player007 等我一下'), 'zh-Hans')
  for (const text of ['你', 'OK', '123', 'AK-47', '@Nova', 'Good 早上好', '', '🙌']) {
    assert.equal(detectSource(text), null)
  }
  assert.throws(() => pairFor('ja'))
})

test('Chrome receives en and zh, reports progress and reuses a model for each pair', async t => {
  const { calls, engine, provider } = mockChrome(t)
  const progress = []
  const cancel = new AbortController()
  await Promise.all([
    provider.prepare(en, value => progress.push(value), cancel.signal),
    provider.prepare(en),
  ])
  cancel.abort()
  await provider.prepare(en)
  assert.equal(await provider.availability(en), 'available')
  await provider.prepare(zh)
  const forward = { sourceLanguage: 'en', targetLanguage: 'zh' }
  const reverse = { sourceLanguage: 'zh', targetLanguage: 'en' }
  assert.deepEqual(calls, [forward, forward, reverse, reverse])
  assert.deepEqual(progress, [0.6])
  await assert.rejects(provider.prepare({ source: 'en', target: 'ja' }))
  provider.dispose()
  assert.equal(engine.destroy.mock.callCount(), 2)
})

test('unsupported context, unavailable model and download failure never synthesize output', async t => {
  const { provider } = mockChrome(t, { availability: async () => 'unavailable' })
  assert.equal(await provider.availability(zh), 'unavailable')
  await assert.rejects(provider.prepare(zh), /disk space/)
  await assert.rejects(provider.translate('设置', zh), /language model/)
  globalThis.Translator.availability = async () => 'downloadable'
  globalThis.Translator.create = async () => { throw new DOMException('offline', 'NetworkError') }
  await assert.rejects(provider.prepare(zh), /connection/)
  delete globalThis.Translator
  await assert.rejects(provider.availability(zh), /desktop Chrome/)
  globalThis.isSecureContext = false
  await assert.rejects(provider.availability(zh), /localhost/)
})

test('cancelling an old download cannot replace the next model instance', async t => {
  const stale = Promise.withResolvers()
  const started = Promise.withResolvers()
  const { provider } = mockChrome(t)
  const create = globalThis.Translator.create
  globalThis.Translator.create = async () => {
    started.resolve()
    return stale.promise
  }
  const cancel = new AbortController()
  const first = provider.prepare(en, null, cancel.signal)
  await started.promise
  cancel.abort()
  globalThis.Translator.create = create
  await provider.prepare(en)
  const destroy = t.mock.fn()
  stale.resolve({ destroy })
  await assert.rejects(first, { name: 'AbortError' })
  assert.equal(destroy.mock.callCount(), 1)
  assert.equal(await provider.translate('Hello', en), '[Hello]')
})

test('text preserves whitespace, numbers, handles, weapon IDs and already-target lines', async t => {
  const { provider } = mockChrome(t)
  await provider.prepare(en)
  await provider.prepare(zh)
  assert.equal(await provider.translate('  Are you there?\r\n\nAK-47\n@name\n123\n设置\n HUD ', en),
    '  [Are you there?]\r\n\nAK-47\n@name\n123\n设置\n [HUD] ')
  assert.equal(await provider.translate('任务\nFPS 123\n活动', zh), '[任务]\nFPS 123\n[活动]')
})

test('input quota splits at sentence boundaries and rejects indivisible excess text', async t => {
  const { provider, engine } = mockChrome(t)
  await provider.prepare(en)
  engine.inputQuota = 9
  engine.measureInputUsage = async text => text.length
  assert.equal(await provider.translate('Hello! Goodbye!', en), '[Hello!] [Goodbye!]')
  await assert.rejects(provider.translate('abcdefghijklmnop', en), /input limit/)
  engine.inputQuota = Infinity
  engine.translate = async text => {
    if (text.length > 9) throw new DOMException('too long', 'QuotaExceededError')
    return text
  }
  assert.equal(await provider.translate('Hello everyone', en), 'Hello everyone')
})

function region(id, correctedText) {
  return { id, correctedText, status: 'pending', translatedText: '' }
}

test('queue is sequential and direction-aware, isolates failures, and retries edited regions', async () => {
  let busy = false
  const calls = []
  const queue = new TranslationQueue({ async translate(text) {
    if (busy) throw new Error('overlap')
    busy = true
    calls.push(text)
    await Promise.resolve()
    busy = false
    if (text === '错') throw new Error('retry')
    return '[' + text + ']'
  } })
  const items = [region('a', '设置 Play'), region('b', '错'), region('c', '设置 Play')]
  const progress = []
  await queue.run(items, zh, { onChange: (n, total, row) => progress.push([n, total, row.id]) })
  assert.deepEqual(progress, [[1, 3, 'a'], [2, 3, 'b'], [3, 3, 'c']])
  assert.deepEqual(calls, ['设置 Play', '错'])
  assert.deepEqual(items.map(item => item.status), ['done', 'error', 'done'])
  items[1].correctedText = '仓库'
  await queue.run(items.filter(item => item.status === 'error'), zh)
  assert.deepEqual(items.map(item => item.translatedText), ['[设置 Play]', '[仓库]', '[设置 Play]'])
  await queue.run([items[0]], en)
  queue.clear()
  await queue.run([items[2]], zh)
  assert.deepEqual(calls, ['设置 Play', '错', '仓库', '设置 Play', '设置 Play'])
})

test('cancelled, edited and superseded queue jobs cannot overwrite another result', async () => {
  const old = Promise.withResolvers()
  const queue = new TranslationQueue({ translate: text => text === '旧' ? old.promise : '[new]' })
  const item = region('a', '旧')
  const first = queue.run([item], zh)
  item.correctedText = '新'
  await queue.run([item], zh)
  old.resolve('stale')
  await first
  assert.equal(item.translatedText, '[new]')
  const other = region('b', '旧')
  const edit = queue.run([other], zh)
  other.correctedText = '改'
  await edit
  assert.equal(other.status, 'pending')
  const control = new AbortController()
  const cancelled = queue.run([other], zh, { signal: control.signal })
  control.abort()
  await assert.rejects(cancelled, { name: 'AbortError' })
  assert.equal(other.translatedText, '')
})
