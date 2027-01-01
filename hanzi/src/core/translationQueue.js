import { needsTranslation } from './language.js'

// Keep source-free labels and doubtful OCR out of automatic overlays.
// The inspector still exposes the text for correction or explicit retry.
export function regionState(region, source) {
  const text = region.correctedText.trim()
  if (!needsTranslation(text, source)) return 'unchanged'
  if (region.correctedText !== region.sourceText || region.confidence == null) return 'pending'
  const isolated = text.match(source === 'en' ? /\p{Script=Latin}/gu : /\p{Script=Han}/gu)?.length === 1
  if (region.confidence < (isolated ? 90 : 70)) return 'review'
  return 'pending'
}

export function summarize(regions) {
  const counts = { done: 0, unchanged: 0, review: 0, pending: 0, error: 0 }
  for (const { status } of regions) counts[status]++
  const parts = [counts.done + ' translated']
  if (counts.unchanged) parts.push(counts.unchanged + ' unchanged')
  if (counts.review) parts.push(counts.review + ' need review')
  if (counts.pending) parts.push(counts.pending + ' pending')
  if (counts.error) parts.push(counts.error + ' failed. Review the marked regions and retry.')
  return (counts.done && !counts.error ? 'Ready · ' : '') + parts.join(' · ')
}

// Only successful OCR-region translations enter this in-memory cache.
// The caller passes the exact subset to run (e.g. just failed regions).
export class TranslationQueue {
  #provider
  #cache = new Map()
  #revision = 0

  constructor(provider) {
    this.#provider = provider
  }

  clear() {
    this.#revision++
    this.#cache.clear()
  }

  async run(regions, pair, { signal, onChange } = {}) {
    const revision = ++this.#revision
    let completed = 0
    for (const region of regions) {
      signal?.throwIfAborted()
      if (revision !== this.#revision) return
      const text = region.correctedText
      const key = JSON.stringify([pair.source, pair.target, text])
      region.status = 'translating'
      region.error = ''
      let output = this.#cache.get(key)
      let failure
      try {
        if (!text.trim()) throw new Error('Enter text for this region before retrying.')
        if (!needsTranslation(text, pair.source)) output = text
        else output ??= await this.#provider.translate(text, pair, signal)
        if (!output?.trim()) throw new Error('No translation returned. Review this region and retry.')
      } catch (error) {
        failure = error.message || 'Translation failed. Retry this region.'
      }

      // Some engines finish even after cancellation. Check before writing
      // either a result or an error into a new image or corrected region.
      if (revision !== this.#revision) return
      if (signal?.aborted || region.correctedText !== text) {
        if (region.status === 'translating') region.status = 'pending'
        signal?.throwIfAborted()
      } else if (failure) {
        region.status = 'error'
        region.error = failure
      } else if (output.trim() === text.trim()) {
        region.translatedText = ''
        region.status = 'unchanged'
      } else {
        if (!this.#cache.has(key) && this.#cache.size >= 500) {
          this.#cache.delete(this.#cache.keys().next().value)
        }
        this.#cache.set(key, output)
        region.translatedText = output
        region.status = 'done'
      }
      onChange?.(++completed, regions.length, region)
    }
  }
}
