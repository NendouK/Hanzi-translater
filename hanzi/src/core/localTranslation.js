const root = '/api/local-translation'
export const localName = 'Local LibreTranslate'

export async function localAvailability(options, fetcher, signal) {
  // No browser-local service, no content upload and no hosted fallback.
  if (!fetcher) return null
  let response
  try {
    response = await fetcher(root + '/languages', { signal, cache: 'no-store', credentials: 'same-origin' })
  } catch {
    signal?.throwIfAborted()
    return null
  }
  if (response.status === 404 || !response.headers.get('content-type')?.includes('application/json')) return null
  if (!response.ok) throw Error('Local LibreTranslate is unavailable. Start it on port 5000 and retry.')
  const languages = await response.json()
  if (languages?.enabled === false) return null
  if (!Array.isArray(languages) || !languages.some(x => x.code === options.sourceLanguage && x.targets?.includes(options.targetLanguage))) {
    throw Error('Local LibreTranslate is missing this language pair. Install English and Chinese models and retry.')
  }
  return 'available'
}

export function createLocalEngine(options, fetcher) {
  return {
    inputQuota: 4000,
    measureInputUsage: text => text.length,
    async translate(text, { signal } = {}) {
      const response = await fetcher(root + '/translate', {
        method: 'POST', signal, cache: 'no-store', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: text, source: options.sourceLanguage, target: options.targetLanguage }),
      })
      if (!response.ok) throw Error('Local LibreTranslate failed. Check the service and retry.')
      const data = await response.json()
      if (typeof data?.translatedText !== 'string' || !data.translatedText.trim()) throw Error('Local LibreTranslate returned no translation.')
      return data.translatedText
    },
    destroy() {},
  }
}
