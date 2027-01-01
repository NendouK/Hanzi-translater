// Fixed, opt-in loopback bridge. Never accept a destination URL from a browser.
const root = 'http://127.0.0.1:5000'
const prefix = '/api/local-translation'
const maxBody = 64 * 1024
const allowed = new Set(['en', 'zh'])
// LibreTranslate 1.11 advertises zh-Hans; older releases advertise zh.
// Both accept the short zh code in /translate. Never map Traditional Chinese.
function appCode(code) {
  return typeof code === 'string' && code.toLowerCase() === 'zh-hans' ? 'zh' : code
}

function send(res, status, value) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.end(JSON.stringify(value))
}

async function body(req) {
  let total = 0
  const parts = []
  for await (const part of req) {
    total += part.length
    if (total > maxBody) throw Error('Request too large.')
    parts.push(part)
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'))
}

export function localTranslationMiddleware({ enabled = false, upstream = globalThis.fetch } = {}) {
  return async (req, res, next) => {
    const path = req.url?.split('?')[0]
    if (path !== prefix + '/languages' && path !== prefix + '/translate') return next()
    if (!enabled) return path.endsWith('/languages') && req.method === 'GET'
      ? send(res, 200, { enabled: false })
      : send(res, 404, { error: 'Local translator is disabled.' })
    // Only the local app origin may use the bridge; no wildcard CORS.
    const host = req.headers.host ?? ''
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host) ||
        req.headers['sec-fetch-site'] === 'cross-site') {
      return send(res, 403, { error: 'Local app origin required.' })
    }
    const languages = path.endsWith('/languages')
    if (req.method !== (languages ? 'GET' : 'POST')) return send(res, 405, { error: 'Method not allowed.' })
    let payload
    if (!languages) {
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
        return send(res, 415, { error: 'Text JSON required.' })
      }
      try {
        payload = await body(req)
        if (!payload || Object.keys(payload).length !== 3 ||
            typeof payload.q !== 'string' || payload.q.length > 16000 || !payload.q.trim() ||
            !allowed.has(payload.source) || !allowed.has(payload.target) || payload.source === payload.target) {
          throw Error('Invalid text or language pair.')
        }
      } catch {
        if (!res.destroyed) send(res, 400, { error: 'Invalid text or language pair.' })
        return
      }
    }
    const controller = new AbortController()
    const abort = () => controller.abort()
    res.on('close', abort)
    const timeout = setTimeout(abort, languages ? 5000 : 120000)
    try {
      const result = await upstream(root + (languages ? '/languages' : '/translate'), {
        method: languages ? 'GET' : 'POST',
        redirect: 'error',
        signal: controller.signal,
        ...(languages ? {} : {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: payload.q, source: payload.source, target: payload.target, format: 'text' }),
        }),
      })
      if (!result.ok) throw Error('Service error.')
      const data = await result.json()
      if (languages) {
        if (!Array.isArray(data)) throw Error('Invalid service response.')
        const pairs = data.filter(x => allowed.has(appCode(x?.code))).map(x => ({
          code: appCode(x.code),
          targets: Array.isArray(x.targets) ? x.targets.map(appCode).filter(y => allowed.has(y)) : [],
        }))
        if (!res.destroyed) send(res, 200, pairs)
      } else {
        if (typeof data?.translatedText !== 'string' || !data.translatedText.trim()) throw Error('No translation.')
        if (!res.destroyed) send(res, 200, { translatedText: data.translatedText })
      }
    } catch {
      if (!res.destroyed) send(res, 503, { error: 'Local LibreTranslate is unavailable. Check it is running on port 5000 with English and Chinese models.' })
    } finally {
      clearTimeout(timeout)
      res.off('close', abort)
    }
  }
}

export function localTranslationPlugin() {
  const middleware = localTranslationMiddleware({ enabled: process.env.HANZI_LOCAL_TRANSLATOR === '1' })
  return {
    name: 'hanzi-local-translation',
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) },
  }
}
