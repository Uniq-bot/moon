import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { Check, CodeXml, Copy, Image as ImageIcon, LoaderCircle, Maximize, Minimize, Minus, Plus, Upload, ScanLine } from 'lucide-react'
import { paint, type Source, type Art, type Settings } from './ascii'

type Props = {
  source: Source | null
  art: Art | null
  settings: Settings
  original: boolean
  compare: (value: boolean) => void
  time: MutableRefObject<number>
  playing: boolean
  seek: number
  dropping: boolean
  notify: (text: string) => void
  name: string
  flowers: boolean
  turn: (angle: number) => void
  stems: number
  setStems: (n: number) => void
  minimum: number
  canRestore: boolean
  backgroundHidden: boolean
  toggleBackground: () => void
}

function copyFallback(text: string) {
  const box = document.createElement('textarea')
  box.value = text
  box.style.position = 'fixed'
  box.style.opacity = '0'
  document.body.appendChild(box)
  box.select()
  const copied = document.execCommand('copy')
  box.remove()
  return copied
}

export function Preview({ source, art, settings, original, compare, time, playing, seek, dropping, notify, name, flowers, turn: setAngle, stems, setStems, minimum, canRestore, backgroundHidden, toggleBackground }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [full, setFull] = useState(false)
  const [zoom, setZoom] = useState(100)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [copied, setCopied] = useState(false)
  const [size, setSize] = useState({ width: 1, height: 1 })
  const copyTimer = useRef<number>(undefined)
  const previousSpeed = useRef(settings.speed)
  const canTurn = flowers && !original && zoom <= 100
  const angle = useRef(settings.angle)
  angle.current = settings.angle

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width, height })
    })
    observer.observe(canvas.current!)
    return () => { observer.disconnect(); clearTimeout(copyTimer.current) }
  }, [])
  useEffect(() => {
    if (!full) return
    function close(event: KeyboardEvent) { if (event.key === 'Escape') setFull(false) }
    document.addEventListener('keydown', close)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', close)
      document.body.style.overflow = ''
    }
  }, [full])
  useEffect(() => {
    setZoom(100)
    setOffset({ x: 0, y: 0 })
  }, [source])
  useEffect(() => {
    time.current = 0
    setCopied(false)
    drag.current = null
  }, [source, settings.motion, time])

  useEffect(() => {
    time.current *= previousSpeed.current / settings.speed
    previousSpeed.current = settings.speed
  }, [settings.speed, time])

  useEffect(() => {
    if (!source || !art) return
    const ctx = canvas.current!.getContext('2d')!
    const dpr = Math.min(3, Math.max(1.5, window.devicePixelRatio) * zoom / 100)
    const { width, height } = size
    ctx.canvas.width = Math.round(width * dpr)
    ctx.canvas.height = Math.round(height * dpr)
    if (original && typeof source !== 'function') {
      const aspect = source.width / source.height
      const w = Math.min(ctx.canvas.width * 0.91, ctx.canvas.height * aspect * 0.9)
      const h = w / aspect
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(source, (ctx.canvas.width - w) / 2, (ctx.canvas.height - h) / 2, w, h)
      return
    }
    let frame: number
    let last = performance.now()
    const draw = (now: number) => {
      if (now - last > 1000 / 30) {
        if (!drag.current || zoom > 100) time.current += Math.min(0.1, (now - last) / 1000)
        last = now
        paint(ctx, art, settings, time.current, false)
      }
      frame = requestAnimationFrame(draw)
    }
    paint(ctx, art, settings, time.current, false)
    if (settings.animated && playing) frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [time, source, art, size, settings, original, zoom, playing, seek])

  const turn = (fraction: number) => {
    if (!canTurn || !art) return
    angle.current += fraction * Math.PI * 2
    setAngle(angle.current)
  }
  const scale = (next: number) => {
    setZoom(next)
    const ratio = Math.max(0, (next - 100) / Math.max(1, zoom - 100))
    if (ratio < 1) setOffset({ x: offset.x * ratio, y: offset.y * ratio })
  }

  const copy = async () => {
    if (!art) return
    try {
      await navigator.clipboard.writeText(art.text)
    } catch {
      if (!copyFallback(art.text)) return notify('Copy unavailable. Export a text file instead.')
    }
    setCopied(true)
    clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopied(false), 1700)
  }

  return <section className={'panel preview' + (full ? ' fullscreen' : '')} style={{ backgroundColor: settings.background }}
    aria-label="Image preview">
    <canvas ref={canvas} aria-label={(original ? 'Original image of ' : 'ASCII art of ') + name}
      className={zoom > 100 ? 'can-pan' : canTurn ? 'can-turn' : ''}
      title={canTurn ? 'Drag to rotate' : undefined} tabIndex={canTurn ? 0 : undefined}
      onKeyDown={e => {
        if (canTurn && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          turn(e.key === 'ArrowLeft' ? -1/24 : 1/24)
        }
      }}
      style={{ transform: 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + zoom / 100 + ')', visibility: art ? 'visible' : 'hidden' }}
      onPointerDown={e => {
        if (!canTurn && zoom <= 100) return
        drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e => {
        if (!drag.current) return
        if (canTurn) {
          turn((e.clientX - drag.current.x) / Math.min(size.width, size.height))
          drag.current.x = e.clientX
          return
        }
        const limit = (delta: number, dimension: number) => {
          const max = (zoom / 100 - 1) * dimension / 2
          return Math.min(max, Math.max(-max, delta))
        }
        setOffset({ x: limit(e.clientX - drag.current.x, size.width), y: limit(e.clientY - drag.current.y, size.height) })
      }}
      onPointerUp={() => { drag.current = null }}
      onPointerCancel={() => { drag.current = null }} />
    {!art && <LoaderCircle className="loading" />}
    {canTurn && <span className="turn-hint">Drag to rotate</span>}
    {flowers ? <div className="counter floating">
      <button disabled={stems <= minimum} onClick={() => setStems(stems - 1)} aria-label="Fewer stems"><Minus size={15} /></button>
      {stems} stems
      <button disabled={stems >= 12} onClick={() => setStems(stems + 1)} aria-label="More stems"><Plus size={15} /></button>
    </div> : <div className="preview-mode floating segmented">
      <button aria-pressed={!original} onClick={() => compare(false)}><CodeXml size={16} />ASCII</button>
      <button aria-pressed={original} onClick={() => compare(true)}><ImageIcon size={15} />Original</button>
    </div>}
    <button className="expand floating" aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen (Esc)' : 'Full screen'} onClick={() => setFull(!full)}>
      {full ? <Minimize size={17} /> : <Maximize size={17} />}
    </button>
    {canRestore && !original && <button className="restore floating" onClick={toggleBackground}
      aria-label={backgroundHidden ? 'Restore background' : 'Remove background'}
      title={backgroundHidden ? 'Restore background' : 'Remove background'}>
      <ScanLine size={16} /><span>{backgroundHidden ? 'Restore' : 'Remove'} background</span>
    </button>}
    <div className="zoom floating">
      <button aria-label="Zoom out" disabled={zoom <= 50} onClick={() => scale(zoom - 25)}><Minus size={16} /></button>
      <button title="Reset zoom" aria-label="Reset zoom" onClick={() => scale(100)}>{zoom}%</button>
      <button aria-label="Zoom in" disabled={zoom >= 300} onClick={() => scale(zoom + 25)}><Plus size={16} /></button>
    </div>
    {!original && <button className="copy floating" onClick={copy} disabled={!art}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy ASCII'}</button>}
    {dropping && <div className="drop"><Upload size={30} />Drop images here</div>}
  </section>
}
