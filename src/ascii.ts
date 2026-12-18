import { canvas2d } from './library'

export const sets = {
  Standard: ' .,:;-+=*oxX%#@',
  Detailed: " .'\x60^\",:;Il!i~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  Minimal: ' .:+=#@',
  Binary: ' 01',
  Blocks: ' ░▒▓█',
  Custom: ''
}
export type Motion = 'Gentle breeze' | 'Bloom' | 'Shimmer' | 'Wave' | 'Cascade'
export type Settings = {
  set: keyof typeof sets
  custom: string
  density: number
  brightness: number
  contrast: number
  color: 'Full color' | 'Mono' | 'Tint'
  tint: string
  background: string
  animated: boolean
  motion: Motion
  speed: number
}

export const defaults: Settings = {
  set: 'Standard', custom: ' .*+oO#@', density: 100, brightness: 100, contrast: 100,
  color: 'Full color', tint: '#ffabc9', background: '#09090b',
  animated: !window.matchMedia('(prefers-reduced-motion: reduce)').matches, motion: 'Gentle breeze', speed: 1
}

export type Source = HTMLImageElement | HTMLCanvasElement

type Cell = { x: number; y: number; char: string; ink: string; seed: number; tone: number }
export type Art = {
  cells: Cell[]
  text: string
  cols: number
  rows: number
  aspect: number
  flowers: boolean
  light: boolean
}

function clamp(x: number, max = 1) { return Math.max(0, Math.min(max, x)) }
function random(i: number) {
  const seed = Math.sin(i * 43.783 + 7) * 24672.372
  return seed - Math.floor(seed)
}

function rgb(hex: string) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
}
function luminance([r, g, b]: number[]) { return (r * 0.25 + g * 0.62 + b * 0.13) / 255 }

export function convert(source: Source, settings: Settings, flowers: boolean): Art {
  const { density, contrast, brightness, background, color, tint, set } = settings
  const ramp = Array.from((set === 'Custom' ? settings.custom : sets[set]) || sets.Standard)
  const aspect = source.width / source.height
  const cols = Math.max(1, Math.round(density * Math.min(aspect, 1)))
  const rows = Math.max(1, Math.round(density / Math.max(aspect, 1) * 0.61))
  const ctx = canvas2d(cols, rows)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, cols, rows)
  const pixels = ctx.getImageData(0, 0, cols, rows).data
  const cells: Cell[] = []
  const lines = []
  const light = luminance(rgb(background)) > 0.58
  const ink = rgb(color === 'Mono' ? light ? '#141419' : '#ffffff' : tint)
  const adjust = (v: number) => clamp(((v - 127.5) * contrast / 100 + 127.5) * brightness / 100, 255)
  for (let y = 0; y < rows; y++) {
    let line = ''
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4
      const alpha = pixels[i + 3] / 255
      const pixel = [adjust(pixels[i]), adjust(pixels[i + 1]), adjust(pixels[i + 2])]
      const peak = Math.max(...pixel) / 255
      // Preserve saturated reds and blues without flattening their shadows.
      const level = luminance(pixel) * 0.65 + peak * 0.35
      const tone = (light ? 1 - level : level) * alpha
      if (alpha < 0.12 || tone < 0.032) {
        line += ' '
        continue
      }
      const seed = random(i)
      const value = tone ** 0.67 + (seed - 0.5) * 0.33
      const idx = Math.min(ramp.length - 1, Math.max(1, Math.round(value * (ramp.length - 1))))
      const char = ramp[idx]
      line += char
      if (char === ' ') continue
      const channels = color === 'Full color'
        ? pixel.map(v => light ? v * 0.78 : v * (1.05 + 0.80 * (1 - peak)) + 14)
        : ink.map(v => light ? 255 - (255 - v) * (0.4 + tone * 0.6) : v * (0.4 + tone * 0.6))
      const style = 'rgba(' + channels.map(v => Math.round(clamp(v, 255))).join(',') + ',' + Math.min(1, alpha * 1.45) + ')'
      cells.push({ x, y, char, ink: style, seed, tone })
    }
    lines.push(line)
  }
  return { cells, text: lines.join('\n'), cols, rows, aspect, flowers, light }
}

const tau = Math.PI * 2
export const period = 6
const glows = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()

function pollen(ctx: CanvasRenderingContext2D, art: Art, phase: number, unit: number, color: Settings['color'], tint: string) {
  const { width, height } = ctx.canvas
  const palette = color === 'Full color' ? ['#ffa5c7', '#ffe69c', '#f58aa7', '#ffcddc'] : [color === 'Tint' ? tint : art.light ? '#111111' : '#ffffff']
  for (let i = 0; i < 55; i++) {
    const s = random(i + 710)
    const x = width / 2 + (i % 2 === 1 ? -1 : 1) * (0.16 + 0.31 * random(i + 23)) * width
    const y = height * (0.08 + 0.84 * random(i + 537))
    const t = phase + s * tau
    ctx.globalAlpha = (0.18 + 0.68 * s) * (0.67 + 0.33 * Math.sin(t * 2))
    ctx.fillStyle = palette[i % palette.length]
    ctx.font = '500 ' + Math.max(5, (0.55 + s * 0.96) * unit) + 'px monospace'
    ctx.fillText(i % 6 === 0 ? '+' : i % 4 === 0 ? '*' : '.', x + unit * 1.25 * Math.sin(t), y + unit * 1.7 * Math.cos(t))
  }
  ctx.globalAlpha = 1
}

// Express motion in character coordinates so every glyph stays crisp and
// independently colored at any preview or export resolution.
export function paint(ctx: CanvasRenderingContext2D, art: Art, settings: Settings, seconds: number, backdrop: boolean) {
  const { width, height } = ctx.canvas
  const { cells, cols, rows, aspect } = art
  ctx.clearRect(0, 0, width, height)
  const w = Math.min(width * 0.91, height * 0.9 * aspect)
  const h = w / aspect
  const cw = w / cols, ch = h / rows
  const left = (width - w + cw) / 2
  const top = (height - h + ch) / 2
  const phase = ((seconds * settings.speed / period) % 1) * tau
  const motion = settings.animated ? settings.motion : null
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  if (art.flowers && motion === 'Gentle breeze') pollen(ctx, art, phase, Math.min(height, width) / 58, settings.color, settings.tint)
  ctx.font = 'bold ' + Math.max(1, Math.min(ch * 1.02, cw * 1.67)) + 'px "DejaVu Sans Mono", "Liberation Mono", monospace'
  const wind = Math.sin(phase) + Math.sin(phase * 2) * 0.33
  const stage = (1 - Math.cos(phase)) / 2
  for (const cell of cells) {
    const { x, y, seed, char, ink } = cell
    const u = (x + 0.5) / cols, v = (y + 0.5) / rows
    let dx = 0, dy = 0
    if (motion === 'Gentle breeze') {
      dx = wind * (1 - v * v) * w * 0.028 + Math.sin(phase * 2 + v * 4) * (1 - v) * cw * 0.38
      dy = wind * (u - 0.5) * (1 - v) * h * 0.029
    } else if (motion === 'Bloom') {
      const dist = Math.hypot(u - 0.5, v - 0.4)
      const growth = clamp(stage * 3.4 - dist * 1.35 - seed * 0.21)
      if (growth <= 0) continue
      dx = (0.5 - u) * (1 - growth) ** 2 * w
      dy = (0.55 - v) * (1 - growth) ** 2 * h
      ctx.globalAlpha = growth
    } else if (motion === 'Wave') {
      dy = 0.032 * h * Math.sin(phase * 2 + u * 7 + v)
    } else if (motion === 'Cascade') {
      const progress = clamp(stage * 2.5 - v * 0.72 - random(x) * 0.67)
      if (progress === 0) continue
      dy = -((1 - progress) ** 2) * h * 0.63
      ctx.globalAlpha = progress
    } else if (motion === 'Shimmer') {
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin((u + v) * 6 - phase * 2 + seed * 2.2)
    }
    const sparkle = motion === 'Shimmer' && Math.cos(phase * 3 + seed * tau) > 0.985
    ctx.fillStyle = sparkle ? (art.light ? '#393942' : '#fff7ef') : ink
    ctx.fillText(sparkle ? '*' : char, left + x * cw + dx, top + y * ch + dy)
  }
  ctx.globalAlpha = 1
  // Downsample the painted characters to get a soft halo following the
  // current pose. No source photo is layered into the finished ASCII.
  ctx.globalCompositeOperation = 'destination-over'
  if (!art.light) {
    const gw = Math.max(1, Math.round(width / cw / 1.5))
    const gh = Math.max(1, Math.round(height / ch))
    let glow = glows.get(ctx.canvas)
    if (!glow || glow.canvas.width !== gw || glow.canvas.height !== gh) {
      glow = canvas2d(gw, gh)
      glows.set(ctx.canvas, glow)
    }
    glow.clearRect(0, 0, gw, gh)
    glow.imageSmoothingQuality = 'high'
    glow.drawImage(ctx.canvas, 0, 0, gw, gh)
    ctx.globalAlpha = 0.52
    ctx.drawImage(glow.canvas, 0, 0, width, height)
    ctx.globalAlpha = 1
  }
  if (backdrop) {
    ctx.fillStyle = settings.background
    ctx.fillRect(0, 0, width, height)
  }
  ctx.globalCompositeOperation = 'source-over'
}
