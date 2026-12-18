import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileText, Film, Flower2, Image, Shapes, Upload, X } from 'lucide-react'
import { convert, defaults, type Settings, type Source } from './ascii'
import { removeBackground } from './background'
import { makeSculpture } from './sculpture'
import { importFile, library, loadImage, starterFlowers, type Item, type Section } from './library'
import { download, exportArt, type Format } from './export'
import { Controls, Menu } from './Controls'
import { Preview } from './Preview'
import { Timeline } from './Timeline'
import { PosterStudio } from './PosterStudio'
import { starter, type Poster } from './poster'
import { EditDialog, Shelf } from './Shelf'

const sections: Section[] = ['Flowers', 'Others']
const preset = (flowers: boolean): Settings => flowers
  ? { ...defaults, density: 144, speed: 0.75 }
  : { ...defaults, motion: 'Shimmer' }

export default function App() {
  const [posterOpen, setPosterOpen] = useState(false)
  const [poster, setPoster] = useState<Poster>(() => starter(true))
  const [paused, setPaused] = useState(false)
  const [seek, setSeek] = useState(0)
  const [section, setSection] = useState<Section>('Flowers')
  const [studio, setStudio] = useState({ Flowers: preset(true), Others: preset(false) })
  const [mixing, setMixing] = useState(false)
  const [items, setItems] = useState<Item[]>(starterFlowers)
  const [editing, setEditing] = useState<Item>()
  const [current, setCurrent] = useState('')
  const [selection, setSelection] = useState<string[]>(['velvet-rose'])
  const [stems, setStems] = useState(7)
  const [original, setOriginal] = useState(false)
  const [source, setSource] = useState<Source | null>(null)
  const [raw, setRaw] = useState<Source | null>(null)
  const [backgrounds, setBackgrounds] = useState<string[]>([])
  const [processing, setProcessing] = useState(0)
  const [notice, setNotice] = useState('')
  const [progress, setProgress] = useState<number>()
  const [recordingVideo, setRecordingVideo] = useState(false)
  const [gif, setGif] = useState<{ blob: Blob; filename: string }>()
  const [dropping, setDropping] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController>(undefined)
  const noticeTimer = useRef<number>(undefined)
  const time = useRef(0)
  const depth = useRef(0)
  const flowers = section === 'Flowers'
  const settings = studio[section]
  const { wrapped, butterfly } = settings
  const playing = settings.animated && !paused
  function togglePlayback() {
    if (!settings.animated) change({ animated: true })
    setPaused(playing)
  }
  const visible = useMemo(() => items.filter(item => item.section === section), [items, section])
  const ids = useMemo(() => flowers ? selection : [current], [flowers, selection, current])
  const selected = useMemo(() => {
    const found = ids.map(id => visible.find(item => item.id === id)).filter(item => item !== undefined)
    return found.length ? found : visible.slice(0, 1)
  }, [visible, ids])
  const name = flowers ? 'Bouquet' : selected[0]?.name ?? 'Image'
  const active = selected[0]
  const canRestore = !flowers && !!active?.cutout
  const backgroundHidden = canRestore && !backgrounds.includes(active!.id)
  const notify = useCallback((message: string) => {
    clearTimeout(noticeTimer.current)
    setNotice(message)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3000)
  }, [])

  useEffect(() => {
    library.all().then(saved => {
      setItems(prev => [...saved.filter(item => !prev.some(i => i.id === item.id))
        .sort((a, b) => b.created! - a.created!), ...prev])
    }).catch(() => notify('Storage unavailable. New images will last for this session.'))
    return () => clearTimeout(noticeTimer.current)
  }, [notify])

  useEffect(() => {
    let stale = false
    setSource(null)
    if (!active) { setRaw(null); return }
    const result = flowers ? makeSculpture(selected, stems, wrapped, butterfly) : loadImage(active.src)
    result.then(async image => {
      const subject = backgroundHidden ? await loadImage(active.cutout!) : image
      if (!stale) {
        setRaw(() => image)
        setSource(() => subject)
      }
    }).catch(() => {
      if (!stale) notify('This image could not be opened. Choose a different one.')
    })
    return () => { stale = true }
  }, [active, selected, flowers, stems, notify, backgroundHidden, wrapped, butterfly])

  const canvasSettings = useMemo(() => posterOpen ? { ...settings, background: poster.background } : settings,
    [posterOpen, poster.background, settings])
  const art = useMemo(() => source && convert(source, canvasSettings), [source, canvasSettings])
  const change = (patch: Partial<Settings>) => {
    setOriginal(false)
    setStudio(prev => ({ ...prev, [section]: { ...prev[section], ...patch } }))
  }
  function choose(item: Item) {
    setOriginal(false)
    if (!flowers) return setCurrent(item.id)
    if (!mixing) return setSelection([item.id])
    if (selection.includes(item.id)) {
      if (selection.length === 1) return notify('Choose another flower before removing the last one.')
      setSelection(selection.filter(id => id !== item.id))
      return
    }
    if (selection.length >= 12) return notify('Choose up to 12 flowers in a bouquet.')
    setStems(Math.max(stems, selection.length + 1))
    setSelection([...selection, item.id])
  }

  async function uploadFiles(files: File[]) {
    if (!files.length) return
    setProcessing(n => n + 1)
    const added: Item[] = []
    let failed = ''
    let saved = true
    for (const file of files) {
      try {
        const item = await removeBackground(await importFile(file, section))
        added.push(item)
        try { await library.put(item) } catch { saved = false }
      } catch (err) {
        failed = (err as Error).message
      }
    }
    setProcessing(n => n - 1)
    if (!added.length) return notify(failed)
    setItems(prev => [...added, ...prev.filter(i => !added.some(a => i.id === a.id))])
    setOriginal(false)
    if (!flowers) setCurrent(added[0].id)
    else {
      const next = [...added.map(item => item.id), ...(mixing ? selection : [])].slice(0, 12)
      setSelection(next)
      setStems(Math.max(stems, next.length))
    }
    notify(!saved ? 'Storage full or blocked. Images are available for this session.' :
      failed ? 'Some files could not be imported. ' + failed :
        added.length > 1 ? added.length + ' images saved to your library' :
          flowers ? 'Flower saved to your library' : 'Image saved to your library')
  }

  async function commit(item: Item) {
    try { await library.put(item) } catch { notify('Changes will last for this session only.') }
    setItems(prev => prev.map(i => i.id === item.id ? item : i))
    setEditing(undefined)
  }

  async function remove(item: Item) {
    try { await library.delete(item.id) } catch { notify('Could not remove image from browser storage.') }
    const next = visible.find(i => i.id !== item.id)
    if (current === item.id) setCurrent(next?.id ?? '')
    if (flowers) setSelection(prev => {
      const remaining = prev.filter(id => id !== item.id)
      return remaining.length ? remaining : next ? [next.id] : []
    })
    setItems(prev => prev.filter(i => i.id !== item.id))
    setEditing(undefined)
  }

  async function save(format: Format) {
    if ((!art && !posterOpen) || abort.current) return
    const controller = new AbortController()
    abort.current = controller
    if (format === 'gif' || format === 'video') setProgress(0)
    setRecordingVideo(format === 'video')
    try {
      const result = await exportArt(format, art, canvasSettings, time.current, name, setProgress, controller.signal, posterOpen ? poster : undefined)
      if (result) setGif(result)
    } catch (error) {
      notify(format === 'video' && error instanceof Error ? error.message : 'Could not export this file. Try again with a lower density.')
    } finally {
      abort.current = undefined
      setProgress(undefined)
    }
  }
  const open = () => fileInput.current?.click()

  return <div className="app"
    onDragEnter={e => {
      e.preventDefault()
      if (e.dataTransfer.types.includes('Files')) { depth.current++; setDropping(true) }
    }}
    onDragOver={e => e.preventDefault()}
    onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setDropping(false) } }}
    onDrop={e => {
      e.preventDefault()
      depth.current = 0
      setDropping(false)
      void uploadFiles(Array.from(e.dataTransfer.files))
    }}>
    <header className="topbar"><div className="topbar-inner">
      <h1><img src="./flower.svg" alt="" />Petaltype</h1>
      <nav aria-label="Sections">
        {sections.map(tab => <button key={tab} aria-pressed={tab === section} onClick={() => { setOriginal(false); setSection(tab) }}>
          {tab === 'Flowers' ? <Flower2 size={18} /> : <Shapes size={18} />}{tab}
        </button>)}
      </nav>
      <div className="actions">
        <button type="button" className="btn poster-toggle" aria-pressed={posterOpen} onClick={() => setPosterOpen(!posterOpen)}>{posterOpen ? 'Back to art' : 'Poster'}</button>
        <input ref={fileInput} type="file" aria-label="Select images" accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp" multiple hidden
          onChange={e => { void uploadFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
        <button className="btn upload" onClick={open} aria-label="Upload image"><Upload size={16} /><span>Upload image</span></button>
        <Menu buttonClass="btn primary export" position="right" label="Export" trigger={<><Download size={16} />Export</>}>
          <button disabled={!art && !posterOpen} onClick={() => save('png')}><Image size={17} />PNG image</button>
          <button disabled={(!art && !posterOpen) || progress !== undefined} onClick={() => save('video')}><Film size={17} />Video · MP4 or WebM</button>
          <button disabled={(!art && !posterOpen) || progress !== undefined} onClick={() => save('gif')}><Film size={17} />Animated GIF · loops</button>
          {!posterOpen && <button disabled={!art} onClick={() => save('txt')}><FileText size={17} />ASCII text</button>}
        </Menu>
      </div>
    </div></header>
    <main className={posterOpen ? 'poster-workspace' : undefined}>
      {posterOpen ? <PosterStudio play={togglePlayback} settings={canvasSettings} {...{ art, poster, setPoster, time, playing, seek, notify }} /> : <>
      {active ? <Preview {...{ art, name, time, original, settings, dropping, notify, backgroundHidden, canRestore, flowers, stems, setStems, playing, seek }} minimum={Math.max(2, ids.length)} turn={angle => change({ angle })}
        source={original ? raw : source} compare={setOriginal} toggleBackground={() => {
          setOriginal(false)
          setBackgrounds(prev => backgroundHidden ? [...prev, active.id] : prev.filter(id => id !== active.id))
        }} /> : <section className="panel empty-studio"><Image size={34} /><h2>Your Image Studio</h2><p>Upload an image to turn it into animated ASCII art.</p><button className="btn primary" onClick={open}><Upload size={16} />Upload an image</button></section>}
      <Controls {...{ settings, change, flowers }} reset={() => change(preset(flowers))} />
      <Shelf items={visible} selected={ids} flowers={flowers} mixing={flowers && mixing} upload={open} select={choose} edit={setEditing}
        toggle={() => { setOriginal(false); setMixing(!mixing) }} />
      </>}
      <Timeline {...{ settings, change, time, playing, flowers }}
        play={togglePlayback}
        scrub={seconds => { time.current = seconds; setPaused(true); setSeek(n => n + 1) }} />
    </main>
    {notice && <div role="status" className="toast">{notice}</div>}
    {processing > 0 && <div role="status" className="toast">Removing background…</div>}
    {progress !== undefined && <div className="toast progress" role="status">{recordingVideo ? 'Recording video' : 'Rendering GIF'} {progress}%
      <button aria-label="Cancel export" onClick={() => abort.current?.abort()}><X size={17} /></button></div>}
    {gif && <GifPreview file={gif} close={() => setGif(undefined)} />}
    {editing && <EditDialog item={editing} commit={commit} remove={() => remove(editing)} close={() => setEditing(undefined)} />}
  </div>
}

function GifPreview({ file, close }: { file: { blob: Blob; filename: string }; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [replay, setReplay] = useState(0)
  const [url, setUrl] = useState('')
  const video = file.blob.type.startsWith('video/')
  const label = video ? 'Video export' : 'Animated GIF'
  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    const next = URL.createObjectURL(file.blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file, replay])
  return <dialog ref={dialog} className="gif-preview-dialog" onClose={close} aria-labelledby="gif-preview-title">
    <div className="gif-preview-body">
      <div className="studio-heading"><h2 id="gif-preview-title"><Film size={19} />{label}</h2>
        <button aria-label={video ? 'Close video preview' : 'Close GIF preview'} type="button" onClick={() => dialog.current?.close()}><X size={19} /></button>
      </div>
      {url && (video ? <video src={url} controls autoPlay muted loop playsInline aria-label="Exported video preview" />
        : <img src={url} alt="Exported GIF playing on a loop" />)}
      <p className="studio-help">{video ? file.filename : 'This is the downloaded GIF. If another app shows it as a still image, open the original .gif file in your browser.'}</p>
      <div className="studio-actions"><button className="btn" onClick={() => setReplay(n => n+1)}>{video ? 'Replay video' : 'Replay GIF'}</button>
        <button className="btn primary" onClick={() => download(file.blob, file.filename)}><Download size={16} />{video ? 'Download video' : 'Download GIF'}</button></div>
    </div>
  </dialog>
}
