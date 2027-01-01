import { needsTranslation, pairFor } from './language.js'
import { localAvailability, createLocalEngine, localName } from './localTranslation.js'

const unavailable = 'The browser cannot use this language pair. Check free disk space, device support and browser policies.'

function optionsFor({ source, target }) {
  if (pairFor(source).target !== target) throw new Error('Choose a different target language.')
  // Chrome lists zh for Chinese and a separate zh-Hant for Traditional.
  const codes = { en: 'en', 'zh-Hans': 'zh' }
  return { sourceLanguage: codes[source], targetLanguage: codes[target] }
}

function nativeAPI() {
  if (!globalThis.isSecureContext) {
    throw new Error('Translation needs a secure page. Use localhost or HTTPS in desktop Chrome or Edge.')
  }
  const api = globalThis.Translator
  if (!api?.availability || !api.create) {
    throw new Error('Translator unavailable. Open this page in desktop Chrome 138+ or Edge 148+, or enable local LibreTranslate.')
  }
  return api
}

function explain(error, fallback) {
  const messages = {
    NotSupportedError: unavailable,
    NotAllowedError: 'Click Translate to start the model. If blocked, check browser download permissions.',
    SecurityError: 'Open Hanzi directly in desktop Chrome or Edge and check browser permissions.',
    InvalidStateError: 'Return to this tab and retry. Reload if the browser translator is still unavailable.',
    NetworkError: 'Model download failed. Check your connection and retry.',
    QuotaExceededError: 'The translator reached its input limit. Divide the longest phrase into shorter lines.',
  }
  return new Error(messages[error.name] ?? fallback)
}

// Find a natural boundary near the midpoint. Try words only when a single
// sentence exceeds the model budget. Never silently cut a word or code point.
function splitPoint(text, source) {
  for (const granularity of ['sentence', 'word']) {
    let best = 0
    for (const { index } of new Intl.Segmenter(source, { granularity }).segment(text)) {
      if (Math.abs(text.length / 2 - index) < Math.abs(text.length / 2 - best)) best = index
      if (index >= text.length / 2) break
    }
    if (best) return best
  }
  return 0
}

async function translateLine(engine, line, source, signal) {
  signal?.throwIfAborted()
  const text = line.trim()
  if (!needsTranslation(text, source)) return line
  let result
  try {
    if (Number.isFinite(engine.inputQuota) && engine.measureInputUsage &&
        await engine.measureInputUsage(text, { signal }) > engine.inputQuota) {
      throw new DOMException('Input exceeds model quota', 'QuotaExceededError')
    }
    signal?.throwIfAborted()
    result = await engine.translate(text, { signal })
    signal?.throwIfAborted()
  } catch (error) {
    signal?.throwIfAborted()
    const cut = error.name === 'QuotaExceededError' && splitPoint(text, source)
    if (!cut && engine.local) throw error
    if (!cut) throw explain(error, 'The browser could not translate this text. Try again or shorten it.')
    const left = await translateLine(engine, text.slice(0, cut), source, signal)
    const right = await translateLine(engine, text.slice(cut), source, signal)
    result = left + right
  }
  if (!result?.trim()) throw new Error('The translator returned no translation. Check the source text and retry.')
  return line.replace(text, () => result.trim())
}

export class TranslationProvider {
  // There are exactly two pairs. The source uniquely identifies each one.
  #engines = new Map()
  #loading = new Map()
  #kind = new Map()
  #fetcher

  constructor({ fetcher = globalThis.location ? globalThis.fetch.bind(globalThis) : null } = {}) {
    this.#fetcher = fetcher
  }

  engineName(pair) {
    return this.#kind.get(pair.source) === 'local' ? localName : 'Browser Translator'
  }

  async #select(pair, signal) {
    const options = optionsFor(pair)
    let nativeError, status
    try {
      status = await nativeAPI().availability(options)
      if (status !== 'unavailable') {
        return { status, kind: 'native' }
      }
    } catch (error) {
      nativeError = error
    }
    signal?.throwIfAborted()
    // No silent network service or data sent: only the opt-in local bridge
    // can return an available pair; its /languages request has no user text.
    const local = await localAvailability(options, this.#fetcher, signal)
    if (local) return { status: local, kind: 'local' }
    if (nativeError) throw nativeError
    return { status, kind: 'native' }
  }

  async availability(pair) {
    optionsFor(pair)
    const key = pair.source
    if (this.#engines.has(key) && this.#kind.get(key) === 'native') return 'available'
    const choice = this.#engines.has(key)
      ? { kind: 'local', status: await localAvailability(optionsFor(pair), this.#fetcher) }
      : await this.#select(pair)
    this.#kind.set(key, choice.kind)
    return choice.status ?? 'unavailable'
  }

  async #load(pair, { controller, listeners }) {
    const { signal } = controller
    const { status, kind } = await this.#select(pair, signal)
    signal.throwIfAborted()
    this.#kind.set(pair.source, kind)
    if (kind === 'local') {
      const engine = createLocalEngine(optionsFor(pair), this.#fetcher)
      engine.local = true
      this.#engines.set(pair.source, engine)
      return
    }
    if (status === 'unavailable') throw new Error(unavailable)
    if (status !== 'available' && globalThis.navigator?.userActivation?.isActive === false) {
      throw new Error('Click Translate to let the browser download the language model.')
    }
    let engine
    try {
      engine = await nativeAPI().create({
        ...optionsFor(pair),
        signal,
        monitor(monitor) {
          monitor.addEventListener('downloadprogress', ({ loaded }) => {
            for (const listener of listeners) listener(loaded)
          })
        },
      })
    } catch (error) {
      signal.throwIfAborted()
      if (error.name === 'QuotaExceededError') throw new Error('Free disk space for the browser model and retry.')
      throw explain(error, 'Model setup failed. Check free disk space and network access, then retry.')
    }
    if (signal.aborted) engine.destroy()
    signal.throwIfAborted()
    this.#engines.set(pair.source, engine)
  }

  async prepare(pair, onProgress, signal) {
    signal?.throwIfAborted()
    optionsFor(pair)
    const key = pair.source
    if (this.#engines.has(key)) return

    // Text and Image may need the same download. A create() signal also
    // destroys the finished translator, so never give Chrome a job's signal.
    let job = this.#loading.get(key)
    if (!job) {
      job = { controller: new AbortController(), listeners: new Set() }
      this.#loading.set(key, job)
      job.promise = this.#load(pair, job).finally(() => {
        if (this.#loading.get(key) === job) this.#loading.delete(key)
      })
    }
    const notify = fraction => onProgress?.(fraction)
    job.listeners.add(notify)
    const cancel = () => {
      job.listeners.delete(notify)
      if (!job.listeners.size && !this.#engines.has(key)) {
        if (this.#loading.get(key) === job) this.#loading.delete(key)
        job.controller.abort()
      }
    }
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      await job.promise
      signal?.throwIfAborted()
    } finally {
      job.listeners.delete(notify)
      signal?.removeEventListener('abort', cancel)
    }
  }

  async translate(text, pair, signal) {
    signal?.throwIfAborted()
    optionsFor(pair)
    const engine = this.#engines.get(pair.source)
    if (!engine) throw new Error('Click Translate to start the browser or local language model.')
    const pieces = text.split(/(\r\n?|\n)/u)
    for (let i = 0; i < pieces.length; i += 2) {
      pieces[i] = await translateLine(engine, pieces[i], pair.source, signal)
    }
    signal?.throwIfAborted()
    return pieces.join('')
  }

  dispose() {
    for (const job of this.#loading.values()) job.controller.abort()
    this.#loading.clear()
    for (const engine of this.#engines.values()) engine.destroy()
    this.#engines.clear()
    this.#kind.clear()
  }
}
