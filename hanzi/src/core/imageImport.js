export const MAX_PIXELS = 25_000_000
const MAX_BYTES = 20_000_000
const invalidFile = 'Choose a valid PNG, JPEG or WebP screenshot. This file may be damaged.'

// Inspect the encoded dimensions before asking the browser to allocate decoded pixels.
// File names and MIME types can be missing or incorrect, particularly on clipboard data.
function dimensions(buffer) {
  const view = new DataView(buffer)
  const tag = start => String.fromCharCode(...new Uint8Array(buffer, start, 4))
  if (buffer.byteLength < 30) throw new Error(invalidFile)

  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && tag(12) === 'IHDR') {
    for (let p = 33; p + 8 <= buffer.byteLength; p += view.getUint32(p) + 12) {
      if (tag(p + 4) === 'IDAT') break
      if (tag(p + 4) === 'acTL') throw new Error('Use a still screenshot instead of an animated PNG.')
    }
    return [view.getUint32(16), view.getUint32(20)]
  }

  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    // Extended WebP stores two 24-bit values. Lossless packs both sides into one word.
    if (tag(12) === 'VP8X') {
      if (view.getUint8(20) & 2) throw new Error('Use a still screenshot instead of an animated WebP.')
      const side = i => view.getUint16(i, true) + 65536 * view.getUint8(i + 2) + 1
      return [side(24), side(27)]
    }
    if (tag(12) === 'VP8L') {
      const sides = view.getUint32(21, true)
      return [(sides & 0x3fff) + 1, ((sides >>> 14) & 0x3fff) + 1]
    }
    if (tag(12) === 'VP8 ') {
      return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff]
    }
  }

  if (view.getUint16(0) === 0xffd8) {
    // Skip JPEG metadata and tables up to the start-of-frame marker.
    let p = 2
    while (p + 9 <= buffer.byteLength && view.getUint8(p) === 0xff) {
      const marker = view.getUint8(p + 1)
      if (marker === 0xff) { p++; continue }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return [view.getUint16(p + 7), view.getUint16(p + 5)]
      }
      p += 2 + view.getUint16(p + 2)
    }
  }
  throw new Error(invalidFile)
}

export async function importImage(file) {
  if (!file?.size) throw new Error('The image is empty. Choose another screenshot.')
  if (file.size > MAX_BYTES) throw new Error('Choose a screenshot of 20 MB or less.')
  const [w, h] = dimensions(await file.arrayBuffer())
  if (!w || !h) throw new Error(invalidFile)
  if (w * h > MAX_PIXELS) throw new Error('Choose a screenshot of 25 megapixels or less.')

  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch {
    URL.revokeObjectURL(url)
    throw new Error(invalidFile)
  }
  // naturalWidth/Height and drawImage both use the browser's EXIF orientation.
  const { naturalWidth: width, naturalHeight: height } = image
  if (!((width === w && height === h) || (width === h && height === w))) {
    URL.revokeObjectURL(url)
    throw new Error('This browser could not decode at full resolution. Try a smaller screenshot.')
  }
  // Ownership of the blob URL transfers to the workspace until replacement or removal.
  return { url, width, height, name: file.name || 'Clipboard image', size: file.size, image }
}
