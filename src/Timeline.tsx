import { useEffect, useState, type MutableRefObject } from 'react'
import { Diamond, Pause, Play, RotateCcw, Timer, Trash2 } from 'lucide-react'
import { interpolate, loopSeconds, saveKey, type Track } from './timeline'
import type { Settings } from './ascii'

export function Timeline({ settings, change, time, playing, play, scrub, flowers }:
  { settings: Settings; change: (patch: Partial<Settings>) => void; time: MutableRefObject<number>
    playing: boolean; play: () => void; scrub: (seconds: number) => void; flowers: boolean }) {
  const [track, setTrack] = useState<Track>('bouquet')
  const [frame, setFrame] = useState(0)
  const [degrees, setDegrees] = useState<number | null>(null)
  const { timing } = settings
  const duration = loopSeconds(settings)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (playing) setFrame(Math.min(100, Math.round(((time.current % duration) / duration) * 100)))
    }, 100)
    return () => clearInterval(id)
  }, [time, duration, playing])
  const keys = timing.keys[track]
  const at = frame / 100
  const saved = keys.find(key => key.at === at)
  const go = (pct: number) => {
    setFrame(pct)
    setDegrees(null)
    scrub(duration * (pct === 100 ? .999999 : pct / 100))
  }
  const transform = track === 'bouquet' ? 'rotation' : 'flight'
  const updateKeys = (next: typeof keys) => change({ timing: { ...timing, [transform]: 'Keyframes',
    keys: { ...timing.keys, [track]: next } } })
  return <section className="panel timeline-panel" aria-label="Animation timeline">
    <div className="studio-heading"><div><span className="eyebrow">MOTION STUDIO</span><h2><Timer size={17} />Timeline</h2></div>
      <div className="studio-actions">
        <button className="btn" onClick={() => go(0)} aria-label="Return to start"><RotateCcw size={15} /></button>
        <button className="btn primary" onClick={play} aria-label={playing ? 'Pause timeline' : 'Play timeline'}>{playing ? <Pause size={15} /> : <Play size={15} />}{playing ? 'Pause' : 'Play'}</button>
      </div>
    </div>
    <div className="timeline-config">
      <label>Loop length<select value={timing.duration} onChange={e => change({ timing: { ...timing, duration: +e.target.value } })}>
        {[2, 3, 4, 6, 8, 10].map(n => <option key={n} value={n}>{n} seconds at 1×</option>)}</select></label>
      {flowers && <>
        <label>Bouquet motion<select value={timing.rotation} onChange={e => change({ timing: { ...timing, rotation: e.target.value as typeof timing.rotation } })}>
          {['Turntable', 'Sway', 'Still', 'Keyframes'].map(n => <option key={n}>{n}</option>)}</select></label>
        <label>Butterfly motion<select value={timing.flight} onChange={e => change({ timing: { ...timing, flight: e.target.value as typeof timing.flight } })}>
          {['Orbit', 'Flutter', 'Still', 'Keyframes'].map(n => <option key={n}>{n}</option>)}</select></label>
      </>}
    </div>
    <div className="time-readout"><output>{(duration * at).toFixed(2)} s</output><span>{duration.toFixed(2)} s</span></div>
    <div className="timeline-scrub"><input type="range" min="0" max="100" value={frame} aria-label="Timeline playhead" onChange={e => go(+e.target.value)} />
      {flowers && <div className="timeline-marks">{keys.map(key => <button key={key.at} type="button" style={{left:(key.at*100)+'%'}}
        className={key.at === at ? 'active' : ''} aria-label={'Jump to keyframe at ' + (key.at * duration).toFixed(2) + ' seconds'}
        onClick={() => go(Math.round(key.at*100))}><Diamond size={12} fill="currentColor" /></button>)}</div>}
    </div>
    {flowers && <div className="timeline-key">
      <label>Track<select value={track} onChange={e => { setTrack(e.target.value as Track); setDegrees(null) }}>
        <option value="bouquet">Bouquet angle</option><option value="butterfly">Butterfly orbit angle</option></select></label>
      <label>Angle (°)<input type="number" min="-1080" max="1080" step="1" value={degrees ?? Math.round(interpolate(keys, at, timing.easing))} onChange={e => setDegrees(+e.target.value)} /></label>
      <label>Between keys<select value={timing.easing} onChange={e => change({ timing: {...timing, easing: e.target.value as TimingEasing} })}>
        <option>Smooth</option><option>Linear</option></select></label>
      <button className="btn" onClick={() => { updateKeys(saveKey(keys, at, Math.max(-1080, Math.min(1080, degrees ?? interpolate(keys, at, timing.easing))))); go(frame) }}><Diamond size={14} />{saved ? 'Update key' : 'Add keyframe'}</button>
      <button className="btn" disabled={!saved} onClick={() => updateKeys(keys.filter(key => key.at !== at))} aria-label="Delete keyframe"><Trash2 size={15} /></button>
    </div>}
    {flowers && <p className="studio-help">Scrub to two times and set an angle at each. Use 0° and 360° for one seamless turn.</p>}
  </section>
}
type TimingEasing = Settings['timing']['easing']
