// A synthetic, non-game screenshot for Playwright. Text positions are intrinsic
// pixel centers for the four menu items. LEVEL 19 starts at x=112, centered at y=112.
export async function makeFixture(page, type = 'image/png') {
  const data = await page.evaluate(mimeType => {
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 720
    const ctx = canvas.getContext('2d')
    const rect = (x, y, width, height, color) => {
      ctx.fillStyle = color
      ctx.fillRect(x, y, width, height)
    }

    const sky = ctx.createLinearGradient(0, 0, 1280, 720)
    sky.addColorStop(0, '#142c4a')
    sky.addColorStop(0.55, '#09192e')
    sky.addColorStop(1, '#201e3f')
    rect(0, 0, 1280, 720, sky)
    for (let x = 0; x < 1280; x += 32) rect(x, 0, 1, 720, '#88aaff0c')
    for (let y = 0; y < 720; y += 32) rect(0, y, 1280, 1, '#88aaff0c')

    ctx.textBaseline = 'middle'
    ctx.font = 'bold 42px Arial, sans-serif'
    ctx.fillStyle = '#b2efff'
    ctx.fillText('LEVEL 19', 112, 112)
    for (let i = 0; i < 32; i++) {
      rect(354 + 26 * i, 106, 21, 12, i < 19 ? '#376884' : '#1b3450')
    }

    // Original console motifs. Keep these low contrast so text dominates the OCR input.
    const sliders = 'M-56 -32h112M-56 0h112M-56 32h112M-24 -46v28M27 -14v28M-12 18v28'
    const checklist = 'M-44 -52h88v104h-88zM-22 -14l13 13 30 -30M-20 23h40'
    const star = 'M0 -56L18 -20 56 -14 28 14 35 54 0 34 -35 54 -28 14 -56 -14 -18 -20z'
    const box = 'M0 -55L51 -28V29L0 56 -51 29V-28zM-51 -28L0 0 51 -28M0 0V56M-26 -41L26 -14V7'
    const buttons = [
      ['设置', 212, 292, sliders, '#53d9fc'],
      ['任务', 772, 292, checklist, '#77adff'],
      ['活动', 212, 516, star, '#fa97c4'],
      ['仓库', 772, 516, box, '#bda2ff'],
    ]
    ctx.textAlign = 'center'
    ctx.font = '60px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
    for (const [label, x, y, icon, accent] of buttons) {
      ctx.save()
      ctx.translate(x, y)
      const card = new Path2D('M-108 -96H390L404 -82V96H-108z')
      ctx.fillStyle = '#142740'
      ctx.fill(card)
      ctx.lineWidth = 2
      ctx.strokeStyle = accent + '55'
      ctx.stroke(card)
      ctx.fillStyle = '#f1f8ff'
      ctx.fillText(label, 0, 0)
      ctx.translate(280, 0)
      ctx.lineWidth = 10
      ctx.strokeStyle = accent + '38'
      ctx.stroke(new Path2D(icon))
      ctx.restore()
    }
    return canvas.toDataURL(mimeType, 0.96)
  }, type)
  if (!data.startsWith('data:' + type + ';base64,')) throw new Error('Unsupported fixture encoding')
  const name = 'menu.' + type.split('/')[1]
  return { name, mimeType: type, buffer: Buffer.from(data.split(',')[1], 'base64') }
}
