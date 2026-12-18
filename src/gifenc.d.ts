declare module 'gifenc' {
  type Palette = number[][]
  export function quantize(data: Uint8ClampedArray, size: number): Palette
  export function applyPalette(data: Uint8ClampedArray, colors: Palette): Uint8Array
  export function GIFEncoder(): {
    writeFrame(data: Uint8Array, w: number, h: number, options: { delay: number, palette?: Palette, repeat?: number }): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
  }
}
