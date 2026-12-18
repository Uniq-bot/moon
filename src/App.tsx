import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileText, Film, Flower2, Image, Shapes, Upload, X } from 'lucide-react'
import { convert, defaults, type Settings, type Source } from './ascii'
import { composeBouquet } from './bouquet'
import { removeBackground } from './background'
import { importFile, library, loadImage, samples, type Item, type Section } from './library'
import { exportArt, type Format } from './export'
import { Controls, Menu } from './Controls'
import { Preview } from './Preview'
import { EditDialog, Shelf } from './Shelf'

const sections: Section[] = ['Flowers', 'Others']
const preset = (flowers: boolean): Settings => flowers ? defaults : { ...defaults, motion: 'Shimmer' }

export default function App() {
  const [section, setSection] = useState<Section>('Flowers')
  const [studio, setStudio] = useState({ Flowers: preset(true), Others: preset(false) })
  const [items, setItems] = useState<Item[]>(samples)
  const [editing, setEditing] = useState<Item>()
  const [current, setCurrent] = useState({ Flowers: 'cosmos', Others: 'monarch' })
  const [selection, setSelection] = useState<string[]>([])
  const [stems, setStems] = useState(5)
  const [original, setOriginal] = useState(false)
  const [source, setSource] = useState<Source | null>(null)
  const [raw, setRaw] = useState<Source | null>(null)
  const [backgrounds, setBackgrounds] = useState<string[]>([])
  const [processing, setProcessing] = useState(0)
  const [notice, setNotice] = useState('')
  const [progress, setProgress] = useState<number>()
  const [dropping, setDropping] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController>(undefined)
  const noticeTimer = useRef<number>(undefined)
  const time = useRef(0)
  const depth = useRef(0)
  const flowers = section === 'Flowers'
  const bouquet = flowers && selection.length > 0
  const settings = studio[section]
  const visible = useMemo(() => items.filter(item => item.section === section), [items, section])
  const ids = useMemo(() => bouquet ? selection : [current[section]], [bouquet, selection, current, section])
  const selected = useMemo(() => {
    const found = ids.map(id => visible.find(item => item.id === id)).filter(item => item !== undefined)
    return found.length ? found : [visible[0]]
  }, [visible, ids])
  const name = bouquet ? 'Bouquet' : selected[0].name
  const active = selected[0]
  const canRestore = !bouquet && !!active.cutout
  const backgroundHidden = canRestore && !backgrounds.includes(active.id)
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
    const result = bouquet ? composeBouquet(selected, stems) : loadImage(active.src)
    result.then(async image => {
      const subject = backgroundHidden ? await loadImage(active.cutout!) : image
      if (!stale) {
        setRaw(image)
        setSource(subject)
      }
    }).catch(() => {
      if (!stale) notify('This image could not be opened. Choose a different one.')
    })
    return () => { stale = true }
  }, [active, selected, bouquet, stems, notify, backgroundHidden])

  const art = useMemo(() => source && convert(source, settings, flowers), [source, settings, flowers])
  const change = (patch: Partial<Settings>) => {
    setOriginal(false)
    setStudio(prev => ({ ...prev, [section]: { ...prev[section], ...patch } }))
  }
  function choose(item: Item) {
    setOriginal(false)
    if (!bouquet) {
      setCurrent(prev => ({ ...prev, [section]: item.id }))
      return
    }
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
    setCurrent(prev => ({ ...prev, [section]: added[0].id }))
    if (bouquet) {
      const next = [...added.map(item => item.id), ...selection].slice(0, 12)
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
    const next = visible.find(i => i.id !== item.id)!
    if (current[section] === item.id) setCurrent(prev => ({ ...prev, [section]: next.id }))
    setSelection(prev => prev.filter(id => id !== item.id))
    setItems(prev => prev.filter(i => i.id !== item.id))
    setEditing(undefined)
  }

  async function save(format: Format) {
    if (!art || abort.current) return
    const controller = new AbortController()
    abort.current = controller
    if (format === 'gif') setProgress(0)
    try {
      await exportArt(format, art, settings, time.current, name, setProgress, controller.signal)
    } catch {
      notify('Could not export this file. Try again with a lower density.')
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
        <input ref={fileInput} type="file" aria-label="Select images" accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp" multiple hidden
          onChange={e => { void uploadFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
        <button className="btn upload" onClick={open} aria-label="Upload image"><Upload size={16} /><span>Upload image</span></button>
        <Menu buttonClass="btn primary export" position="right" label="Export" trigger={<><Download size={16} />Export</>}>
          <button disabled={!art} onClick={() => save('png')}><Image size={17} />PNG image</button>
          <button disabled={!art || progress !== undefined} onClick={() => save('gif')}><Film size={17} />Animated GIF</button>
          <button disabled={!art} onClick={() => save('txt')}><FileText size={17} />ASCII text</button>
        </Menu>
      </div>
    </div></header>
    <main>
      <Preview {...{ art, name, time, original, settings, dropping, notify, canRestore, backgroundHidden }}
        source={original ? raw : source} compare={setOriginal} toggleBackground={() => {
          setOriginal(false)
          setBackgrounds(prev => backgroundHidden ? [...prev, active.id] : prev.filter(id => id !== active.id))
        }} />
      <Controls {...{ settings, change, flowers }} reset={() => change(preset(flowers))} />
      <Shelf items={visible} selected={ids} {...{ flowers, stems, setStems, bouquet }} upload={open} select={choose} edit={setEditing}
        toggle={() => { setOriginal(false); setSelection(bouquet ? [] : [current.Flowers]) }} />
    </main>
    {notice && <div role="status" className="toast">{notice}</div>}
    {processing > 0 && <div role="status" className="toast">Removing background…</div>}
    {progress !== undefined && <div className="toast progress" role="status">Rendering GIF {progress}%
      <button aria-label="Cancel export" onClick={() => abort.current?.abort()}><X size={17} /></button></div>}
    {editing && <EditDialog item={editing} commit={commit} remove={() => remove(editing)} close={() => setEditing(undefined)} />}
  </div>
}
