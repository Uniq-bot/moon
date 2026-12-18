import { canvas2d } from './library'
import { paint, period, type Art, type Settings } from './ascii'

export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export type Format = 'png' | 'gif' | 'txt'

export async function exportArt(format: Format, art: Art, settings: Settings, time: number, name: string,
  progress: (value: number) => void, signal: AbortSignal) {
  const filename = name.replace(/[^\p{L}\d_-]+/gu, '-').toLowerCase() + '-ascii.' + format
  if (format === 'txt') {
    download(new Blob([art.text], { type: 'text/plain;charset=utf-8' }), filename)
    return
  }
  const size = format === 'png' ? 1920 : 810
  const ctx = canvas2d(size * Math.min(1, art.aspect), size / Math.max(1, art.aspect), true)
  if (format === 'png') {
    paint(ctx, art, settings, time, true)
    const blob = await new Promise<Blob | null>(resolve => ctx.canvas.toBlob(resolve))
    if (!blob) throw new Error('Could not render this image.')
    download(blob, filename)
    return
  }

  const { GIFEncoder, applyPalette, quantize } = await import('gifenc')
  const { width, height } = ctx.canvas
  const encoder = GIFEncoder()
  const animated = { ...settings, animated: true }
  // Use a fully visible frame for the shared palette, even for bloom/cascade.
  paint(ctx, art, animated, period / (2 * settings.speed), true)
  const palette = quantize(ctx.getImageData(0, 0, width, height).data, 256)
  const count = 72
  for (let i = 0; i < count; i++) {
    if (signal.aborted) return
    paint(ctx, art, animated, i / count * period / settings.speed, true)
    const { data } = ctx.getImageData(0, 0, width, height)
    const pixels = applyPalette(data, palette)
    encoder.writeFrame(pixels, width, height, {
      palette: i === 0 ? palette : undefined,
      delay: 1000 * period / count / settings.speed
    })
    progress(Math.round((i + 1) / count * 100))
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  if (signal.aborted) return
  encoder.finish()
  download(new Blob([encoder.bytes()], { type: 'image/gif' }), filename)
}
