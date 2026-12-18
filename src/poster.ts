import { paint, type Art, type Settings } from './ascii'
import { canvas2d } from './library'
import { loopSeconds } from './timeline'

export const paper = {
  'Portrait · 4:5': 4/5,
  'Square · 1:1': 1,
  'Story · 9:16': 9/16,
  'Landscape · 3:2': 3/2
}
export const faces = ['ASCII', 'Sans', 'Serif', 'Mono'] as const

// Positions are fractions of the page. Sizes use a 1000-unit design width.
export type Layer = {
  id: string
  kind?: 'circle' | 'rectangle' | 'image'
  image?: HTMLImageElement
  opacity?: number
  motion?: 'None' | 'Float' | 'Pulse' | 'Fade'
  x: number
  y: number
  size: number
  rotation: number
  text: string
  color: string
  font: typeof faces[number]
  align: 'left' | 'center' | 'right'
}
export type Poster = {
  format: keyof typeof paper
  background: string
  layers: Layer[]
}

export function textLayer(): Layer {
  return {
    id: Math.random().toString(36).slice(2), x: 0.5, y: 0.5, size: 90, rotation: 0,
    text: 'Your text', color: '#fff3eb', font: 'Mono', align: 'center'
  }
}

export function starter(flowers: boolean): Poster {
  return {
    format: 'Portrait · 4:5', background: '#0c0b10',
    layers: [
      { ...textLayer(), id: 'art', text: flowers ? 'Bouquet' : 'Image', size: 970, y: 0.514 },
      { ...textLayer(), text: flowers ? 'IN BLOOM' : 'IN FOCUS', font: 'ASCII', y: 0.103, size: 174, color: '#ffafcb' },
      { ...textLayer(), text: flowers ? 'A little spring, just for you' : 'A moment in time', font: 'Serif', y: 0.905, size: 57 }
    ]
  }
}

function font(layer: Layer, size = layer.size) {
  switch (layer.font) {
    case 'ASCII': return '900 ' + size + 'px "Geist Variable", sans-serif'
    case 'Mono': return '500 ' + size + 'px "Geist Mono Variable", monospace'
    case 'Serif': return 'italic ' + size + 'px Georgia, "Liberation Serif", serif'
    default: return '630 ' + size + 'px "Geist Variable", sans-serif'
  }
}

const measure = canvas2d(1, 1)
function lines(layer: Layer) { return layer.text.split('\n').slice(0, 16) }

export function bounds(layer: Layer, aspect: number) {
  if (layer.kind === 'image' && layer.image) aspect = layer.image.width / layer.image.height
  if (layer.kind === 'circle' || layer.kind === 'rectangle') return { w: layer.size, h: layer.kind === 'rectangle' ? layer.size * .62 : layer.size }
  if (layer.id === 'art' || layer.kind === 'image') return {
    w: layer.size * Math.min(1, aspect), h: layer.size / Math.max(1, aspect)
  }
  measure.font = font(layer)
  const rows = lines(layer)
  const width = Math.max(...rows.map(line => measure.measureText(line).width), layer.size * 0.4)
  return { w: width + layer.size * 0.08, h: rows.length * layer.size * 1.14 }
}

// Cache letters as glyph positions so poster text stays identical at
// preview size, in every GIF frame and at print resolution.
const typeCache = new Map<string, { x: number; y: number; glyph: string }[]>()
function asciiLine(text: string) {
  const cached = typeCache.get(text)
  if (cached) return cached
  const glyphs = []
  const height = 17
  const face = '900 ' + height + 'px "Geist Variable", sans-serif'
  measure.font = face
  const ctx = canvas2d(measure.measureText(text).width * 1.5 + 3, 24)
  ctx.scale(1.5, 1)
  ctx.font = face
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, 0, height)
  const { width } = ctx.canvas
  const pixels = ctx.getImageData(0, 0, width, 24).data
  const signs = '+*#@x%o'
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 95) continue
    const x = i / 4 % width, y = Math.floor(i / 4 / width)
    glyphs.push({ x: (x + 0.5) / 1.5 / height, y: (y - 10) / height,
      glyph: signs[(x * 11 + y * 3) % signs.length] })
  }
  if (typeCache.size >= 60) typeCache.clear()
  typeCache.set(text, glyphs)
  return glyphs
}

function drawText(ctx: CanvasRenderingContext2D, layer: Layer) {
  const { size, color, align } = layer
  const { w, h } = bounds(layer, 1)
  const x = align === 'center' ? 0 : (w - size * 0.08) / 2 * (align === 'left' ? -1 : 1)
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.textAlign = align
  ctx.font = font(layer)
  lines(layer).forEach((line, i) => {
    const y = size * 1.14 * (i + 0.5) - h / 2
    if (layer.font !== 'ASCII') {
      ctx.fillText(line, x, y)
      return
    }
    ctx.save()
    const width = ctx.measureText(line).width
    const left = x - (align === 'center' ? width / 2 : align === 'right' ? width : 0)
    ctx.font = 'bold ' + size * 0.065 + 'px monospace'
    ctx.textAlign = 'center'
    for (const point of asciiLine(line)) ctx.fillText(point.glyph, left + point.x * size, y + point.y * size)
    ctx.restore()
  })
}

export function layerPose(layer: Layer, poster: Poster, settings: Settings, seconds: number) {
  const phase = seconds / loopSeconds(settings) * Math.PI * 2
  const wave = Math.sin(phase)
  return {
    x: layer.x * 1000,
    y: layer.y * 1000 / paper[poster.format] + (layer.motion === 'Float' ? wave * 27 : 0),
    angle: layer.rotation * Math.PI / 180,
    scale: layer.motion === 'Pulse' ? 1 + wave * .08 : 1,
    alpha: (layer.opacity ?? 1) * (layer.motion === 'Fade' ? .67 + .33 * Math.cos(phase) : 1),
  }
}

const surfaces = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()
const silhouettes = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()
export function drawPoster(ctx: CanvasRenderingContext2D, poster: Poster, art: Art | null, settings: Settings, seconds: number) {
  const { width, height } = ctx.canvas
  ctx.fillStyle = poster.background
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  ctx.scale(width / 1000, width / 1000)
  for (const [index, layer] of poster.layers.entries()) {
    ctx.save()
    const pose = layerPose(layer, poster, settings, seconds)
    ctx.globalAlpha = pose.alpha
    ctx.translate(pose.x, pose.y)
    ctx.rotate(pose.angle)
    ctx.scale(pose.scale, pose.scale)
    if (layer.kind) {
      const { w, h } = bounds(layer, 1)
      ctx.fillStyle = layer.color
      if (layer.kind === 'image' && layer.image) ctx.drawImage(layer.image, -w / 2, -h / 2, w, h)
      else if (layer.kind === 'rectangle') ctx.fillRect(-w / 2, -h / 2, w, h)
      else if (layer.kind === 'circle') {
        ctx.beginPath()
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (layer.id !== 'art') drawText(ctx, layer)
    else if (art) {
      const { w, h } = bounds(layer, art.aspect)
      const targetW = Math.max(1, Math.round(w * width / 1000))
      const targetH = Math.max(1, Math.round(h * width / 1000))
      let buffer = surfaces.get(ctx.canvas)
      if (!buffer || buffer.canvas.width !== targetW || buffer.canvas.height !== targetH) {
        buffer = canvas2d(targetW, targetH)
        surfaces.set(ctx.canvas, buffer)
      }
      let silhouette: CanvasRenderingContext2D | undefined
      if (index > 0 && art.flowers) {
        silhouette = silhouettes.get(buffer.canvas)
        if (!silhouette) {
          silhouette = canvas2d(targetW, targetH)
          silhouettes.set(buffer.canvas, silhouette)
        }
      }
      // Composite the paper-colored silhouette with the glyphs before drawing
      // this layer, so artwork opacity applies to both as a single layer.
      paint(buffer, art, settings, seconds, false,
        silhouette ? { ctx: silhouette, paper: poster.background } : undefined)
      ctx.drawImage(buffer.canvas, -w / 2, -h / 2, w, h)
    }
    ctx.restore()
  }
  ctx.restore()
}
