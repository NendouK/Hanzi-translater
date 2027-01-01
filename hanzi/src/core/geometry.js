// The stage is centered by CSS. Its image and SVG share these exact dimensions.
export function fitImage(source, viewport) {
  const scale = Math.min(viewport.width / source.width, viewport.height / source.height)
  return { width: source.width * scale, height: source.height * scale, scale }
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))

// Use the fitted stage's bounds, excluding any letterboxing around it. Both
// pointer coordinates and DOMRects are CSS pixels, even on a HiDPI screen.
export function toImagePoint({ clientX, clientY }, rect, source) {
  return {
    x: clamp((clientX - rect.left) / rect.width, 0, 1) * source.width,
    y: clamp((clientY - rect.top) / rect.height, 0, 1) * source.height,
  }
}

export function cropBounds(a, b) {
  const x = Math.floor(Math.min(a.x, b.x))
  const y = Math.floor(Math.min(a.y, b.y))
  // Round outward so a partial last pixel is included in OCR.
  return {
    x, y,
    width: Math.ceil(Math.max(a.x, b.x)) - x,
    height: Math.ceil(Math.max(a.y, b.y)) - y,
  }
}

export function keyboardCrop(crop, source, key, resize) {
  const { width, height } = source
  const selection = crop ?? {
    x: Math.floor(width / 4), y: Math.floor(height / 4),
    width: Math.ceil(width / 2), height: Math.ceil(height / 2),
  }
  const step = Math.max(1, Math.round(Math.min(width, height) / 100))
  const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0
  const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0
  if (resize) return {
    ...selection,
    width: clamp(selection.width + dx, 1, width - selection.x),
    height: clamp(selection.height + dy, 1, height - selection.y),
  }
  return {
    ...selection,
    x: clamp(selection.x + dx, 0, width - selection.width),
    y: clamp(selection.y + dy, 0, height - selection.height),
  }
}

const minLabelSize = 14

// Let short labels use nearby whitespace. Split the gap between neighbors
// along one axis so their backings cannot grow into each other. Do this once
// for the OCR boxes, independent of translation order and display size.
export function labelSlots(regions, source) {
  const slots = regions.map(({ bbox }) => {
    const { x, y, width, height } = bbox
    // Reserve room for two readable lines even on a short source item. Only
    // the space the translation actually needs receives a backing rectangle.
    const side = Math.max(3 * height, 4 * minLabelSize)
    const vertical = Math.max(height, 2.5 * minLabelSize - height) / 2
    return {
      bbox,
      left: Math.max(0, x - side),
      right: Math.min(source.width, x + width + side),
      top: Math.max(0, y - vertical),
      bottom: Math.min(source.height, y + height + vertical),
    }
  })

  const ordered = [...slots].sort((a, b) => a.top - b.top)
  const initialTops = ordered.map(slot => slot.top)
  for (const [i, a] of ordered.entries()) {
    for (let j = i + 1; j < ordered.length; j++) {
      const b = ordered[j]
      if (initialTops[j] >= a.bottom) break
      if (a.right <= b.left || a.left >= b.right || b.top >= a.bottom || a.top >= b.bottom) continue
      const [l, r] = a.bbox.x < b.bbox.x ? [a, b] : [b, a]
      const [t, u] = a.bbox.y < b.bbox.y ? [a, b] : [b, a]
      const dx = r.bbox.x - l.bbox.x - l.bbox.width
      const dy = u.bbox.y - t.bbox.y - t.bbox.height
      // English labels need more room horizontally. If the neighbor is on a
      // different row, prefer a vertical boundary unless the rows nearly touch.
      if (dx >= 0 && dx > 3 * dy) {
        const mid = r.bbox.x - dx / 2
        l.right = Math.min(l.right, mid)
        r.left = Math.max(r.left, mid)
      } else if (dy >= 0) {
        const mid = u.bbox.y - dy / 2
        t.bottom = Math.min(t.bottom, mid)
        u.top = Math.max(u.top, mid)
      }
    }
  }
  return slots
}

function wrap(text, maxWidth, measure) {
  // Keep Latin words intact, but allow a break between Chinese characters.
  const tokens = text.match(/\p{Script=Han}|[^\s\p{Script=Han}]+|\s+/gu) ?? []
  const lines = []
  let line = ''
  for (const token of tokens) {
    if (token !== ' ' && measure(line + token) > maxWidth) {
      if (!line || lines.length || measure(token) > maxWidth) return null
      lines.push(line.trimEnd())
      line = ''
    }
    line += token
  }
  return [...lines, line.trim()]
}

// measure() returns widths in em. Keep all geometry in intrinsic pixels so
// the line breaks and compact labels are identical in both presentations.
export function layoutLabel(slot, text, number, measure) {
  const { bbox, left, right, top, bottom } = slot
  const maxWidth = right - left
  const maxHeight = bottom - top
  const normalized = text.trim().replace(/\s+/gu, ' ')
  const preferred = clamp(Math.round(bbox.height * 0.85) + 2, minLabelSize + 2, 96)
  // Use slightly tighter padding when constrained. The renderer places the
  // baselines 1.15 em apart, so 1.2 em fits one line and 2.35 em fits two.
  const textWidth = normalized.length <= 512 ? measure(normalized) : Infinity
  const single = Math.floor(Math.min(preferred, maxWidth / (textWidth + 0.25), maxHeight / 1.2))
  const twoLineLimit = Math.min(preferred, Math.floor(maxHeight / 2.35))
  let size = single
  let lines = [normalized]
  // Keep short menu items on one line unless wrapping gives a significant
  // readability gain. Avoid measuring a long paragraph at every possible size.
  const wrapFloor = single >= minLabelSize ? Math.ceil(single * 1.2) : minLabelSize
  for (let candidate = twoLineLimit; candidate >= wrapFloor && normalized.length <= 512; candidate--) {
    const wrapped = wrap(normalized, maxWidth / candidate - 0.25, measure)
    if (wrapped) {
      size = candidate
      lines = wrapped
      break
    }
  }
  const compact = size < minLabelSize
  if (compact) {
    size = minLabelSize
    lines = [measure('#' + number) * size <= maxWidth ? '#' + number : '…']
  }
  const width = Math.min(maxWidth, Math.max(bbox.width, (Math.max(...lines.map(measure)) + 0.5) * size))
  const height = Math.min(maxHeight, Math.max(bbox.height, (lines.length * 1.15 + 0.2) * size))
  const x = clamp(bbox.x + (bbox.width - width) / 2, left, right - width)
  const y = clamp(bbox.y + (bbox.height - height) / 2, top, bottom - height)
  return { rect: { x, y, width, height }, lines, size, compact }
}
