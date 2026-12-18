import { useEffect, useRef, useState, type MutableRefObject, type PointerEvent, type Dispatch, type SetStateAction } from 'react'
import { ArrowDown, ArrowUp, Circle, Copy, ImagePlus, Layers3, Pause, Play, Plus, Square, Trash2, Type } from 'lucide-react'
import { bounds, drawPoster, faces, layerPose, paper, textLayer, type Layer, type Poster } from './poster'
import { importFile, loadImage } from './library'
import type { Art, Settings } from './ascii'

type Props = {
  art: Art | null
  settings: Settings
  poster: Poster
  setPoster: Dispatch<SetStateAction<Poster>>
  time: MutableRefObject<number>
  playing: boolean
  play: () => void
  seek: number
  notify: (message: string) => void
}

export function PosterStudio({ art, settings, poster, setPoster, time, playing, play, seek, notify }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const textInput = useRef<HTMLTextAreaElement>(null)
  const pendingEdit = useRef<string | null>(null)
  const [selected, select] = useState('art')
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const layer = poster.layers.find(item => item.id === selected)
  const index = poster.layers.findIndex(item => item.id === selected)
  const update = (id: string, patch: Partial<Layer>) => {
    setPoster(current => ({ ...current, layers: current.layers.map(item => item.id === id ? { ...item, ...patch } : item) }))
  }
  function add(newLayer: Layer) {
    setPoster(current => ({ ...current, layers: [...current.layers, newLayer] }))
    select(newLayer.id)
  }
  function addText() {
    const next = textLayer()
    const textRows = poster.layers.filter(item => item.id !== 'art' && !item.kind)
    const candidates = [.25, .36, .58, .69, .81, .46]
    next.y = candidates.find(y => textRows.every(item => Math.abs(item.y - y) >= .075)) ?? .28 + (textRows.length % 8) * .065
    next.size = 64
    pendingEdit.current = next.id
    add(next)
  }
  useEffect(() => {
    if (selected !== pendingEdit.current) return
    pendingEdit.current = null
    textInput.current?.focus({ preventScroll: true })
    textInput.current?.select()
  }, [selected])

  function move(direction: number) {
    if (!layer) return
    setPoster(current => {
      const layers = [...current.layers]
      const from = layers.findIndex(item => item.id === layer.id)
      const to = from + direction
      if (from < 0 || to < 0 || to >= layers.length) return current
      layers.splice(to, 0, ...layers.splice(from, 1))
      return { ...current, layers }
    })
  }

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    const ratio = paper[poster.format]
    ctx.canvas.width = Math.round(720 * Math.min(1, ratio))
    ctx.canvas.height = Math.round(720 / Math.max(1, ratio))
    let handle = 0, last = performance.now()
    function render() {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
      drawPoster(ctx, poster, art, settings, time.current)
      if (layer) {
        // Selection handles belong to the preview, never to the exported image.
        const pose = layerPose(layer, poster, settings, time.current)
        const { w, h } = bounds(layer, art?.aspect ?? 1)
        const zoom = ctx.canvas.width / 1000
        ctx.save()
        ctx.scale(zoom, zoom)
        ctx.translate(pose.x, pose.y)
        ctx.rotate(pose.angle)
        ctx.scale(pose.scale, pose.scale)
        ctx.lineWidth = 1.5 / zoom / pose.scale
        ctx.setLineDash([5 / zoom, 3 / zoom])
        ctx.strokeStyle = '#ffabd1'
        ctx.strokeRect(-w/2-8, -h/2-8, w+16, h+16)
        ctx.restore()
      }
    }
    function animate(now: number) {
      if (now - last >= 1000 / 24) {
        time.current += Math.min(.12, (now - last) / 1000)
        last = now
        render()
      }
      handle = requestAnimationFrame(animate)
    }
    render()
    // Fonts loaded after the first render are redrawn even in a paused preview.
    let disposed = false
    void document.fonts.ready.then(() => { if (!disposed) render() })
    if (playing) handle = requestAnimationFrame(animate)
    return () => { disposed = true; cancelAnimationFrame(handle) }
  }, [poster, settings, art, time, playing, seek, layer])

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const r = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - r.left) / r.width, y: (event.clientY - r.top) / r.height }
  }

  return <>
    <section className="panel poster-preview" aria-label="Poster workspace">
      <div className="studio-heading"><div><span className="eyebrow">PETALTYPE / COMPOSE</span><h2>Poster canvas</h2></div><div className="studio-actions"><span className="paper-readout">{poster.format}</span>
        <button className="btn" type="button" onClick={play}>{playing ? <Pause size={15} /> : <Play size={15} />}{playing ? 'Pause poster' : 'Play poster'}</button>
      </div></div>
      <div className="poster-board">
        <canvas ref={canvas} aria-label="Poster preview" style={{aspectRatio: paper[poster.format]}}
          onPointerDown={event => {
            const p = point(event), ratio = paper[poster.format]
            const hit = [...poster.layers].reverse().find(item => {
              if (item.id === 'art' && !art) return false
              const pose = layerPose(item, poster, settings, time.current)
              const dx = p.x*1000-pose.x, dy = p.y*1000/ratio-pose.y
              const angle = -pose.angle
              const {w,h} = bounds(item, art?.aspect ?? 1)
              return Math.abs(dx*Math.cos(angle)-dy*Math.sin(angle)) <= w*pose.scale/2+8 &&
                Math.abs(dx*Math.sin(angle)+dy*Math.cos(angle)) <= h*pose.scale/2+8
            })
            if (!hit) return
            select(hit.id)
            drag.current = { id: hit.id, dx: p.x-hit.x, dy: p.y-hit.y }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={event => {
            if (!drag.current) return
            const p = point(event), clamp = (n: number) => Math.max(0, Math.min(1, n))
            update(drag.current.id, { x: clamp(p.x-drag.current.dx), y: clamp(p.y-drag.current.dy) })
          }}
          onPointerUp={() => { drag.current = null }}
          onPointerCancel={() => { drag.current = null }} />
      </div>
      <p className="studio-help poster-hint">Drag a layer on the canvas to position it. Top of the layer list means front of the poster.</p>
    </section>
    <aside className="panel poster-inspector" aria-label="Poster settings">
      <div className="studio-heading"><div><span className="eyebrow">DESIGN TOOLS</span><h2><Layers3 size={17} />Layers</h2></div></div>
      <div className="poster-fields">
        <label>Canvas size<select value={poster.format} onChange={e => setPoster({ ...poster, format: e.target.value as Poster['format'] })}>
          {Object.keys(paper).map(size => <option key={size}>{size}</option>)}</select></label>
        <label>Paper color<input type="color" value={poster.background} onChange={e => setPoster({ ...poster, background: e.target.value })} /></label>
        <div className="layer-actions">
          <button className="btn primary" onClick={addText}><Plus size={15} />Add text</button>
          <button className="btn" aria-label="Add circle layer" onClick={() => add({ ...textLayer(), text: 'Circle', kind: 'circle', size: 260, color: '#ed92b8' })}><Circle size={16} /></button>
          <button className="btn" aria-label="Add rectangle layer" onClick={() => add({ ...textLayer(), text: 'Rectangle', kind: 'rectangle', size: 340, color: '#ed92b8' })}><Square size={16} /></button>
          <button className="btn" aria-label="Add image layer" onClick={() => upload.current?.click()}><ImagePlus size={16} /></button>
          <input ref={upload} type="file" accept="image/*" hidden onChange={async e => {
            const file = e.target.files?.[0]
            e.currentTarget.value = ''
            if (!file) return
            try {
              const image = await importFile(file, 'Others')
              add({ ...textLayer(), text: image.name, kind: 'image', image: await loadImage(image.src), size: 370 })
            } catch (error) { notify((error as Error).message) }
          }} />
        </div>
        <p className="stack-label">Layer order <span>Front to back</span></p>
        <div className="layer-list" aria-label="Poster layers">
          {[...poster.layers].reverse().map(item => <button key={item.id} type="button" aria-pressed={selected === item.id}
            onClick={() => select(item.id)}><Type size={13} aria-hidden /><span>{item.id === 'art' ? 'Artwork' : item.text.trim() || 'Text layer'}</span></button>)}
        </div>
        {layer && <div className="layer-actions layer-order-actions">
          <button className="btn" aria-label="Move layer forward" disabled={index === poster.layers.length-1} onClick={() => move(1)}><ArrowUp size={15} />Forward</button>
          <button className="btn" aria-label="Move layer backward" disabled={index === 0} onClick={() => move(-1)}><ArrowDown size={15} />Backward</button>
          <button className="btn" aria-label="Duplicate layer" disabled={layer.id === 'art'} onClick={() => add({ ...layer, id: textLayer().id, x: Math.min(1, layer.x+.03), y: Math.min(1, layer.y+.03) })}><Copy size={15} /></button>
          <button className="btn" aria-label="Remove layer" disabled={layer.id === 'art'} onClick={() => { setPoster({ ...poster, layers: poster.layers.filter(item => item.id !== layer.id) }); select('art') }}><Trash2 size={15} /></button>
        </div>}
        {layer && <div className="layer-properties">
          {layer.id !== 'art' && !layer.kind && <>
            <label className="layer-text">Text<textarea ref={textInput} rows={2} maxLength={240} value={layer.text} onChange={e => update(layer.id, { text: e.target.value })} /></label>
            <label>Typeface<select value={layer.font} onChange={e => update(layer.id, { font: e.target.value as Layer['font'] })}>{faces.map(face => <option key={face}>{face}</option>)}</select></label>
            <label>Alignment<select value={layer.align} onChange={e => update(layer.id, { align: e.target.value as Layer['align'] })}>
              <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
          </>}
          {layer.id !== 'art' && layer.kind !== 'image' && <label>Layer color<input type="color" value={layer.color} onChange={e => update(layer.id, { color: e.target.value })} /></label>}
          <label>Layer motion<select value={layer.motion ?? 'None'} onChange={e => update(layer.id, { motion: e.target.value as Layer['motion'] })}>
            {['None','Float','Pulse','Fade'].map(m => <option key={m}>{m}</option>)}</select></label>
          <label>Size<input type="number" min="10" max="1600" value={layer.size} onChange={e => update(layer.id, { size: Math.max(10, Math.min(1600, +e.target.value || 10)) })} /></label>
          <label>Rotation (°)<input type="number" value={layer.rotation} onChange={e => update(layer.id, { rotation: +e.target.value })} /></label>
          <label>X (%)<input type="number" min="0" max="100" value={Math.round(layer.x*100)} onChange={e => update(layer.id, { x: Math.max(0, Math.min(100, +e.target.value))/100 })} /></label>
          <label>Y (%)<input type="number" min="0" max="100" value={Math.round(layer.y*100)} onChange={e => update(layer.id, { y: Math.max(0, Math.min(100, +e.target.value))/100 })} /></label>
          <label>Opacity (%)<input type="number" min="0" max="100" value={Math.round((layer.opacity ?? 1)*100)} onChange={e => update(layer.id, { opacity: Math.max(0, Math.min(100, +e.target.value))/100 })} /></label>
        </div>}
      </div>
    </aside>
  </>
}
