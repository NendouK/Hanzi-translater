import { decodeLine, detectLines, readingOrder } from './sceneText.js'

const base = new URL('/ocr/', self.location.origin).href
let ort, detector, reader, dictionary

async function initialize() {
  const url = base + 'ort.wasm.min.mjs'
  ort = await import(/* @vite-ignore */ url)
  ort.env.wasm.numThreads = 1
  ort.env.wasm.wasmPaths = base
  const response = await fetch(base + 'chars.txt')
  if (!response.ok) throw Error('OCR dictionary missing')
  dictionary = (await response.text()).split(/\r?\n/)
  const options = { executionProviders: ['wasm'] }
  detector = await ort.InferenceSession.create(base + 'detect.ort', options)
  reader = await ort.InferenceSession.create(base + 'read.onnx', options)
}

function progress(label, fraction = null) {
  self.postMessage({ label, fraction })
}

// Both models take three planar channels in BGR order. Only the detector
// uses ImageNet mean and variance. Recognition takes values from -1 to 1.
function prepare(pixels, dest, stride, offset, detecting) {
  const mean = detecting ? [.485, .456, .406] : [.5, .5, .5]
  const std = detecting ? [.229, .224, .225] : [.5, .5, .5]
  for (let c = 0; c < 3; c++) {
    const factor = 1 / (255 * std[c]), bias = mean[c] / std[c]
    let out = offset + c * stride
    for (let i = 2 - c; i < pixels.length; i += 4) dest[out++] = pixels[i] * factor - bias
  }
}

async function infer(session, data, shape) {
  const input = new ort.Tensor('float32', data, shape)
  try {
    const outputs = await session.run({ [session.inputNames[0]]: input })
    return outputs[session.outputNames[0]]
  } finally { input.dispose() }
}

async function findBoxes(image, area) {
  // Preserve native menu detail at 1080p. Cap only the detector's working
  // surface on very large screens. Recognition always uses the source bitmap.
  const scale = Math.min(1, 2048 / Math.max(area.width, area.height),
    Math.sqrt(2_200_000 / (area.width * area.height)))
  const round = n => Math.max(32, Math.round(n * scale / 32) * 32)
  const width = round(area.width), height = round(area.height)
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, width, height)
  const data = new Float32Array(3 * width * height)
  prepare(ctx.getImageData(0, 0, width, height).data, data, width * height, 0, true)
  const output = await infer(detector, data, [1, 3, height, width])
  try {
    return detectLines(output.data, output.dims[3], output.dims[2], area)
  } finally { output.dispose() }
}

async function readBoxes(image, boxes) {
  const lines = []
  const height = 48
  const lineWidth = box => Math.min(1536, Math.ceil(height * box.width / box.height))
  // Batch similar widths together so one long sentence doesn't enlarge
  // every short menu item. Cap the total model output allocated per batch.
  boxes.sort((a, b) => lineWidth(a) - lineWidth(b))
  for (let i = 0; i < boxes.length;) {
    let count = Math.min(6, boxes.length - i)
    while (count > 1 && count * lineWidth(boxes[i + count - 1]) > 1200) count--
    const group = boxes.slice(i, i + count)
    const width = Math.max(64, Math.ceil(lineWidth(group.at(-1)) / 16) * 16)
    const plane = width * height
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const data = new Float32Array(count * 3 * plane)
    for (const [j, b] of group.entries()) {
      ctx.fillStyle = '#808080'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(image, b.x, b.y, b.width, b.height, 0, 0, lineWidth(b), height)
      prepare(ctx.getImageData(0, 0, width, height).data, data, plane, j * 3 * plane, false)
    }
    const output = await infer(reader, data, [count, 3, height, width])
    try {
      const [, steps, classes] = output.dims
      if (classes !== dictionary.length) throw Error('Mismatched OCR dictionary')
      const size = steps * classes
      for (const [j, bbox] of group.entries()) {
        const row = output.data.subarray(j * size, (j + 1) * size)
        const { text, confidence } = decodeLine(row, classes, dictionary)
        // Standalone punctuation and pictograms are common UI decorations.
        // Retain uncertain words for human review, including single Han glyphs.
        if (!/[\p{L}\p{N}]/u.test(text)) continue
        if (/^[a-z]$/i.test(text) && confidence < 70) continue
        lines.push({ text, confidence, bbox })
      }
    } finally { output.dispose() }
    i += count
    progress('Reading text', i / boxes.length)
  }
  return readingOrder(lines)
}

self.onmessage = async ({ data: { image, area } }) => {
  try {
    if (!reader) {
      progress('Loading screenshot OCR')
      await initialize()
    }
    progress('Locating text')
    const boxes = await findBoxes(image, area)
    if (boxes.length > 1000) throw Error('Too many labels. Crop to a smaller area.')
    const lines = await readBoxes(image, boxes)
    self.postMessage({ lines })
  } catch (error) {
    self.postMessage({ error: error.message })
  } finally {
    image.close()
  }
}
