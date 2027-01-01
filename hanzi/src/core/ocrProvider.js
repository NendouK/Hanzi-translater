import { MAX_PIXELS } from './imageImport.js'

// Floor the start and ceil the exclusive end so fractional drags include edge pixels.
export function readingArea(source, crop, preset) {
  const box = crop ?? { x: 0, y: 0, width: source.width, height: source.height }
  const x = Math.max(0, Math.floor(box.x))
  const y = Math.max(0, Math.floor(box.y))
  const width = Math.min(source.width, Math.ceil(box.x + box.width)) - x
  const height = Math.min(source.height, Math.ceil(box.y + box.height)) - y
  const scale = preset === 'small' ? 2 : 1
  if (!(width > 0 && height > 0)) throw new Error('Select a larger area of the screenshot.')
  if (width * height * scale ** 2 > MAX_PIXELS) {
    throw new Error('For 2× OCR, crop to 6.25 megapixels or less, or use the default preset.')
  }
  return { x, y, width, height, scale }
}

async function workingCopy(image, { x, y, width, height, scale }) {
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  try {
    // The browser has already applied orientation. Encode only the selected pixels, losslessly.
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Cannot create OCR image')
    return blob
  } finally {
    canvas.width = canvas.height = 0
  }
}

function splitLine(line) {
  const words = (line.words ?? []).filter(word => word.text?.trim() && word.bbox)
  if (!words.length) return line.text?.trim() && line.bbox ? [[line]] : []
  words.sort((a, b) => a.bbox.x0 - b.bbox.x0)
  const groups = []
  let previous
  for (const word of words) {
    // One Tesseract line may span several columns. Look for gaps larger than a glyph.
    const box = word.bbox
    const gap = previous && box.x0 - previous.x1
    if (!previous || gap > 1.3 * Math.max(box.y1 - box.y0, previous.y1 - previous.y0)) {
      groups.push([])
    }
    groups.at(-1).push(word)
    previous = box
  }
  return groups
}

function normalize(words, area) {
  // Undo the temporary scale *before* adding the crop offset. Keep each box
  // inside the original selection, even when OCR reports overshooting edges.
  const left = Math.max(0, Math.floor(Math.min(...words.map(w => w.bbox.x0)) / area.scale))
  const top = Math.max(0, Math.floor(Math.min(...words.map(w => w.bbox.y0)) / area.scale))
  const right = Math.min(area.width, Math.ceil(Math.max(...words.map(w => w.bbox.x1)) / area.scale))
  const bottom = Math.min(area.height, Math.ceil(Math.max(...words.map(w => w.bbox.y1)) / area.scale))
  if (!(right > left && bottom > top)) return null

  const sourceText = words.map(word => word.text.trim()).join(' ')
    .replace(/(\p{Script=Han})\s+(?=\p{Script=Han})/gu, '$1')
    .replace(/\s+([，。！？；：、,.!?;:])/gu, '$1')
  const scores = words.map(w => w.confidence).filter(n => Number.isFinite(n) && n >= 0 && n <= 100)
  return {
    bbox: { x: area.x + left, y: area.y + top, width: right - left, height: bottom - top },
    sourceText,
    correctedText: sourceText,
    confidence: scores.length ? Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length) : null,
    translatedText: '',
    status: 'pending',
    error: '',
  }
}

export function normalizeRegions(blocks, area) {
  const regions = []
  for (const block of blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        for (const words of splitLine(line)) {
          const region = normalize(words, area)
          if (region) regions.push({ id: String(regions.length + 1), ...region })
        }
      }
    }
  }
  return regions
}

export class OcrProvider {
  #session = null

  async #load(session) {
    const { default: tesseract } = await import('tesseract.js')
    if (session !== this.#session) return
    const { createWorker, OEM, PSM } = tesseract
    session.psm = PSM
    const base = new URL('/ocr', location.href).href
    // With Tesseract.js 7, putting English second caused a language-load error in a mixed test.
    const worker = await createWorker(['eng', 'chi_sim'], OEM.LSTM_ONLY, {
      workerPath: base + '/worker.min.js',
      workerBlobURL: false,
      // The bundled Chinese model includes layout settings absent from the slim
      // core. Load the full core to accept them, still recognizing with LSTM only.
      legacyCore: true,
      corePath: base,
      langPath: base,
      cacheMethod: 'none',
      logger({ status, progress }) {
        if (status === 'loading language traineddata') session.progress?.('Loading OCR model', progress)
        if (status === 'recognizing text') session.progress?.('Recognizing', progress)
      },
      // Some language initialization failures only reach this callback.
      errorHandler: error => session.reject?.(error),
    })
    if (session !== this.#session) return worker.terminate()
    session.worker = worker
    worker.worker.addEventListener('error', event => session.reject?.(event.error))
  }

  async recognize(source, { crop, preset = 'default', onProgress, signal } = {}) {
    signal?.throwIfAborted()
    if (this.#session?.reject) this.dispose()
    const area = readingArea(source, crop, preset)
    const session = this.#session ??= {}
    session.progress = onProgress
    // Terminating a worker does not settle a pending recognize() promise.
    // Race each step against cancellation so the caller can always recover.
    const stopped = new Promise((_, reject) => { session.reject = reject })
    const cancel = () => session.reject?.(new DOMException('OCR cancelled', 'AbortError'))
    signal?.addEventListener('abort', cancel, { once: true })
    const timeout = setTimeout(() => session.reject?.(new Error('OCR timeout')), 180_000)
    try {
      if (!session.worker) {
        onProgress?.('Loading OCR model', null)
        await Promise.race([this.#load(session), stopped])
      }
      onProgress?.('Recognizing', 0)
      const input = await Promise.race([workingCopy(source.image, area), stopped])
      const mode = preset === 'sparse' ? session.psm.SPARSE_TEXT : session.psm.SINGLE_BLOCK
      const result = await Promise.race([
        session.worker.recognize(input, { tessedit_pageseg_mode: mode }, { blocks: true, text: false }),
        stopped,
      ])
      return normalizeRegions(result.data.blocks, area)
    } catch (error) {
      if (session === this.#session) this.dispose()
      if (error?.name === 'AbortError') throw error
      if (!session.worker) throw new Error('OCR models failed to load. Check the local server and retry.')
      throw new Error('OCR failed. Try a smaller crop or a clearer screenshot.')
    } finally {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', cancel)
      session.progress = session.reject = null
    }
  }

  dispose() {
    this.#session?.reject?.(new DOMException('OCR cancelled', 'AbortError'))
    this.#session?.worker?.terminate()
    this.#session = null
  }
}
