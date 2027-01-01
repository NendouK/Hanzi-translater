import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { TranslationProvider } from '../src/core/translationProvider.js'
import { pairFor } from '../src/core/language.js'
import { localTranslationMiddleware } from '../tools/localTranslationMiddleware.js'

const pairs = [{ code: 'en', targets: ['zh'] }, { code: 'zh', targets: ['en'] }]
const json = (body, status = 200) => Response.json(body, { status })
const en = pairFor('en')
const zh = pairFor('zh-Hans')

test('local fallback only sends text after opt-in; probes are content-free', async () => {
  const calls = []
  const provider = new TranslationProvider({ fetcher: async (url, opts) => {
    calls.push([url, opts.method || 'GET', opts.body && JSON.parse(opts.body)])
    if (url.endsWith('languages')) return json(pairs)
    return json({ translatedText: opts.body.includes('"target":"zh"') ? '你们还玩吗？' : 'Are you still playing?' })
  } })
  assert.equal(await provider.availability(en), 'available')
  assert.equal(provider.engineName(en), 'Local LibreTranslate')
  await provider.prepare(en)
  await provider.prepare(zh)
  assert.equal(await provider.translate('Are you still playing?', en), '你们还玩吗？')
  assert.equal(await provider.translate('你们还玩吗？', zh), 'Are you still playing?')
  const posts = calls.filter(c => c[1] === 'POST')
  assert.deepEqual(posts.map(c => c[2]), [
    { q: 'Are you still playing?', source: 'en', target: 'zh' },
    { q: '你们还玩吗？', source: 'zh', target: 'en' },
  ])
  assert.ok(calls.filter(c => c[1] === 'GET').every(c => c[2] === undefined))
  provider.dispose()
})

test('native provider wins; no request to loopback when native pair is ready', async t => {
  globalThis.isSecureContext = true
  globalThis.Translator = {
    availability: async () => 'available',
    create: async () => ({ translate: async () => '你好', destroy() {} }),
  }
  t.after(() => { delete globalThis.isSecureContext; delete globalThis.Translator })
  const fetcher = t.mock.fn()
  const provider = new TranslationProvider({ fetcher })
  await provider.prepare(en)
  assert.equal(await provider.translate('Hello', en), '你好')
  assert.equal(provider.engineName(en), 'Browser Translator')
  assert.equal(fetcher.mock.callCount(), 0)
  provider.dispose()
})

test('disabled, missing model, stopped service and cancellation are honest', async () => {
  let response = json({ enabled: false })
  const fetcher = async (url, opts) => {
    opts.signal?.throwIfAborted()
    return response.clone()
  }
  const provider = new TranslationProvider({ fetcher })
  await assert.rejects(provider.prepare(en), /desktop Chrome/)
  response = json([{ code: 'en', targets: [] }])
  await assert.rejects(provider.prepare(en), /missing this language pair/)
  response = json(pairs)
  await provider.prepare(en)
  response = json({}, 503)
  await assert.rejects(provider.translate('Hello', en), /Local LibreTranslate failed/)
  await assert.rejects(provider.availability(en), /unavailable/)
  const c = new AbortController()
  c.abort()
  await assert.rejects(provider.translate('Hello', en, c.signal), { name: 'AbortError' })
  provider.dispose()
})

test('HTTP bridge blocks disabled and cross-origin requests, forwards only validated text to fixed port', async t => {
  let calls = []
  const upstream = async (url, opts) => {
    calls.push([url, opts.method, opts.body && JSON.parse(opts.body)])
    return json(url.endsWith('languages') ? [{ code: 'en', targets: ['zh-Hans', 'zh-Hant'] }, { code: 'zh-Hans', targets: ['en'] }, { code: 'zh-Hant', targets: ['en'] }] : { translatedText: '你好', ignored: 'unneeded' })
  }
  let middleware = localTranslationMiddleware({ enabled: false, upstream })
  const server = createServer((req, res) => middleware(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const root = 'http://127.0.0.1:' + server.address().port + '/api/local-translation'
  const post = (body, headers = {}) => fetch(root + '/translate', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  })
  assert.deepEqual(await (await fetch(root + '/languages')).json(), { enabled: false })
  assert.equal((await post({ q: 'Hello', source: 'en', target: 'zh' })).status, 404)
  assert.equal(calls.length, 0)
  middleware = localTranslationMiddleware({ enabled: true, upstream })
  assert.equal((await post({ q: 'Hello', source: 'en', target: 'zh' }, { Origin: 'https://other.invalid' })).status, 403)
  assert.equal((await post({ q: 'Hello', source: 'en', target: 'zh', screenshot: 'pixels' })).status, 400)
  assert.equal((await post({ q: 'Hello', source: 'en', target: 'ja' })).status, 400)
  assert.equal(calls.length, 0)
  assert.deepEqual(await (await fetch(root + '/languages')).json(), pairs)
  assert.deepEqual(await (await post({ q: 'Hello', source: 'en', target: 'zh' })).json(), { translatedText: '你好' })
  assert.deepEqual(calls, [
    ['http://127.0.0.1:5000/languages', 'GET', undefined],
    ['http://127.0.0.1:5000/translate', 'POST', { q: 'Hello', source: 'en', target: 'zh', format: 'text' }],
  ])
})
