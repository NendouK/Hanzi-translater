// Stable, independent random sequences keep the stars and cloud banks still on repaint.
function sequence(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function landscape(ctx, width, height) {
  const rand = sequence(810)
  const horizon = height * .755
  // The atmosphere follows a shallow, stepped arc. Each column has a
  // different offset, so the narrow luminous rim never becomes a straight line.
  for (let x = 0; x < width; x++) {
    const edge = (x / width - .5) * 2
    const y = Math.round(horizon + edge * edge * height * .085)
    const gradient = ctx.createLinearGradient(0, y - horizon, 0, y + height * .25)
    for (const [stop, color] of [
      [0, '#060c19'], [.25, '#0a1837'], [.48, '#10295d'], [.60, '#153d88'],
      [.69, '#2464bc'], [.735, '#229cde'], [.749, '#49e2fc'], [.751, '#b9ffff'],
      [.754, '#61f4ff'], [.77, '#1cbbe8'], [.81, '#2384dc'], [.88, '#4760c7'],
      [.955, '#e670ac'], [1, '#feb4a4'],
    ]) gradient.addColorStop(stop, color)
    ctx.fillStyle = gradient
    ctx.fillRect(x, 0, 1, height)
  }
  ctx.fillStyle = '#e0ffff'
  for (let x = 0; x < width; x++) {
    const edge = (x / width - .5) * 2
    ctx.fillRect(x, Math.round(horizon + edge * edge * height * .085), 1, 1)
  }

  // Scattered, horizontal wisps below the atmospheric limb.
  for (let i = 0; i < width * .23; i++) {
    ctx.fillStyle = i % 3 ? '#bbdcff42' : '#f6b6eb6b'
    ctx.fillRect(Math.floor(rand() * width), Math.floor(height * (.835 + rand() * .15)), Math.ceil(rand() * 20), 1)
  }

  // Build each cloud bank from overlapping elliptical lobes and stepped
  // bands of reflected sky light. Smaller puffs add detail to the silhouettes.
  function bank(base, edgeRise, radius, palette) {
    const profile = new Array(width).fill(height)
    function puff(cx, cy, r) {
      for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(width - 1, cx + r); x++) {
        const rise = Math.sqrt(Math.max(0, r * r - (x - cx) ** 2))
        profile[x] = Math.min(profile[x], cy - rise * .78)
      }
    }
    for (let x = -radius; x < width + radius; x += radius * (.26 + rand() * .56)) {
      const edge = Math.abs(x / width * 2 - 1)
      const r = (.28 + rand() * .85) * radius * (.54 + edge * .8)
      const y = height * (base - edgeRise * edge ** 2) + rand() * radius * .26
      puff(x, y, r)
      for (let i = 0; i < 6; i++) {
        const a = rand() * Math.PI
        puff(x + Math.cos(a) * r * .88, y - Math.sin(a) * r * .58, r * (.12 + rand() * .18))
      }
    }
    for (let x = 0; x < width; x++) {
      const y = Math.round(profile[x])
      palette.forEach((color, i) => {
        const offset = (i ** 1.65) * radius * .038 + i * .45
        const shade = Math.sin(x * .1) + Math.cos(x * .34) * .28 + rand() * .35
        const line = y + Math.max(0, Math.round(offset + shade * i * .51))
        ctx.fillStyle = color
        ctx.fillRect(x, line, 1, height - line)
      })
    }
  }
  const r = Math.min(height * .113, width * .075)
  bank(.974, .082, r, ['#abdcff', '#74b6f0', '#5494e4', '#4076d0', '#4559b0', '#43468c'])
  bank(1, .10, r * 1.11, ['#ffb1d6', '#e494ca', '#ba7ebf', '#906bb1', '#675599', '#463e80', '#302e68'])
  bank(1.017, .08, r * .86, ['#cc76ab', '#985d9e', '#614a89', '#40386f', '#29275c', '#1d2049'])
  bank(1.04, .07, r * .82, ['#51427d', '#332e61', '#212451', '#141b3f', '#0d1633'])
}

// Pixel-space sphere, tilted latitude stripes and two halves of the ring.
function saturn() {
  const canvas = document.createElement('canvas')
  canvas.width = 82
  canvas.height = 46
  const ctx = canvas.getContext('2d')
  const rand = sequence(8)
  const bands = ['#322f66', '#474282', '#64549b', '#8165b1', '#ab6bb3', '#d47db2', '#f093b4', '#ffbdc4']
  for (let y = -23; y < 23; y++) {
    for (let x = -41; x < 41; x++) {
      const u = x * .927 - y * .375
      const v = x * .375 + y * .927
      const ring = Math.hypot(u, v * 5)
      const r = Math.hypot(x, y)
      let color
      if (r <= 18) {
        const z = Math.sqrt(18 * 18 - r * r)
        const latitude = Math.floor(v - z * .17)
        const light = (z * .65 - x * .54 - y * .86) / 18
        const stripe = [0, 1, 0, 0, -1, 0, 0, 1, 1, 0, -1][(latitude + 33) % 11]
        const index = Math.floor(2.2 + 3.3 * light + rand() * .6 + stripe * .61)
        color = bands[Math.max(0, Math.min(7, index))]
        if (r > 17 && light > .1) color = '#ffb8cb'
        if (v > 5 && v < 9 && u < 11) color = bands[Math.max(0, index - 2)]
      }
      if ((v > 0 || !color) && ring >= 23 && ring < 41) {
        color = ring < 25 ? '#8b64ad' : ring < 28 ? '#ef92b5' : ring < 32 ? '#ffb3bb'
          : ring < 34 ? '#c178ac' : ring < 36 ? '#5d4c91' : ring < 39 ? '#9769b2' : '#604887'
      }
      if (color) {
        ctx.fillStyle = color
        ctx.fillRect(x + 41, y + 23, 1, 1)
      }
    }
  }
  return canvas
}

export function createBackground() {
  const sky = document.querySelector('#sky')
  const tabs = document.querySelector('[role=tablist]')
  const [base, layer] = sky.querySelectorAll('canvas')
  const ctx = layer.getContext('2d')
  const planet = saturn()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let stars, motion, enabled, frame, last = 0

  function paint(time) {
    const w = layer.width
    ctx.clearRect(0, 0, w, layer.height)
    for (const star of stars) {
      const phase = star.phase + time / star.speed
      const x = Math.round(star.x + Math.sin(phase) * 2)
      const y = Math.round(star.y + Math.cos(phase) * 1.5)
      ctx.fillStyle = star.color
      ctx.globalAlpha = .68 + .29 * Math.sin(phase * 2)
      ctx.fillRect(x, y, star.size, star.size)
      if (star.glint) {
        ctx.globalAlpha *= .75
        const size = star.size * 3
        ctx.fillRect(x - size, y, size * 2 + 1, 1)
        ctx.fillRect(x, y - size, 1, size * 2 + 1)
        ctx.globalAlpha *= .18
        ctx.fillRect(x - size, y - size, size * 2, size * 2)
      }
    }
    ctx.globalAlpha = 1
    if (w >= 780) {
      const size = Math.min(144, Math.round(w * .094))
      ctx.imageSmoothingEnabled = false
      const top = tabs.offsetTop + 14 - size * .28 + Math.sin(time / 6500) * 3
      ctx.drawImage(planet, Math.round(w * .78), Math.round(top), size, Math.round(size * .56))
    }
  }
  function tick(time) {
    if (time - last > 95) {
      paint(time)
      last = time
    }
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    sky.hidden = !enabled
    if (!enabled || document.hidden) return
    const moving = motion && !reduced.matches
    paint(moving ? performance.now() : 0)
    if (moving) frame = requestAnimationFrame(tick)
  }
  function resize() {
    const width = layer.width = innerWidth
    const height = layer.height = innerHeight
    const px = width < 800 ? 2 : 3
    landscape(base.getContext('2d'), base.width = Math.ceil(width / px), base.height = Math.ceil(height / px))
    const rand = sequence(42)
    const colors = ['#b2d7ff', '#668ed8', '#95afff', '#72ebff', '#fff', '#f783bf']
    stars = Array.from({ length: Math.round(width * height / 1250) }, () => ({
      x: rand() * width, y: rand() * height * .747, size: rand() > .71 ? 2 : 1,
      phase: rand() * 6.28, speed: 3300 + rand() * 4200,
      color: colors[Math.floor(rand() * colors.length)], glint: rand() > .966,
    }))
    sync()
  }
  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', sync)
  reduced.addEventListener('change', sync)
  return prefs => {
    enabled = prefs.background
    motion = prefs.motion
    sync()
  }
}
