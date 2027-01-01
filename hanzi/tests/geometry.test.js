import test from 'node:test'
import assert from 'node:assert/strict'
import { fitImage, toImagePoint, cropBounds, keyboardCrop, labelSlots, layoutLabel } from '../src/core/geometry.js'

const source = { width: 1920, height: 1080 }
const region = (x, y, width, height) => ({ bbox: { x, y, width, height } })
const measure = text => Array.from(text).length * 0.6

test('fit keeps the entire source visible and can enlarge small sources', () => {
  const box = { width: 780, height: 700 }
  assert.deepEqual(fitImage(source, box), { width: 780, height: 438.75, scale: 780 / 1920 })
  assert.deepEqual(fitImage({ width: 320, height: 400 }, box), { width: 560, height: 700, scale: 1.75 })
})

test('crop positions map to the same intrinsic pixels after resize, including reverse drags', () => {
  for (const viewport of [{ width: 360, height: 500 }, { width: 960, height: 200 }, source]) {
    const rect = { left: 23, top: 105, ...fitImage(source, viewport) }
    const point = (x, y) => toImagePoint({
      clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * y,
    }, rect, source)
    assert.deepEqual(cropBounds(point(0.75, 0.5), point(0.25, 0.25)), { x: 480, y: 270, width: 960, height: 270 })
    assert.deepEqual(cropBounds(point(-0.2, 1.4), point(1.1, -0.5)), { x: 0, y: 0, ...source })
  }
})

test('partial pixels at all four crop edges are included', () => {
  assert.deepEqual(cropBounds({ x: 1.8, y: 1.5 }, { x: 1919.3, y: 1079.1 }), {
    x: 1, y: 1, width: 1919, height: 1079,
  })
})

test('keyboard selection stays in bounds when moving and resizing', () => {
  const box = { x: 10, y: 0, width: 1910, height: 100 }
  assert.deepEqual(keyboardCrop(box, source, 'ArrowRight', true), box)
  assert.deepEqual(keyboardCrop(box, source, 'ArrowUp', false), box)
  assert.equal(keyboardCrop(box, source, 'ArrowLeft', false).x, 0)
  assert.equal(keyboardCrop(box, source, 'ArrowDown', true).height, 111)
})

test('label slots respect neighboring rows, columns, and image boundaries', () => {
  const regions = [region(2, 0, 50, 25), region(61, 0, 100, 25), region(20, 33, 100, 28), region(1900, 1060, 20, 20)]
  const [a, b, c, d] = labelSlots(regions, source)
  assert.equal(a.left, 0)
  assert.equal(a.top, 0)
  assert.ok(a.right <= b.left)
  assert.ok(a.bottom <= c.top && b.bottom <= c.top)
  assert.equal(d.right, source.width)
  assert.equal(d.bottom, source.height)
})

test('labels can wrap Chinese or English and compact unfit text to a numbered callout', () => {
  const [slot] = labelSlots([region(10, 10, 75, 30)], { width: 95, height: 50 })
  for (const text of ['Storage room', '请稍等我一下再出发吧']) {
    const label = layoutLabel(slot, text, 2, measure)
    assert.equal(label.lines.length, 2)
    assert.ok(label.size >= 14)
    assert.ok(label.rect.x >= 0 && label.rect.x + label.rect.width <= 95)
    assert.ok(label.rect.y >= 0 && label.rect.y + label.rect.height <= 50)
  }
  const compact = layoutLabel(slot, 'Very long text '.repeat(30), 2, measure)
  assert.equal(compact.compact, true)
  assert.deepEqual(compact.lines, ['#2'])
})

test('spaced menu labels prefer one readable line over a marginally larger wrap', () => {
  const menu = ['Missions', 'Weapon Depot', 'Battle Pass', 'Equipment', 'Settings']
  const regions = menu.map((_, i) => region(74 + i * 110, 19, 41, 19))
  const slots = labelSlots(regions, { width: 1919, height: 1079 })
  let end = 0
  for (const [i, text] of menu.entries()) {
    const { lines, rect, size } = layoutLabel(slots[i], text, i + 1, measure)
    assert.deepEqual(lines, [text])
    assert.ok(size >= 14 && measure(text) * size < rect.width)
    assert.ok(rect.x >= end)
    assert.equal(rect.x + rect.width / 2, regions[i].bbox.x + 20.5)
    end = rect.x + rect.width
  }
})

test('small equipment labels can wrap without covering a neighboring level', () => {
  const card = region(74, 240, 40, 14)
  const level = region(125, 240, 24, 14)
  const [a, b] = labelSlots([card, level], { width: 1919, height: 1079 })
  const { lines, rect, size } = layoutLabel(a, 'Weapon Workshop', 1, measure)
  const neighbor = layoutLabel(b, 'Lv. 9', 2, measure)
  assert.deepEqual(lines, ['Weapon', 'Workshop'])
  assert.ok(size >= 14 && rect.height >= 2.35 * size)
  assert.ok(rect.x >= 0 && rect.x + rect.width <= neighbor.rect.x)
  assert.ok(rect.x <= card.bbox.x && rect.x + rect.width >= card.bbox.x + card.bbox.width)
  assert.deepEqual(neighbor.lines, ['Lv. 9'])
})

test('a diagonally adjacent row leaves horizontal space for a single equipment label', () => {
  const [a, b] = labelSlots([region(74, 240, 40, 14), region(120, 260, 40, 14)], source)
  const label = layoutLabel(a, 'Weapon Workshop', 1, measure)
  const level = layoutLabel(b, 'Level 100', 2, measure)
  assert.deepEqual(label.lines, ['Weapon Workshop'])
  assert.deepEqual(level.lines, ['Level 100'])
  assert.ok(label.rect.y + label.rect.height <= level.rect.y)
})
