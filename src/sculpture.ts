import { cutFlower } from './bouquet'
import { canvas2d, type Item } from './library'

const TAU = 2 * Math.PI
const { sin, cos, abs } = Math
type Point = (x: number, y: number, z: number, r: number, g: number, b: number) => void
export type Sculpture = (angle: number, width: number, height: number, words?: string[], flight?: number, flap?: number) => Uint8ClampedArray

// A curved surface for each flower. Coordinates are relative to its stem:
// u runs across the petals, v goes down the face and d is relief.
function bloom(plot: Point, image: HTMLCanvasElement, size: number, tilt: number, tulip: boolean) {
  const c = cos(tilt), s = sin(tilt)
  const ratio = Math.min(3, image.height / image.width)
  const w = Math.ceil(size / 2.25 / Math.max(1, ratio)), h = Math.max(1, Math.ceil(w * ratio))
  const ctx = canvas2d(w, h)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, w, h)
  const pixels = ctx.getImageData(0, 0, w, h).data
  if (tulip) {
    // Two whorls of three cupped petals. Their tips open away from
    // the flower axis and each overlaps the edge of the next.
    for (let p = 0; p < 6; p++) {
      for (let i = 0; i < 170; i++) {
        const t = i / 169
        for (let j = 0; j < 90; j++) {
          const u = j / 89 * 2 - 1
          const angle = p * TAU / 6 + u * (1.18 - 0.45 * t) + 0.24 * t
          const r = (0.13 + 0.26 * sin(Math.PI * t * 0.85) + 0.06 * t * t + 0.045 * (p % 2) + 0.031 * u) * size
          const y = (0.48 - t * (0.99 - 0.21 * u * u + 0.047 * sin(7 * p))) * size
          const z = r * cos(angle)
          const x = r * sin(angle)
          const ix = Math.floor((0.5 + 0.22 * u + 0.08 * cos(p)) * w)
          const iy = Math.floor((0.79 - 0.58 * t) * h)
          const k = 4 * (ix + iy * w)
          const shade = 0.65 + t * 0.42 + u * 0.21 + 0.09 * cos(2.7 * u)
          const rim = 105 * Math.max(0, (t - 0.81) / 0.19, (abs(u) - 0.91) / 0.09) + 11 * sin(t * 4 + u * 14)
          plot(x, c * y - s * z, s * y + c * z, pixels[k] * shade + rim, pixels[k+1] * shade + rim + 9, pixels[k+2] * shade + rim + 32)
        }
      }
    }
    return
  }
  const radius = Math.min(size, size * w / h) / 2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (x + y * w) * 4
      if (pixels[i + 3] < 96) continue
      const u = x * 2 / w - 1, v = (y * 2 - h) / w
      const rr = u * u + v * v
      const theta = Math.atan2(v, u)
      const lum = (pixels[i] + 2 * pixels[i + 1] + pixels[i + 2]) / 1020
      const folds = 0.091 * sin(8 * theta + 0.6) + 0.035 * sin(15 * theta)
      const d = (0.32 + folds) * rr + 0.24 * Math.exp(-17 * rr) + 0.14 * lum
      plot(u * radius, (v * c - d * s) * radius, (d * c + v * s) * radius, pixels[i], pixels[i + 1], pixels[i + 2])
    }
  }
}

function stem(plot: Point, x: number, y: number, z: number, seed: number) {
  const end = 454 + sin(seed * 34) * 24
  for (let i = 0; i < 390; i++) {
    const h = y + (end - y) * i / 390
    const t = (264 - h) / (264 - y)
    const bend = t * (1.12 - 0.12 * t)
    for (let j = 0; j < 21; j++) {
      const a = TAU * j / 21
      const shade = 0.74 + 0.24 * cos(a + seed)
      plot(x * bend + sin(a) * 11, h, z * bend + cos(a) * 11, 126 * shade, 175 * shade, 64 * shade)
    }
  }
}

function leaves(plot: Point) {
  const n = 11
  for (let k = 0; k < n; k++) {
    const a = k * TAU / n + 1.24
    const len = 286 + 35 * sin(k * 8.4)
    for (let i = 0; i < 184; i++) {
      const t = i / 184
      for (let j = -24; j <= 24; j++) {
        const u = j / 24
        const r = len * t + 13 * abs(u)
        const w = 39 * u * sin(t * Math.PI)
        const y = 176 - 387 * t - 66 * sin(3.4 * t) + 43 * t * cos(k * 11) + w * sin(k)
        const light = 0.7 + (j > 0 ? -0.1 : 0.1) + t * 0.15 + (abs(j) < 2 ? 0.31 : 0)
        plot(r * sin(a) + w * cos(a), y, r * cos(a) - w * sin(a), 99 * light, 175 * light, 88 * light)
      }
    }
  }
}

// A pleated cone with alternating raised rims, a flared base, a wrapped
// band, two ribbon loops and two tails. These share the flowers' axis.
function wrapping(plot: Point) {
  for (let i = 0; i < 820; i++) {
    const a = i * TAU / 820
    const pleat = Math.pow(abs(cos(a * 3)), 4)
    const lip = -51 - 56 * pleat - 24 * sin(a * 4)
    for (let j = 0; j <= 236; j++) {
      const t = j / 236
      const y = lip + (269 - lip) * t
      const radius = (389 - 331 * t) * (0.955 + pleat * 0.086 + 0.025 * cos(9 * a - t * 4))
      const shade = 0.8 + 0.24 * cos(6 * a + 2 * t) + 0.065 * sin(16 * a - 5 * t) + (t < 0.044 ? 0.36 : 0)
      plot(sin(a) * radius, y, cos(a) * radius, 216 * shade, 131 * shade, 157 * shade)
    }
    for (let j = 0; j < 73; j++) {
      const t = j / 72
      const r = (50 + 81 * t) * (0.93 + 0.08 * sin(a * 14))
      const shade = 0.77 + 0.18 * sin(14 * a) + t * 0.15
      plot(sin(a) * r, 280 + t * (142 + 21 * cos(a * 7)), cos(a) * r, 214 * shade, 115 * shade, 152 * shade)
    }
    for (let h = -22; h < 23; h += 2) {
      plot(72 * sin(a), h + 270, 72 * cos(a), 250, 205 + h, 178 + h)
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 220; i++) {
      const t = i / 220
      const a = TAU * t
      for (let j = -12; j <= 12; j++) {
        const q = 0.85 + 0.15 * cos(a)
        plot(side * 76 * (1 - cos(a)), 264 - 54 * sin(a) - 34 * t + j, 84 + 33 * sin(a) + j / 2,
          255 * q, 226 * q, 195 * q)
        plot(side * (t * 118 + j * 1.6), 272 + 118 * t + 23 * sin(t * 4), 83 + 43 * t + 9 * sin(t * 7),
          245 * q, 215 * q, 184 * q)
      }
    }
  }
}

function butterfly(plot: Point, phase: number, flap: number) {
  const a = phase + 0.94
  const wing = 0.54 + 0.49 * sin(flap)
  const ox = 310 * sin(a), oy = -322 + 46 * cos(a * 2), oz = 293 * cos(a)
  const roll = cos(a) * 0.48
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 46; i++) {
      const u = i / 46
      for (let j = -30; j <= 30; j++) {
        const v = j / 30
        const fore = Math.hypot((u - 0.51) * 2, (v + u * 0.64) * 2.15)
        const hind = Math.hypot((u - 0.42) * 2.84, (v - 0.39) * 2.38)
        const edge = Math.min(fore, hind)
        if (edge > 1) continue
        const x = side * u * 91 * cos(wing)
        const y = v * 63 - u * 52 * sin(wing)
        const vein = sin(Math.atan2(v, u) * 16) > 0.92
        const light = edge > 0.83 || vein ? 0.43 : 1
        plot(ox + x * cos(roll) - y * sin(roll), oy + y * cos(roll) + x * sin(roll), oz + u * 63 * sin(wing),
          79 * light, (174 + 72 * u) * light, 255 * light)
      }
    }
  }
}

export async function makeSculpture(items: Item[], count: number, wrapped: boolean, flying: boolean): Promise<Sculpture> {
  const heads = await Promise.all(items.map(cutFlower))
  // Bound peak memory when multiple detailed flower surfaces are generated.
  const chunks: Int16Array[] = []
  const words = ['leaf', 'stem', 'paper', 'ribbon', 'fly']
  let data = new Int16Array(65536 * 7), n = 0, material = 0
  const plot: Point = (x, y, z, r, g, b) => {
    if (n === data.length) {
      chunks.push(data)
      data = new Int16Array(data.length)
      n = 0
    }
    data[n++] = x * 16
    data[n++] = y * 16
    data[n++] = z * 16
    data[n++] = r
    data[n++] = g
    data[n++] = b
    data[n++] = material
  }
  const inner = count < 5 ? 0 : count < 9 ? 1 : count - 7
  const outer = count - inner
  for (let i = 0; i < count; i++) {
    const j = i % items.length
    const tulip = items[j].tulip ?? /tulip/i.test(items[j].name)
    const center = i >= outer
    const a = center ? (i - outer) * TAU / inner + 0.32 : i * TAU / outer + 0.16
    const radius = center ? (inner === 1 ? 0 : 106) : outer === 2 ? 159 : 212 + 12 * sin(i * 12)
    const size = center ? (inner > 1 ? 225 : 332) : Math.min(356, 1480 / outer + 55)
    const x = sin(a) * radius, z = cos(a) * radius
    const y = center ? -296 : -183 + 32 * sin(i * 4)
    const tilt = tulip ? (center ? 0.14 : 0.52) : center ? 1.26 : 0.73 + 0.11 * sin(i * 8)
    material = 1
    stem(plot, x, y, z, i)
    // Never include a private photo's filename in an export.
    material = words.push(tulip ? 'tulip' : items[j].created ? 'bloom' : items[j].id) - 1
    bloom((u, v, d, r, g, b) => {
      plot(x + u * cos(a) + d * sin(a), y + v, z - u * sin(a) + d * cos(a), r, g, b)
    }, heads[j], tulip ? size * 0.85 : size, tilt, tulip)
  }
  material = 0
  leaves(plot)
  if (wrapped) wrapping((x, y, z, r, g, b) => {
    material = g > 176 ? 3 : 2
    plot(x, y, z, r, g, b)
  })
  chunks.push(data.subarray(0, n))
  return projector(chunks, words, flying)
}

// Orthogonal axes, a slightly elevated perspective camera and a fresh
// depth buffer per frame keep even the backs of the blooms visible.
function projector(chunks: Int16Array[], words: string[], flying: boolean): Sculpture {
  const pitch = 0.34
  const ct = cos(pitch), st = sin(pitch)
  return (phase, width, height, labels, flight = 0.64, flap = 0.64 * 8) => {
    const pixels = new Uint8ClampedArray(width * height * 4)
    const depth = new Float32Array(width * height).fill(-Infinity)
    const c = cos(phase), s = sin(phase)
    function project(x: number, y: number, z: number, r: number, g: number, b: number, material = 4) {
      const d = z * ct - y * st
      const scale = 0.00099 / (1 - d / 2950)
      const u = Math.floor(width * (0.5 + x * scale))
      const v = Math.floor(height * (0.51 + (y * ct + z * st) * scale))
      if (u < 0 || v < 0 || u >= width || v >= height) return
      const i = u + v * width
      if (depth[i] >= d) return
      depth[i] = d
      if (labels) labels[i] = words[material]
      const light = 0.91 + d * 0.00048 - x * 0.00019
      pixels[i * 4] = r * light
      pixels[i * 4 + 1] = g * light
      pixels[i * 4 + 2] = b * light
      pixels[i * 4 + 3] = 255
    }
    for (const points of chunks) {
      for (let i = 0; i < points.length; i += 7) {
        const x = points[i] / 16, z = points[i + 2] / 16
        project(c*x + s*z, points[i+1] / 16, c*z - s*x, points[i+3], points[i+4], points[i+5], points[i+6])
      }
    }
    if (flying) butterfly(project, flight, flap)
    return pixels
  }
}
