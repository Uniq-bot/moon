import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Images, Minus, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { Crop, Item } from './library'

export function BouquetIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 9v11M6 11l8 11M18 11l-8 11M8.5 18h7M4 14c0 3 2 4 5 4M20 14c0 3-2 4-5 4"/>
    <path d="M9 5Q8 1 12 3Q16 1 15 5Q18 8 12 9Q6 8 9 5ZM2 9Q0 5 4 6Q7 4 7.5 8Q9 11 6 11.5Q2 12 2 9ZM22 9Q24 5 20 6Q17 4 16.5 8Q15 11 18 11.5Q22 12 22 9Z" />
  </svg>
}

type Props = {
  items: Item[]
  selected: string[]
  bouquet: boolean
  flowers: boolean
  stems: number
  setStems: (n: number) => void
  toggle: () => void
  select: (item: Item) => void
  upload: () => void
  edit: (item: Item) => void
}

export function Shelf({ items, selected, bouquet, flowers, stems, setStems, toggle, select, upload, edit }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  const [arrows, setArrows] = useState([false, false])
  useEffect(() => {
    const el = strip.current!
    function update() {
      setArrows([el.scrollLeft > 2, el.scrollWidth > el.clientWidth + el.scrollLeft + 2])
    }
    const observer = new ResizeObserver(update)
    observer.observe(el)
    update()
    el.addEventListener('scroll', update)
    return () => { observer.disconnect(); el.removeEventListener('scroll', update) }
  }, [items])
  useEffect(() => {
    if (bouquet) return
    const el = strip.current!
    const selected = el.querySelector<HTMLElement>('[aria-pressed="true"]')?.parentElement
    if (!selected) return
    const delta = selected.getBoundingClientRect().left - el.getBoundingClientRect().left
    if (delta < 0 || delta + selected.clientWidth > el.clientWidth)
      el.scrollBy({ left: delta, behavior: 'smooth' })
  }, [selected, bouquet])
  function scroll(direction: number) {
    strip.current?.scrollBy({ left: direction * strip.current.clientWidth * 0.74, behavior: 'smooth' })
  }

  return <section className="shelf">
    <div className="shelf-heading">
      <h2><Images size={19} />{bouquet ? 'Select flowers' : flowers ? 'Flower library' : 'Image library'}
        <span className="count">{bouquet ? selected.length : items.length}</span>
      </h2>
      {bouquet && <div className="counter">
        <button disabled={stems <= Math.max(2, selected.length)} onClick={() => setStems(stems - 1)} aria-label="Fewer stems"><Minus size={14} /></button>
        {stems} stems
        <button disabled={stems >= 12} onClick={() => setStems(stems + 1)} aria-label="More stems"><Plus size={14} /></button>
      </div>}
      {flowers && <button className="bouquet-button" aria-pressed={bouquet} onClick={toggle}>
        {bouquet ? <X size={16} /> : <BouquetIcon />}{bouquet ? 'Exit bouquet' : 'Make bouquet'}
      </button>}
    </div>
    <div className="strip-wrapper">
      <div className="strip" ref={strip}>
        {items.map(item => {
          const active = selected.includes(item.id)
          return <div className="tile" key={item.id}>
            <button aria-pressed={active} className="tile-button" title={item.name} onClick={() => select(item)}>
              <img alt="" src={item.cutout ?? item.src} draggable={false} />
              <span>{item.name}</span>
              {(active || bouquet) && <i className="checked">{active && <Check size={12} strokeWidth={3} />}</i>}
            </button>
            {item.created && <button className="edit" aria-label={'Edit ' + item.name} title="Edit library item" onClick={() => edit(item)}>
              <Pencil size={13} /></button>}
          </div>
        })}
        <button className="tile add" onClick={upload}><Plus size={23} />{flowers ? 'Add flower' : 'Add image'}</button>
      </div>
      {arrows[0] && <button className="previous arrow" onClick={() => scroll(-1)} aria-label="Previous images"><ChevronLeft size={18} /></button>}
      {arrows[1] && <button className="next arrow" onClick={() => scroll(1)} aria-label="More images"><ChevronRight size={18} /></button>}
    </div>
  </section>
}

export function EditDialog({ item, commit, remove, close }: {
  item: Item; commit: (item: Item) => void; remove: () => void; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(item.name)
  const [crop, setCrop] = useState(item.crop)
  const [confirm, setConfirm] = useState(false)
  const [ratio, setRatio] = useState(1)
  const flowers = item.section === 'Flowers'
  useEffect(() => { dialog.current?.showModal() }, [])
  function focusCrop(next: Crop) {
    const bound = (value: number, min: number) => Math.min(1 - min, Math.max(min, value))
    setCrop({
      ...next, x: bound(next.x, next.size / 2 / Math.max(1, ratio)),
      y: bound(next.y, next.size / 2 * Math.min(1, ratio))
    })
  }
  return <dialog ref={dialog} onCancel={close} aria-labelledby="edit-title">
    <form onSubmit={e => {
      e.preventDefault()
      if (confirm) remove()
      else if (name.trim()) commit({ ...item, name: name.trim(), crop })
    }}>
      <div className="dialog-heading">
        <h2 id="edit-title">{confirm ? 'Remove from library?' : flowers ? 'Edit flower' : 'Edit image'}</h2>
        <button type="button" aria-label="Close" onClick={close}><X size={20} /></button>
      </div>
      {confirm ? <p>This will remove “{item.name}” from this browser.</p> : <>
        <label className="field-group">Name<input className="field" value={name} maxLength={60} onChange={e => setName(e.target.value)} /></label>
        {flowers && <>
          <div className="field-group">Bouquet cutout
            <div className="segmented colors">
              <button type="button" onClick={() => setCrop(undefined)} aria-pressed={!crop}>Automatic</button>
              <button type="button" onClick={() => focusCrop(crop ?? { x: 0.5, y: 0.5, size: 0.7 })} aria-pressed={!!crop}>Custom crop</button>
            </div>
          </div>
          {crop && <div className="crop">
            <p>Click the center of the bloom and adjust its size.</p>
            <div className="crop-target" onPointerDown={e => {
              const box = e.currentTarget.getBoundingClientRect()
              focusCrop({ ...crop, x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height })
            }}>
              <img src={item.cutout ?? item.src} draggable={false} alt={item.name} onLoad={e => {
                setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)
              }} />
              <span style={{ top: crop.y * 100 + '%', left: crop.x * 100 + '%', width: 100 * crop.size / Math.max(1, ratio) + '%' }} />
            </div>
            <input type="range" min="0.08" max="1" step="0.01" aria-label="Bloom size" value={crop.size}
              onChange={e => focusCrop({ ...crop, size: Number(e.target.value) })} />
          </div>}
        </>}
      </>}
      <div className="dialog-actions">
        {confirm ? <>
          <button type="button" className="btn" onClick={() => setConfirm(false)}>Cancel</button>
          <button className="btn danger" type="submit">Remove</button>
        </> : <>
          <button type="button" className="remove" onClick={() => setConfirm(true)}><Trash2 size={15} />Remove</button>
          <button type="submit" disabled={!name.trim()} className="btn primary">Save changes</button>
        </>}
      </div>
    </form>
  </dialog>
}
