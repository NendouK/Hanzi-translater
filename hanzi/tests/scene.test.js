import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeLine, detectLines, readingOrder } from '../src/core/sceneText.js'
import { regionState, summarize, TranslationQueue } from '../src/core/translationQueue.js'
import { pairFor } from '../src/core/language.js'

// Synthetic detector output. A block represents a high-probability text core.
function detectorMap(width, height, blocks) {
  const map = new Float32Array(width * height)
  for (const [x, y, w, h, probability = .95] of blocks) {
    for (let row = y; row < y + h; row++) {
      const start = row * width + x
      map.fill(probability, start, start + w)
    }
  }
  return map
}

test('scene detection restores crop offsets and separate axis scales, including the last pixel', () => {
  const map = detectorMap(20, 12, [[0, 0, 4, 4], [16, 8, 4, 4]])
  const area = { x: 101, y: 203, width: 50, height: 36 }
  // Each 4×4 block expands by 1.55 detector pixels before clamping to the crop.
  assert.deepEqual(detectLines(map, 20, 12, area), [
    { x: 101, y: 203, width: 14, height: 17 },
    { x: 137, y: 222, width: 14, height: 17 },
  ])
})

test('scene detection joins diagonal neighbors and rejects weak cores, dots and thin rules', () => {
  const area = { x: 0, y: 0, width: 32, height: 20 }
  const map = detectorMap(32, 20, [
    [1, 1, 3, 2], [4, 3, 3, 2],   // Same label, touching only at a corner.
    [7, 3, 6, 1, .2], [13, 1, 5, 4], // A weak bridge must not join columns.
    [1, 10, 5, 5, .45], [12, 10, 3, 3], [20, 10, 10, 2],
  ])
  assert.deepEqual(detectLines(map, 32, 20, area, 0), [
    { x: 1, y: 1, width: 6, height: 4 },
    { x: 13, y: 1, width: 5, height: 4 },
  ])
  assert.deepEqual(detectLines(new Float32Array(640), 32, 20, area), [])
})

test('reading order handles uneven baselines and keeps rows separate', () => {
  const line = (text, x, y, height) => ({ text, bbox: { x, y, width: 45, height } })
  const lines = [
    line('仓库', 180, 59, 18), line('任务', 165, 12, 20),
    line('活动', 10, 62, 18), line('设置', 8, 19, 14),
  ]
  assert.deepEqual(readingOrder(lines).map(row => row.text), ['设置', '任务', '活动', '仓库'])
  assert.deepEqual(readingOrder([]), [])
})

test('CTC decoding collapses repeats, respects blanks, and scores only emitted symbols', () => {
  const dict = ['<blank>', '', '等', '我']
  const probabilities = new Float32Array([
    .05, .05, .80, .10,  // 等
    .05, .15, .55, .25,  // Repeat
    .85, .05, .05, .05,  // Blank
    .05, .03, .90, .02,  // 等 again
    .10, .10, .10, .70,  // 我
  ])
  assert.deepEqual(decodeLine(probabilities, dict.length, dict), { text: '等等我', confidence: 80 })
  assert.deepEqual(decodeLine([1, 0, 0, 0], dict.length, dict), { text: '', confidence: 0 })
})

test('a dictionary space remains distinct from the CTC blank index', () => {
  const data = [0, 0, 1, 0,  0, 1, 0, 0,  0, 0, 0, 1]
  assert.deepEqual(decodeLine(data, 4, ['<blank>', '', 'LV', '9']), { text: 'LV 9', confidence: 100 })
})

function region(text, confidence = 92) {
  return { sourceText: text, correctedText: text, confidence, translatedText: '', status: 'pending', error: '' }
}

test('review thresholds distinguish isolated characters, corrections and missing confidence', () => {
  const state = (text, score) => regionState(region(text, score), 'zh-Hans')
  assert.equal(state('任务', 69), 'review')
  assert.equal(state('任务', 70), 'pending')
  assert.equal(state('甲 2', 89), 'review')
  assert.equal(state('甲', 90), 'pending')
  assert.equal(state('甲', null), 'pending')
  assert.equal(regionState({ ...region('装各', 35), correctedText: '装备' }, 'zh-Hans'), 'pending')
  assert.equal(regionState(region('X', 75), 'en'), 'review')
  assert.equal(regionState(region('Play', 75), 'en'), 'pending')
})

test('region state excludes identifiers and text outside the selected source script', () => {
  for (const text of ['123', '12:34', 'FPS 60', 'PLAY', '@用户', '  ']) {
    assert.equal(regionState(region(text), 'zh-Hans'), 'unchanged')
  }
  for (const text of ['设置', 'AK-47', 'PILOT_29', 'https://example.com']) {
    assert.equal(regionState(region(text), 'en'), 'unchanged')
  }
  assert.equal(regionState(region('任务 2 / 3'), 'zh-Hans'), 'pending')
})

test('status summaries count skipped and review rows separately from successes and failures', () => {
  const report = (...states) => summarize(states.map(status => ({ status })))
  assert.equal(report('done', 'unchanged', 'done'), 'Ready · 2 translated · 1 unchanged')
  assert.equal(report('unchanged', 'review'), '0 translated · 1 unchanged · 1 need review')
  const partial = report('done', 'error', 'review', 'pending', 'error')
  assert.doesNotMatch(partial, /Ready/)
  assert.match(partial, /1 translated · 1 need review · 1 pending · 2 failed/)
  assert.match(partial, /retry/i)
})

test('the queue skips non-Han requests in Chinese mode, clears stale overlays and reports progress', async () => {
  const calls = []
  const queue = new TranslationQueue({ async translate(text) {
    calls.push(text)
    return '[test]'
  } })
  const rows = ['123', 'READY', 'FPS 120', 'AK-47', '@Nova', '设置'].map(text => region(text))
  rows[0].translatedText = 'old result'
  const progress = []
  await queue.run(rows, pairFor('zh-Hans'), {
    onChange: (completed, total) => progress.push([completed, total]),
  })
  assert.deepEqual(calls, ['设置'])
  assert.deepEqual(progress, rows.map((_, i) => [i + 1, rows.length]))
  for (const row of rows.slice(0, -1)) {
    assert.equal(row.status, 'unchanged')
    assert.equal(row.translatedText, '')
  }
  assert.equal(rows.at(-1).status, 'done')
  assert.equal(rows.at(-1).translatedText, '[test]')
})

test('unchanged output is never drawn or cached, while a later successful retry is reused', async () => {
  let requests = 0
  const queue = new TranslationQueue({ async translate(text) {
    requests++
    if (requests === 1) return text
    if (requests === 2) return '  ' + text + '\n'
    return '[test]'
  } })
  const rows = Array.from({ length: 4 }, () => region('任务'))
  rows[0].translatedText = 'stale'
  await queue.run(rows, pairFor('zh-Hans'))
  assert.equal(requests, 3)
  assert.deepEqual(rows.map(row => row.status), ['unchanged', 'unchanged', 'done', 'done'])
  assert.deepEqual(rows.map(row => row.translatedText), ['', '', '[test]', '[test]'])
})
