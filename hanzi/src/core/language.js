// A script hint for our two-language UI. Han alone cannot identify a variant.
export function detectSource(text) {
  const sample = text.replace(/(?:https?:\/\/|@)\S+/gu, '')
  const han = sample.match(/\p{Script=Han}/gu)?.length ?? 0
  const latin = sample.match(/\p{Script=Latin}/gu)?.length ?? 0
  if (han >= 2 && !latin) return 'zh-Hans'
  if (latin >= 3 && !han && !isIdentifier(sample.trim())) return 'en'
  return null
}

export function pairFor(source) {
  if (source === 'zh-Hans') return { source, target: 'en' }
  if (source === 'en') return { source, target: 'zh-Hans' }
  throw new Error('Choose English or Simplified Chinese.')
}

// Keep standalone handles, URLs and equipment IDs intact. Send sentences
// as a whole so their grammar and context survive the trip through Chrome.
function isIdentifier(value) {
  return /^(?:[@#]\S+|https?:\/\/\S+|(?=.*[\d_])[a-z\d_.-]+)$/iu.test(value)
}

export function needsTranslation(text, source) {
  const hasSource = source === 'en' ? /\p{Script=Latin}/u : /\p{Script=Han}/u
  return hasSource.test(text) && !isIdentifier(text)
}
