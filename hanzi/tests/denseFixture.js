// Synthetic equipment screen. Odd dimensions exercise the last row/column
// in OCR crops. Each label is drawn at the same center used for scoring.
const white = '#f6f9ff'
const ink = '#14253b'
const cyan = '#7cecf2'
const gold = '#ffcb68'
const nav = ['大厅', '角色', '武器', '背包', '活动', '任务', '商城', '设置']
const slots = ['主武器', '副武器', '近战武器', '防护装备', '战术道具', '医疗用品']
const stats = ['伤害', '射程', '精准度', '稳定性', '移动速度']
const labels = [
  ...nav.map((text, i) => [text, 352 + 156 * i, 41, 22, i === 2 ? ink : white]),
  ['当前配置', 114, 147, 20, cyan], ['切换方案', 359, 147, 15, ink],
  ...slots.map((text, i) => [text, 209, 229 + 111 * i, 18, i === 0 ? ink : white]),
  ['一键装备', 136, 896, 17, white], ['保存配置', 334, 896, 17, ink],
  ['装备详情', 1584, 170, 22, ink], ['等级', 1780, 170, 16, ink],
  ...stats.map((text, i) => [text, 1584, 268 + 53 * i, 16, white]),
  ['升级', 1609, 570, 18, ink], ['查看配件', 1790, 570, 18, cyan],
  ['每日挑战', 1590, 691, 20, gold], ['完成三场比赛', 1614, 757, 16, white],
  ['领取奖励', 1798, 820, 15, ink], ['剩余时间', 1570, 820, 14, '#bdd6ee'],
  ['预览', 831, 875, 17, white], ['旋转', 983, 875, 17, white],
  ['重置', 1135, 875, 17, white],
  ['世界频道', 92, 1020, 16, cyan], ['一起玩吗？', 405, 1020, 16, white],
  ['好友', 995, 1020, 18, white], ['组队', 1150, 1020, 18, white],
  ['经典模式', 1428, 1020, 20, white], ['进入', 1744, 1020, 22, ink],
]

export const expected = labels.map(([text, x, y]) => ({ text, x, y }))

export async function makeDenseFixture(page) {
  const data = await page.evaluate(({ labels, nav, slots, stats, ink, cyan, gold }) => {
    const canvas = document.createElement('canvas')
    canvas.width = 1919
    canvas.height = 1079
    // Keep repeated renders on the software path for stable pixel sampling.
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    function rect(x, y, w, h, color) {
      ctx.fillStyle = color
      ctx.fillRect(x, y, w, h)
    }
    function panel(x, y, w, h, fill = '#12233ae8', border = '#6786a8') {
      const shape = new Path2D()
      shape.moveTo(x, y)
      shape.lineTo(x + w - 10, y)
      shape.lineTo(x + w, y + 10)
      shape.lineTo(x + w, y + h)
      shape.lineTo(x + 10, y + h)
      shape.lineTo(x, y + h - 10)
      shape.closePath()
      ctx.fillStyle = fill
      ctx.fill(shape)
      ctx.strokeStyle = border
      ctx.stroke(shape)
      rect(x + 2, y + 2, w - 16, 2, '#ffffff36')
      rect(x + 14, y + h - 4, w - 16, 3, '#040d222b')
    }
    function code(text, x, y, size = 14, color = '#b7cde5') {
      ctx.font = 'bold ' + size + 'px Consolas, monospace'
      ctx.fillStyle = color
      ctx.fillText(text, x, y)
    }
    function diamond(x, y, r, color) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.PI / 4)
      rect(-r, -r, 2 * r, 2 * r, color)
      rect(-r + 4, -r + 4, 2 * r - 8, 2 * r - 8, ink)
      ctx.restore()
    }

    // A deterministic, textured backdrop with a bright center behind the
    // equipment emblem. Noise, arcs and tick marks challenge segmentation.
    let seed = 1219
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const sky = ctx.createRadialGradient(980, 440, 0, 980, 440, 970)
    sky.addColorStop(0, '#c2f2ef')
    sky.addColorStop(0.35, '#467890')
    sky.addColorStop(0.72, '#343758')
    sky.addColorStop(1, '#101f35')
    rect(0, 0, 1919, 1079, sky)
    for (let i = 0; i < 18000; i++) {
      const size = 1 + Math.floor(random() * 4)
      rect(Math.floor(random() * 1919), Math.floor(random() * 1079),
        size, size, i % 2 ? '#f3fcff23' : '#10203824')
    }
    ctx.save()
    ctx.translate(980, 460)
    for (const radius of [240, 260, 304, 310]) {
      ctx.beginPath()
      ctx.arc(0, 0, radius, 0, 2 * Math.PI)
      ctx.strokeStyle = '#d9ffff7a'
      ctx.stroke()
    }
    for (let i = 0; i < 120; i++) {
      ctx.rotate(Math.PI / 60)
      rect(-1, -298, 2, i % 5 ? 7 : 20, '#cbf6fb93')
    }
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3)
      panel(-53, -228, 106, 125, '#224264', '#c4f6ff')
      rect(-35, -209, 70, 5, cyan)
      for (let j = 0; j < 5; j++) rect(-30, -185 + j * 11, 60, 6, '#466783')
    }
    ctx.restore()
    diamond(980, 460, 82, cyan)
    diamond(980, 460, 48, gold)
    code('MK-07', 980, 460, 20)
    code('AXIS   /   E17', 980, 116, 15)

    rect(0, 0, 1919, 84, '#0b1528f7')
    diamond(50, 41, 20, gold)
    code('SECTOR  09', 167, 41, 21, cyan)
    nav.forEach((_, i) => {
      panel(278 + i * 156, 9, 148, 64, i === 2 ? cyan : '#162740')
      if (i === 4) rect(1021, 21, 8, 8, '#ff726c')
    })
    code('ID  70621', 1642, 41, 16)
    diamond(1775, 41, 11, cyan)
    code('4,380', 1835, 41, 17, gold)

    panel(34, 114, 402, 817)
    panel(298, 127, 122, 40, '#b8deef')
    slots.forEach((_, i) => {
      const y = 190 + i * 111
      panel(49, y, 372, 99, i === 0 ? '#deedf7' : '#1f3450')
      panel(63, y + 12, 82, 75, '#12233a')
      diamond(104, y + 49, 16 + i, i % 2 ? cyan : gold)
      code('0' + (i + 1), 104, y + 49)
      code(['XR-70', 'PT-32', 'EDGE', 'ARM-2', 'ECHO', 'KIT-4'][i],
        209, y + 68, 14, i === 0 ? ink : '#a9c5e1')
      code('LV. ' + (17 - 2 * i), 365, y + 39, 15, i === 0 ? ink : gold)
      for (let n = 0; n < 6; n++) rect(330 + 12 * n, y + 63, 9, 5, n <= i ? gold : '#56657a')
    })
    panel(49, 871, 174, 50)
    panel(248, 871, 172, 50, cyan)

    panel(1506, 134, 371, 495)
    panel(1506, 134, 371, 72, '#e0edfa')
    code('17', 1829, 170, 18, ink)
    stats.forEach((_, i) => {
      const y = 268 + 53 * i
      const score = [72, 81, 65, 92, 54][i]
      rect(1653, y - 4, 144, 8, '#51617d')
      rect(1653, y - 4, Math.round(1.44 * score), 8, i % 2 ? gold : cyan)
      code(String(score), 1830, y, 16)
    })
    panel(1528, 540, 162, 60, gold)
    panel(1712, 540, 156, 60)
    panel(1506, 653, 371, 215)
    code('03 / 05', 1798, 691, 15)
    code('2 / 3', 1800, 757, 16, cyan)
    code('08:15:32', 1665, 820)
    panel(1734, 798, 128, 44, gold)
    for (let i = 0; i < 3; i++) panel(770 + 152 * i, 849, 122, 52)

    rect(0, 957, 1919, 122, '#0c1829f0')
    panel(30, 988, 765, 64)
    code('PILOT_29', 238, 1020, 15, gold)
    rect(158, 999, 1, 42, '#526b8b')
    panel(930, 988, 130, 64)
    panel(1085, 988, 130, 64)
    panel(1301, 981, 254, 78)
    panel(1601, 981, 286, 78, gold)
    for (const [text, x, y, size, color] of labels) {
      ctx.font = size + 'px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
      ctx.fillStyle = color
      ctx.fillText(text, x, y)
    }
    return canvas.toDataURL('image/png')
  }, { labels, nav, slots, stats, ink, cyan, gold })
  return { name: 'dense-menu.png', mimeType: 'image/png', buffer: Buffer.from(data.split(',')[1], 'base64') }
}
