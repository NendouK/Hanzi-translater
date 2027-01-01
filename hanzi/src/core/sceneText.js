// PP-OCRv5 returns a probability for each detector pixel. A connected
// component is the core of one text line, not a document paragraph.
export function detectLines(map, width, height, area, expansion = 1.55) {
  const regions = []
  const stack = new Int32Array(map.length)
  const scaleX = area.width / width
  const scaleY = area.height / height
  for (let seed = 0; seed < map.length; seed++) {
    if (map[seed] < .3) continue
    let x0 = width, x1 = 0, y0 = height, y1 = 0
    let visited = 0, count = 0, score = 0
    function add(index) {
      if (map[index] < .3) return
      stack[count++] = index
      score += map[index]
      map[index] = 0
    }
    add(seed)
    while (visited < count) {
      const index = stack[visited++]
      const x = index % width, y = Math.floor(index / width)
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x + 1)
      y1 = Math.max(y1, y + 1)
      for (let j = Math.max(0, y - 1); j <= Math.min(height - 1, y + 1); j++) {
        for (let i = Math.max(0, x - 1); i <= Math.min(width - 1, x + 1); i++) add(j * width + i)
      }
    }
    const w = x1 - x0, h = y1 - y0
    if (score / count < .6 || Math.min(w, h) < 3 || count < 10) continue

    // Expand the shrunken text core before reading. Undo the detector's
    // independent 32-pixel rounding on each axis, then restore crop offsets.
    const pad = expansion * w * h / (2 * (w + h))
    const left = Math.max(0, Math.floor((x0 - pad) * scaleX))
    const top = Math.max(0, Math.floor((y0 - pad) * scaleY))
    const right = Math.min(area.width, Math.ceil((x1 + pad) * scaleX))
    const bottom = Math.min(area.height, Math.ceil((y1 + pad) * scaleY))
    regions.push({ x: area.x + left, y: area.y + top, width: right - left, height: bottom - top })
  }
  return regions
}

// Each timestep emits a distribution over dictionary symbols. CTC repeats
// collapse unless a blank (index 0) separates them. Preserve dictionary indices
// exactly, including the blank line near the start of this particular export.
export function decodeLine(data, classes, dict) {
  let text = '', score = 0, count = 0, previous = 0
  for (let i = 0; i < data.length; i += classes) {
    let best = 0
    for (let j = 1; j < classes; j++) if (data[i + j] > data[i + best]) best = j
    if (best && best !== previous) {
      text += dict[best] || ' '
      score += data[i + best]
      count++
    }
    previous = best
  }
  return { text: text.trim(), confidence: count ? Math.round(score * 100 / count) : 0 }
}

export function readingOrder(lines) {
  const groups = []
  const centerY = b => b.y + b.height / 2
  lines.sort((a, b) => centerY(a.bbox) - centerY(b.bbox))
  for (const line of lines) {
    const row = groups.at(-1)
    const b = line.bbox
    const a = row?.[0].bbox
    if (a && centerY(b) - centerY(a) < .5 * Math.min(a.height, b.height)) row.push(line)
    else groups.push([line])
  }
  return groups.flatMap(row => row.sort((a, b) => a.bbox.x - b.bbox.x))
}
