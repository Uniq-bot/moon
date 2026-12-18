import { canvas2d, loadImage, type Crop, type Item } from './library'

export function circularCrop(image: HTMLImageElement, crop: Crop) {
  const size = crop.size * Math.min(image.width, image.height)
  const ctx = canvas2d(420, 420)
  ctx.beginPath()
  ctx.arc(210, 210, 210, 0, Math.PI * 2)
  ctx.clip()
  ctx.drawImage(image, crop.x * image.width - size / 2, crop.y * image.height - size / 2,
    size, size, 0, 0, 420, 420)
  return ctx.canvas
}

// Estimate the background from the edges. Only remove similar colors that
// connect to an edge, keeping highlights and shadows inside the flower.
function subjectMask(pixels: Uint8ClampedArray, w: number, h: number, petalsOnly: boolean) {
  const mask = new Uint8Array(w * h)
  const bins = new Map<number, number[]>()
  const queue = new Int32Array(w * h)
  let start = 0, end = 0
  for (let i = 0; i < mask.length; i++) {
    const p = 4 * i
    const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2]
    const edge = i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1
    if (edge && pixels[p + 3] > 200) {
      const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
      const bin = bins.get(key) ?? [0, 0, 0, 0]
      bin[0] += r
      bin[1] += g
      bin[2] += b
      bin[3]++
      bins.set(key, bin)
    }
    if (pixels[p + 3] < 48 || (petalsOnly && g > r * 1.03 && g > b * 1.12 && g - b > 12)) {
      mask[i] = 1
      queue[end++] = i
    }
  }
  const bg = [...bins.values()].sort((a, b) => b[3] - a[3]).slice(0, 8)
    .filter(b => b[3] > (w + h) * 0.045)
    .map(([r, g, b, count]) => [r / count, g / count, b / count])
  function visit(i: number) {
    if (mask[i]) return
    const p = 4 * i
    for (const [r, g, b] of bg) {
      if ((r - pixels[p]) ** 2 + (g - pixels[p + 1]) ** 2 + (b - pixels[p + 2]) ** 2 < 52 ** 2) {
        mask[i] = 1
        queue[end++] = i
        return
      }
    }
  }
  for (let x = 0; x < w; x++) { visit(x); visit(w * (h - 1) + x) }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1) }
  while (start < end) {
    const i = queue[start++]
    if (i >= w) visit(i - w)
    if (i < w * (h - 1)) visit(i + w)
    if (i % w > 0) visit(i - 1)
    if (i % w < w - 1) visit(i + 1)
  }
  if (!petalsOnly) return mask
  // Find the largest contiguous bloom, ignoring stray background detail.
  let best = new Int32Array(0)
  function include(i: number) {
    if (!mask[i]) { mask[i] = 2; queue[end++] = i }
  }
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) continue
    start = end = 0
    include(i)
    while (start < end) {
      const j = queue[start++]
      if (j >= w) include(j - w)
      if (j < w * (h - 1)) include(j + w)
      if (j % w > 0) include(j - 1)
      if (j % w < w - 1) include(j + 1)
    }
    if (end > best.length) best = queue.slice(0, end)
  }
  return best
}

export function isolate(image: HTMLImageElement) {
  const scale = Math.min(1, 800 / Math.max(image.width, image.height))
  const ctx = canvas2d(image.width * scale, image.height * scale)
  const { width, height } = ctx.canvas
  ctx.drawImage(image, 0, 0, width, height)
  const frame = ctx.getImageData(0, 0, width, height)
  const mask = subjectMask(frame.data, width, height, false)
  let removed = 0
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] && frame.data[i * 4 + 3]) {
      frame.data[i * 4 + 3] = 0
      removed++
    }
  }
  if (!removed || removed > width * height * 0.99) return image
  ctx.putImageData(frame, 0, 0)
  return ctx.canvas
}

export async function cutFlower(item: Item) {
  const image = await loadImage(item.cutout ?? item.src)
  if (item.crop) return circularCrop(image, item.crop)
  const scale = 420 / Math.max(image.width, image.height)
  const ctx = canvas2d(image.width * scale, image.height * scale)
  const { width: w, height: h } = ctx.canvas
  ctx.drawImage(image, 0, 0, w, h)
  const frame = ctx.getImageData(0, 0, w, h)
  const selection = subjectMask(frame.data, w, h, true)
  if (selection.length < w * h * 0.012 || selection.length > w * h * 0.84) {
    return circularCrop(image, { x: 0.5, y: 0.5, size: 1 })
  }
  let left = w, top = h, right = 0, bottom = 0
  const output = ctx.createImageData(w, h)
  for (const i of selection) {
    left = Math.min(left, i % w)
    right = Math.max(right, i % w)
    top = Math.min(top, Math.floor(i / w))
    bottom = Math.max(bottom, Math.floor(i / w))
    output.data.set(frame.data.subarray(i * 4, i * 4 + 4), i * 4)
  }
  ctx.putImageData(output, 0, 0)
  const crop = canvas2d(right - left + 1, bottom - top + 1)
  crop.drawImage(ctx.canvas, -left, -top)
  return crop.canvas
}

type Brush = CanvasRenderingContext2D
type Spot = [x: number, y: number, width: number, rotation: number]

function arrangement(count: number): Spot[] {
  if (count === 2) return [[-159, 250, 364, -0.28], [150, 286, 374, 0.29]]
  if (count === 3) return [[0, 183, 342, 0], [-205, 345, 352, -0.35], [157, 374, 366, 0.26]]
  if (count === 4) return [[0, 160, 308, 0.13], [-235, 288, 316, -0.35], [218, 276, 335, 0.34], [-16, 409, 327, -0.08]]
  if (count === 5) return [[-102, 181, 339, -0.12], [127, 194, 325, 0.25], [-254, 351, 335, -0.39],
    [252, 352, 332, 0.39], [-4, 365, 360, 0.11]]
  const rows = count === 6 ? [1, 3, 2] : count === 7 ? [2, 3, 2] : count === 8 ? [2, 3, 3] :
    count === 9 ? [2, 4, 3] : count === 10 ? [3, 4, 3] : count === 11 ? [3, 5, 3] : [3, 5, 4]
  const size = 285 - (count - 6) * 13
  const spots: Spot[] = []
  rows.forEach((n, row) => {
    for (let i = 0; i < n; i++) {
      const spread = row === 0 ? 0.77 : row === 1 ? 1 : 0.86
      const x = (i - (n - 1) / 2) * Math.min(675 / (n - 1 || 1), size) * spread
      spots.push([x, size / 2 + 7 + row * 143 + Math.abs(x) * 0.16 + Math.sin(i * 7 + row) * 17,
        size * (row === 2 ? 1.07 : 1), x / 690 + Math.sin(i * 3 + row) * 0.17])
    }
  })
  return spots
}

function leaf(ctx: Brush, x: number, y: number, angle: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(size, size)
  const green = ctx.createLinearGradient(0, 0, 22, -215)
  green.addColorStop(0, '#235c39')
  green.addColorStop(0.62, '#64994a')
  green.addColorStop(1, '#bfd860')
  ctx.fillStyle = green
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(-66, -126, -6, -169, 25, -218)
  ctx.bezierCurveTo(24, -135, 80, -104, 0, 0)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.fillStyle = '#173b2566'
  ctx.bezierCurveTo(14, -103, -6, -151, 25, -218)
  ctx.bezierCurveTo(24, -135, 80, -104, 0, 0)
  ctx.fill()
  ctx.restore()
}

export async function composeBouquet(items: Item[], count: number) {
  const heads = await Promise.all(items.map(cutFlower))
  const spots = arrangement(count)
  const ctx = canvas2d(980, 850)
  ctx.translate(490, 0)
  leaf(ctx, -36, 478, 0.18, 1.46)
  leaf(ctx, 53, 508, -0.37, 1.67)
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    leaf(ctx, 104, 577, 1.13, 1.3)
    leaf(ctx, 219, 416, 0.61, 1.44)
    leaf(ctx, 141, 417, 0.21, 1.5)
    leaf(ctx, 42, 635, 1.22, 1.07)
    leaf(ctx, 136, 537, 0.91, 1.53)
    ctx.restore()
  }
  for (const [i, [x, y]] of spots.entries()) {
    const knot = x * 0.07 + 15 * Math.sin(i * 4)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(x * 0.96, y + 88, x * 0.38, 526, knot, 664)
    ctx.quadraticCurveTo(knot - x * 0.19, 764, knot - x * 0.33, 793 + 41 * Math.sin(i * 3.4))
    ctx.lineWidth = 15
    ctx.strokeStyle = ['#578843', '#305f30', '#93bd56', '#699639'][i % 4]
    ctx.stroke()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#c4de72'
    ctx.stroke()
  }
  ctx.fillStyle = '#ec8dad'
  ctx.fill(new Path2D('M0 656 Q-138 533 -143 646 Q-141 712 0 670 Q125 720 146 647 Q153 565 0 656 M-14 666 Q-57 732 -155 747 L-127 766 L-122 798 Q-24 768 0 670 Q44 760 141 799 L138 764 L165 750 Q77 732 14 666 Z'))
  ctx.fillStyle = '#932e59'
  ctx.fill(new Path2D('M-19 660 Q-122 604 -120 653 Q-118 687 -19 660 M15 661 Q116 604 118 646 Q114 687 15 661'))
  ctx.fillStyle = '#ffc3cd'
  ctx.fillRect(-37, 640, 74, 46)
  for (const [i, [x, y, width, angle]] of spots.entries()) {
    const head = heads[i % heads.length]
    const fit = Math.min(width, width * 1.05 * head.width / head.height)
    const h = fit * head.height / head.width
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.shadowColor = 'rgba(18, 3, 6, .62)'
    ctx.shadowBlur = 22
    ctx.shadowOffsetY = 10
    ctx.drawImage(head, -fit / 2, -h / 2, fit, h)
    ctx.restore()
  }
  return ctx.canvas
}
