export type Section = 'Flowers' | 'Others'
export type Crop = { x: number; y: number; size: number }
export interface Item {
  id: string
  section: Section
  name: string
  src: string
  cutout?: string
  created?: number
  crop?: Crop
}

export const samples: Item[] = [
  ...['Pink Cosmos', 'Sunflower', 'Aster', 'Rose', 'Tulip', 'Daisy'].map((name, i): Item => {
    const id = i === 0 ? 'cosmos' : name.toLowerCase()
    return { id, name, src: './flowers/' + id + '.webp', section: 'Flowers' }
  }),
  { id: 'monarch', name: 'Monarch', src: './monarch.webp', section: 'Others' }
]

let connection: Promise<IDBDatabase> | undefined

function database() {
  return connection ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('petaltype', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('images', { keyPath: 'id' })
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
}

async function query<T>(action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', 'readwrite')
    const request = action(tx.objectStore('images'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

export const library = {
  all: () => query<Item[]>(store => store.getAll()),
  put: (item: Item) => query(store => store.put(item)),
  delete: (id: string) => query(store => store.delete(id))
}

export function canvas2d(w: number, h: number, readOften = false) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  return canvas.getContext('2d', { willReadFrequently: readOften })!
}

export async function loadImage(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export async function importFile(file: File, section: Section): Promise<Item> {
  if (!file.type.startsWith('image/') || file.type.includes('svg')) {
    throw new Error('Choose a photo in PNG, JPEG, WebP, AVIF or GIF format.')
  }
  if (file.size > 40 * 1024 * 1024) throw new Error('Choose an image smaller than 40 MB.')
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
    const ctx = canvas2d(image.width * scale, image.height * scale)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
    return {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2),
      section, created: Date.now(),
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 60).trim() || 'Untitled',
      src: ctx.canvas.toDataURL('image/webp', 0.92)
    }
  } catch {
    throw new Error('This image could not be read. Try a different photo.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
