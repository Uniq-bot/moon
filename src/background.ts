import { isolate } from './bouquet'
import { canvas2d, loadImage, type Item } from './library'

let worker: Worker | undefined
let ticket = 0

function predict(pixels: Uint8ClampedArray) {
  const id = ++ticket
  const path = new URL('./u2netp.onnx', document.baseURI).href
  worker ??= new Worker(new URL('./mask.worker.ts', import.meta.url), { type: 'module' })
  const instance = worker
  return new Promise<Float32Array>((resolve, reject) => {
    const timeout = setTimeout(() => fail('Background detection timed out'), 30000)
    function cleanup() {
      clearTimeout(timeout)
      instance.removeEventListener('error', fail)
      instance.removeEventListener('message', result)
    }
    function fail(reason: unknown) {
      cleanup()
      reject(reason)
    }
    function result({ data }: MessageEvent) {
      if (data.id !== id) return
      cleanup()
      if (!data.mask) reject(new Error(data.error))
      else resolve(data.mask)
    }
    instance.addEventListener('message', result)
    instance.addEventListener('error', fail)
    instance.postMessage({ pixels, path, id }, [pixels.buffer as ArrayBuffer])
  })
}

// Store the cutout next to the original so restoring it never needs a
// second inference and never destroys the source image.
export async function removeBackground(item: Item): Promise<Item> {
  const image = await loadImage(item.src)
  const ctx = canvas2d(320, 320)
  ctx.drawImage(image, 0, 0, 320, 320)
  const pixels = ctx.getImageData(0, 0, 320, 320).data
  let transparent = 0
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 30) transparent++
  if (transparent > 320 * 320 * 0.04) return item
  try {
    const mask = await predict(pixels)
    let lo = 1, hi = 0
    for (const p of mask) {
      lo = Math.min(lo, p)
      hi = Math.max(hi, p)
    }
    if (hi - lo < 0.1) throw new Error('No clear subject found')
    const alpha = ctx.createImageData(320, 320)
    let sum = 0
    for (let i = 0; i < mask.length; i++) {
      const confidence = (mask[i] - lo) / (hi - lo)
      const t = Math.min(1, Math.max(0, (confidence - 0.14) / 0.57))
      const opacity = t * t * (3 - 2 * t)
      sum += opacity
      alpha.data[4 * i + 3] = opacity * 255
    }
    if (sum < mask.length * 0.005 || sum > mask.length * 0.99) throw new Error('No clear subject found')
    ctx.putImageData(alpha, 0, 0)
    const output = canvas2d(image.width, image.height)
    output.drawImage(image, 0, 0)
    output.globalCompositeOperation = 'destination-in'
    output.imageSmoothingQuality = 'high'
    output.drawImage(ctx.canvas, 0, 0, image.width, image.height)
    return { ...item, cutout: output.canvas.toDataURL('image/webp', 0.94) }
  } catch (error) {
    console.warn('Using edge-based background detection.', error)
    const isolated = isolate(image)
    return isolated instanceof HTMLCanvasElement
      ? { ...item, cutout: isolated.toDataURL('image/webp', 0.94) }
      : item
  }
}
