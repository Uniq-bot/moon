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
