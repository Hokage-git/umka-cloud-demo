import { id, str, type Draft, type Entry } from './model'
import { checksum, demoAsset } from './workspace'

const mimes: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
  srt: 'application/x-subrip', zip: 'application/zip', exe: 'application/octet-stream',
}

export const fileTypes = 'image/*,video/*,audio/*,.woff,.woff2,.ttf,.otf,.srt,.zip,.exe'
export type MediaKind = 'image' | 'video' | 'audio' | 'font' | 'captions' | 'file'

export const mediaLabels: Record<MediaKind, string> = {
  image: 'Изображение', video: 'Видео', audio: 'Аудио', font: 'Шрифт', captions: 'Субтитры', file: 'Файл',
}

export const mimeOf = (file: File) => mimes[file.name.split('.').pop()?.toLowerCase() || ''] ?? file.type
export function mediaKind(value: unknown): MediaKind {
  const mime = str(value)
  if (mime === 'application/x-subrip') return 'captions'
  const type = mime.split('/')[0]
  return ['image', 'video', 'audio', 'font'].includes(type) ? type as MediaKind : 'file'
}

export function checkFile(file: File) {
  const mime = mimeOf(file)
  if (mediaKind(mime) === 'file' && !['application/zip', 'application/octet-stream'].includes(mime)) {
    throw new Error('Выберите изображение, видео, аудио, шрифт, SRT или архив.')
  }
}

export function fileSize(value: unknown): string {
  if (typeof value !== 'number') return '—'
  if (value < 1024) return value + ' Б'
  const mb = value >= 1024 ** 2
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value / (mb ? 1024 ** 2 : 1024)) + (mb ? ' МБ' : ' КБ')
}

let pendingDatabase: Promise<IDBDatabase> | undefined
function database(): Promise<IDBDatabase> {
  if (!pendingDatabase) {
    pendingDatabase = new Promise<IDBDatabase>((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(new Error('Хранилище медиафайлов недоступно в этом браузере.'))
        return
      }
      const request = indexedDB.open('umkaCloudReactMedia', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('files')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }).catch((error: unknown) => {
      pendingDatabase = undefined
      throw error
    })
  }
  return pendingDatabase
}

async function request<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('files', mode)
    const result = operation(transaction.objectStore('files'))
    transaction.oncomplete = () => resolve(result.result)
    transaction.onerror = transaction.onabort = () => reject(new Error('Браузер не смог открыть или сохранить медиафайл.'))
  })
}

export const readBlob = (key: string): Promise<Blob | undefined> => request('readonly', store => store.get(key))
export async function deleteBlob(key: string) {
  await request('readwrite', store => store.delete(key))
}

export function embeddedUrl(entry?: Entry): string {
  return entry?.asset ? demoAsset(str(entry.asset)) : ''
}

function readMetadata(file: File): Promise<Draft> {
  const kind = mediaKind(mimeOf(file))
  if (!['image', 'video', 'audio'].includes(kind)) return Promise.resolve({})
  return new Promise(resolve => {
    const src = URL.createObjectURL(file)
    const element = kind === 'image' ? new Image() : document.createElement(kind === 'video' ? 'video' : 'audio')
    const finish = (values: Draft) => {
      clearTimeout(timer)
      element.onload = element.onerror = null
      if (element instanceof HTMLMediaElement) element.onloadedmetadata = null
      URL.revokeObjectURL(src)
      resolve(values)
    }
    const timer = setTimeout(() => finish({}), 2600)
    element.onerror = () => finish({})
    if (element instanceof HTMLImageElement) {
      element.onload = () => finish({ width: element.naturalWidth, height: element.naturalHeight })
    } else {
      element.preload = 'metadata'
      element.onloadedmetadata = () => finish({
        durationSeconds: Number.isFinite(element.duration) ? Math.round(element.duration) : null,
        ...(element instanceof HTMLVideoElement ? { width: element.videoWidth, height: element.videoHeight } : {}),
      })
    }
    element.src = src
  })
}

export async function saveFile(file: File) {
  checkFile(file)
  const storageId = id()
  const [details, hash] = await Promise.all([readMetadata(file), file.arrayBuffer().then(checksum)])
  await request('readwrite', store => store.put(file, storageId))
  return {
    asset: '', storageId, filename: file.name, mimeType: mimeOf(file), filesize: file.size,
    checksum: hash, deliveredChecksum: '', width: null, height: null, durationSeconds: null, ...details,
  }
}
