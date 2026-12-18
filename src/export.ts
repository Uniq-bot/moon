import { drawPoster, paper, type Poster } from './poster'
import { canvas2d } from './library'
import { loopSeconds } from './timeline'
import { recordVideo } from './recordVideo'
import { paint, type Art, type Settings } from './ascii'

export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export type Format = 'png' | 'gif' | 'txt' | 'video'

export async function exportArt(format: Format, art: Art | null, settings: Settings, time: number, name: string,
  progress: (value: number) => void, signal: AbortSignal, poster?: Poster) {
  const basename = name.replace(/[^\p{L}\d_-]+/gu, '-').toLowerCase() + (poster ? '-poster' : '-ascii')
  const filename = basename + '.' + format
  if (format === 'txt') {
    if (!art) return
    download(new Blob([art.text], { type: 'text/plain;charset=utf-8' }), filename)
    return
  }
  if (!poster && !art) return
  await document.fonts.ready
  const size = format === 'png' ? 1920 : format === 'video' ? 1080 : 810
  const aspect = poster ? paper[poster.format] : art!.aspect
  const even = (n: number) => format === 'video' ? Math.max(2, Math.round(n / 2) * 2) : n
  const ctx = canvas2d(even(size * Math.min(1, aspect)), even(size / Math.max(1, aspect)), format === 'gif')
  const render = (config: Settings, seconds: number) => poster
    ? drawPoster(ctx, poster, art, config, seconds)
    : paint(ctx, art!, config, seconds, true)
  if (format === 'png') {
    render(settings, time)
    const blob = await new Promise<Blob | null>(resolve => ctx.canvas.toBlob(resolve))
    if (!blob) throw new Error('Could not render this image.')
    download(blob, filename)
    return
  }

  if (format === 'video') {
    const clip = await recordVideo(ctx.canvas, loopSeconds(settings),
      seconds => render({ ...settings, animated: true }, seconds), progress, signal)
    if (!clip) return
    const videoName = basename + '.' + clip.extension
    download(clip.blob, videoName)
    return { blob: clip.blob, filename: videoName }
  }

  const { GIFEncoder, applyPalette, quantize } = await import('gifenc')
  const { width, height } = ctx.canvas
  const encoder = GIFEncoder()
  const animated = { ...settings, animated: true }
  // Use a fully visible pose for the shared GIF palette.
  const duration = loopSeconds(settings)
  render(animated, duration * 0.5)
  const palette = quantize(ctx.getImageData(0, 0, width, height).data, 256)
  const count = art?.flowers ? 96 : 72
  for (let i = 0; i < count; i++) {
    if (signal.aborted) return
    render(animated, i / count * duration)
    const { data } = ctx.getImageData(0, 0, width, height)
    const pixels = applyPalette(data, palette)
    encoder.writeFrame(pixels, width, height, {
      palette: i === 0 ? palette : undefined,
      delay: 1000 * duration / count,
      repeat: 0
    })
    progress(Math.round((i + 1) / count * 100))
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  if (signal.aborted) return
  encoder.finish()
  const blob = new Blob([encoder.bytes()], { type: 'image/gif' })
  download(blob, filename)
  return { blob, filename }
}
