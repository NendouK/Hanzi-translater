import assert from 'node:assert/strict'
import test from 'node:test'
import { importImage } from '../src/core/imageImport.js'
import { normalizeRegions, OcrProvider, readingArea } from '../src/core/ocrProvider.js'

// Synthetic Tesseract block output exercises geometry independently of recognition accuracy.
const blocks = (...lines) => [{ paragraphs: [{ lines: lines.map(words => ({ words })) }] }]
const word = (text, x0, x1, confidence, y0 = 0, y1 = 20) =>
  ({ text, bbox: { x0, x1, y0, y1 }, confidence })
const source = { width: 1920, height: 1080 }

test('OCR keeps columns and lines separate, with confidence and stable editable IDs', () => {
  const result = normalizeRegions(blocks(
    [word('设', 2, 22, 98), word('置', 24, 44, 80), word('活动', 150, 195, 0)],
    [word('Level', 2, 50, null, 30, 50), word('10', 56, 76, -1, 30, 50)],
  ), readingArea(source))
  assert.deepEqual(result.map(r => [r.id, r.sourceText, r.correctedText, r.confidence, r.status]), [
    ['1', '设置', '设置', 89, 'pending'],
    ['2', '活动', '活动', 0, 'pending'],
    ['3', 'Level 10', 'Level 10', null, 'pending'],
  ])
  assert.deepEqual(result[0].bbox, { x: 2, y: 0, width: 42, height: 20 })
  result[1].correctedText = '仓库'
  assert.equal(result[1].sourceText, '活动')
})

test('2× OCR in a fractional edge crop maps boxes back to the last original pixel', () => {
  const area = readingArea(source, { x: 1870.5, y: 1020.4, width: 49.4, height: 70 }, 'small')
  assert.deepEqual(area, { x: 1870, y: 1020, width: 50, height: 60, scale: 2 })
  const [region] = normalizeRegions(blocks([word('任务', 11, 104, 100, -1, 119)]), area)
  assert.deepEqual(region.bbox, { x: 1875, y: 1020, width: 45, height: 60 })
})

test('empty OCR and out-of-bounds detections produce no regions', () => {
  assert.deepEqual(normalizeRegions(null, readingArea(source)), [])
  const data = blocks([], [word('  ', 1, 10)], [word('text', 2000, 2040)])
  assert.deepEqual(normalizeRegions(data, readingArea(source)), [])
})

test('oversized OCR working copies and invalid selections are rejected before allocation', () => {
  assert.throws(() => readingArea({ width: 3840, height: 2160 }, null, 'small'), /crop/)
  assert.throws(() => readingArea(source, { x: 1921, y: 0, width: 10, height: 20 }), /Select/)
})

test('invalid screenshots fail before decoding, including oversized PNG headers', async () => {
  await assert.rejects(importImage(new Blob()), /empty/)
  await assert.rejects(importImage({ size: 20_000_001 }), /20 MB/)
  await assert.rejects(importImage(new Blob(['bad file'], { type: 'image/png' })), /valid PNG/)
  const header = Buffer.alloc(33)
  header.write('89504e470d0a1a0a0000000d49484452', 'hex')
  header.writeUInt32BE(5001, 16)
  header.writeUInt32BE(5000, 20)
  await assert.rejects(importImage(new Blob([header])), /25 megapixels/)
})

test('an aborted job never initializes recognition or delivers progress', async () => {
  const provider = new OcrProvider()
  await assert.rejects(provider.recognize(source, {
    signal: AbortSignal.abort(), onProgress: () => assert.fail(),
  }), { name: 'AbortError' })
  provider.dispose()
})
