import { useEffect, useState } from 'react'
import { str, titleOf, type Entry } from '../domain/model'
import { embeddedUrl, mediaKind, readBlob, type MediaKind } from '../domain/media'
import { Icon, type Glyph } from './ui'

export const mediaIcons: Record<MediaKind, Glyph> = {
  image: 'image', video: 'film', audio: 'audio-lines', font: 'file', captions: 'file', file: 'file',
}

export function useMediaUrl(entry?: Entry, file?: File | null): string {
  const key = str(entry?.storageId)
  const staticUrl = embeddedUrl(entry)
  const [loaded, setLoaded] = useState<{ key: string | File; src: string }>()
  useEffect(() => {
    const source = file || key
    if (!source || (staticUrl && !file)) return
    let active = true
    let url = ''
    const pending = file ? Promise.resolve(file) : readBlob(key)
    pending.then(blob => {
      if (!active || !blob) return
      url = URL.createObjectURL(blob)
      setLoaded({ key: source, src: url })
    }).catch(() => { /* Missing local media is represented by its placeholder. */ })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [file, key, staticUrl])
  if (file || !staticUrl) return loaded?.key === (file || key) ? loaded.src : ''
  return staticUrl
}

export function MediaThumbnail({ entry }: { entry?: Entry }) {
  const kind = mediaKind(entry?.mimeType)
  const src = useMediaUrl(kind === 'image' ? entry : undefined)
  return <span className="media-thumb">
    {src ? <img src={src} alt="" loading="lazy" /> : <Icon name={mediaIcons[kind]} />}
  </span>
}

export function MediaSurface({ entry, src, controls = false, background = false, label }: {
  entry?: Entry; src?: string; controls?: boolean; background?: boolean; label?: string
}) {
  const stored = useMediaUrl(src ? undefined : entry)
  const url = src || stored
  if (!entry || !url) return null
  const kind = mediaKind(entry.mimeType)
  if (kind === 'image') return <img src={url} alt={label ?? titleOf(entry)} />
  if (kind === 'video') return <video src={url} controls={controls} playsInline preload="metadata"
    muted={background || !controls} loop={background} autoPlay={background} aria-label={label || titleOf(entry)} />
  if (kind === 'audio' && controls) return <audio src={url} controls preload="metadata" aria-label={label || titleOf(entry)} />
  return null
}
