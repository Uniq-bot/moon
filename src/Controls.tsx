import { useState, useRef, useEffect, type CSSProperties, type ReactNode } from 'react'
import { Check, ChevronDown, CircleOff, Contrast, Droplet, Flower2, RotateCcw, SlidersHorizontal, Sparkles, Waves, Wind, Plus, ArrowDownWideNarrow } from 'lucide-react'
import { sets, type Motion, type Settings } from './ascii'

type SliderProps = {
  label: string
  value: number
  min: number
  max: number
  change: (value: number) => void
  unit?: string
  step?: number
}

function Slider({ label, value, min, max, change, unit = '', step = 1 }: SliderProps) {
  return <label className="slider">
    <span className="slider-label">{label}<output>{value}{unit}</output></span>
    <input type="range" aria-label={label} min={min} max={max} value={value} step={step}
      style={{ '--fill': (value - min) / (max - min) * 100 + '%' } as CSSProperties}
      onChange={e => change(Number(e.target.value))} />
  </label>
}

export function Menu({ trigger, label, children, buttonClass = 'field', position = '' }:
  { trigger: ReactNode; label: string; children: ReactNode; buttonClass?: string; position?: string }) {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        menu.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return <div className={'menu ' + position} ref={menu}>
    <button aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)} className={buttonClass}>
      {trigger}<ChevronDown className="chevron" size={16} />
    </button>
    {open && <div className="popup" onClick={() => setOpen(false)}>{children}</div>}
  </div>
}

const backgrounds = [
  ['#09090b', 'Black'], ['#24252b', 'Graphite'], ['#142037', 'Midnight'], ['#342235', 'Plum'],
  ['#16342b', 'Forest'], ['#fff6e8', 'Cream'], ['#ffffff', 'White']
]
const motionIcons = {
  'Gentle breeze': Wind, 'Bloom': Flower2, 'Shimmer': Sparkles, 'Wave': Waves, 'Cascade': ArrowDownWideNarrow
}

export function Controls({ settings: s, change, reset, flowers }:
  { settings: Settings; change: (patch: Partial<Settings>) => void; reset: () => void; flowers: boolean }) {
  const MotionIcon = motionIcons[s.motion]
  return <aside className="controls panel" aria-label="Studio settings">
    <div className="controls-title">
      <h2><SlidersHorizontal size={19} />Adjustments</h2>
      <button className="reset" onClick={reset}><RotateCcw size={14} />Reset</button>
    </div>
    <div className="tuning">
      <div className="field-group">
        <span>Character set</span>
        <Menu label={'Character set, ' + s.set} trigger={<>{s.set}<span className="sample">{sets[s.set] || s.custom}</span></>}>
          {(Object.keys(sets) as Settings['set'][]).filter(set => flowers || set !== 'Botanical').map(set =>
            <button key={set} onClick={() => change({ set })}>{set}<span className="sample">{sets[set]}</span>{set === s.set && <Check size={15} />}</button>)}
        </Menu>
        {s.set === 'Custom' && <input aria-label="Custom characters, sparse to dense" placeholder="Characters, sparse to dense"
          className="field custom-set" maxLength={70} value={s.custom} onChange={e => change({ custom: e.target.value })} />}
      </div>
      <Slider label="Density" min={28} max={220} value={s.density} change={density => change({ density })} />
      <Slider label="Brightness" min={10} max={160} value={s.brightness} unit="%" change={brightness => change({ brightness })} />
      <Slider label="Contrast" min={0} max={200} value={s.contrast} unit="%" change={contrast => change({ contrast })} />
      <div className="field-group">
        <span>Color mode</span>
        <div className="segmented colors">
          {(['Full color', 'Mono', 'Tint'] as const).map(color =>
            <button key={color} aria-pressed={s.color === color} onClick={() => change({ color })}>
              {color === 'Full color' ? <span className="rainbow" /> : color === 'Mono' ? <Contrast size={15} /> : <Droplet size={15} />}
              {color}
            </button>)}
        </div>
        {s.color === 'Tint' && <label className="tint field"><span className="circle" style={{ background: s.tint }} />
          {s.tint.toUpperCase()}<input type="color" aria-label="Tint color" value={s.tint} onChange={e => change({ tint: e.target.value })} /></label>}
      </div>
      <div className="field-group background">
        <span>Background</span>
        <div className="swatches">
          {backgrounds.map(([hex, name]) => <button className="circle" key={hex} aria-label={name + ' background'}
            title={name} style={{ backgroundColor: hex }} aria-pressed={hex === s.background}
            onClick={() => change({ background: hex })} />)}
          <label className="circle custom-background" title="Custom background"
            data-selected={!backgrounds.some(([hex]) => hex === s.background)}
            style={{ backgroundColor: backgrounds.some(([hex]) => hex === s.background) ? '' : s.background }}>
            <Plus size={16} /><input type="color" aria-label="Custom background" value={s.background} onChange={e => change({ background: e.target.value })} />
          </label>
        </div>
      </div>
    </div>
    <div className="animation">
      <div className="animation-title">
        <h2><Waves size={20} />Animation</h2>
        <button className="toggle" role="switch" aria-checked={s.animated} aria-label="Animation" onClick={() => change({ animated: !s.animated })}><span /></button>
      </div>
      <Menu position="up" label={'Animation style, ' + s.motion} trigger={<><MotionIcon size={18} />{s.motion}</>}>
        {(Object.keys(motionIcons) as Motion[]).filter(key => flowers || key !== 'Bloom').map(motion => {
          const Icon = motionIcons[motion]
          return <button key={motion} onClick={() => change({ motion, animated: true })}>
            <Icon size={17} />{motion}{motion === s.motion && <Check size={15} />}</button>
        })}
      </Menu>
      {flowers && <div className="accessories">
        <label><input type="checkbox" checked={s.wrapped} onChange={() => change({ wrapped: !s.wrapped })} />Paper wrap</label>
        <label><input type="checkbox" checked={s.butterfly} onChange={() => change({ butterfly: !s.butterfly })} />Butterfly</label>
      </div>}
      {s.animated ? <Slider label="Speed" min={0.25} max={2.5} step={0.25} unit="×" value={s.speed} change={speed => change({ speed })} />
        : <span className="still"><CircleOff size={15} />Still image</span>}
    </div>
  </aside>
}
