import type { MediaItem } from '../model/types'
import { uid } from '../model/make'
import { native } from './bridge'
import { idbGetBlob, idbPutBlob } from './idb'

/** 네트워크 출력(OBS·리모컨)에서는 서버 주소로 바꾼다 */
let remote = false
export const setRemoteMode = (v: boolean) => { remote = v }
const blobUrls = new Map<string, string>()

export function mediaUrl(src: string | undefined): string {
  if (!src) return ''
  if (src.startsWith('builtin:')) return './' + src.slice(8).replace(/^(backgrounds\/.*)\.webm$/, '$1.mp4') // 1.2까지는 webm이었다
  if (src.startsWith('file:')) return (remote ? '/local/' : 'app://selah/local/') + encodeURIComponent(src.slice(5))
  if (src.startsWith('idb:')) return blobUrls.get(src) ?? ''
  return src
}
export async function loadIdbMedia(items: { src: string }[]) {
  await Promise.all(items.filter((m) => m.src.startsWith('idb:') && !blobUrls.has(m.src)).map(async (m) => {
    const b = await idbGetBlob(m.src.slice(4)).catch(() => null)
    if (b) blobUrls.set(m.src, URL.createObjectURL(b))
  }))
}

const IMG = /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic)$/i
const VID = /\.(mp4|mov|m4v|webm|mkv|avi)$/i
const AUD = /\.(mp3|wav|m4a|aac|ogg|flac|aiff?)$/i
export const kindOf = (name: string): 'image' | 'video' | 'audio' | null => (IMG.test(name) ? 'image' : VID.test(name) ? 'video' : AUD.test(name) ? 'audio' : null)
export const MEDIA_EXT = { image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'], video: ['mp4', 'mov', 'm4v', 'webm', 'mkv'], audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] }

/** 파일을 앱 저장소로 들여와 src 문자열을 돌려준다 */
export async function storeFile(f: File): Promise<string> {
  if (native) {
    const p = native.pathForFile(f)
    if (p) return 'file:' + (await native.importMedia(p))
    return 'file:' + (await native.saveMedia(f.name, await f.arrayBuffer()))
  }
  const id = uid('m')
  await idbPutBlob(id, f).catch(() => {})
  blobUrls.set('idb:' + id, URL.createObjectURL(f))
  return 'idb:' + id
}
export async function storeBytes(name: string, data: Uint8Array, mime: string): Promise<string> {
  const buf = data.slice().buffer as ArrayBuffer
  if (native) return 'file:' + (await native.saveMedia(name, buf))
  return storeFile(new File([buf], name, { type: mime }))
}

export async function probe(src: string, kind: MediaItem['kind']): Promise<Partial<MediaItem>> {
  const url = mediaUrl(src)
  if (kind === 'image') {
    const im = new Image()
    im.src = url
    try { await im.decode() } catch { return {} }
    return { w: im.naturalWidth, h: im.naturalHeight, thumb: shrink(im, im.naturalWidth, im.naturalHeight) }
  }
  if (kind === 'audio') {
    const a = new Audio(url)
    return new Promise((r) => { a.onloadedmetadata = () => r({ duration: a.duration }); a.onerror = () => r({}); setTimeout(() => r({}), 8000) })
  }
  if (kind === 'video') {
    const v = document.createElement('video')
    v.muted = true; v.preload = 'auto'; v.src = url
    return new Promise((r) => {
      const t = setTimeout(() => r({ duration: v.duration || undefined }), 10000)
      v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 3) }
      v.onseeked = () => { clearTimeout(t); r({ duration: v.duration, w: v.videoWidth, h: v.videoHeight, thumb: shrink(v, v.videoWidth, v.videoHeight) }) }
      v.onerror = () => { clearTimeout(t); r({}) }
    })
  }
  return {}
}
function shrink(s: CanvasImageSource, w: number, h: number): string | undefined {
  try {
    const c = document.createElement('canvas')
    const k = Math.min(1, 384 / Math.max(w, 1))
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
    c.getContext('2d')!.drawImage(s, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.8)
  } catch { return undefined }
}
export async function makeMedia(src: string, name: string, kind: MediaItem['kind']): Promise<MediaItem> {
  const info = await probe(src, kind)
  const dur = info.duration && isFinite(info.duration) ? info.duration : undefined
  return { id: uid('m'), name: name.replace(/\.[^.]+$/, ''), kind, src, fit: 'cover', volume: 1, loop: kind === 'video' && !!dur && dur <= 61, end: kind === 'audio' ? 'next' : 'hold', ...info, duration: dur }
}
export async function importFiles(files: File[]): Promise<MediaItem[]> {
  const out: MediaItem[] = []
  for (const f of files) {
    const k = kindOf(f.name)
    if (k) out.push(await makeMedia(await storeFile(f), f.name, k))
  }
  return out
}
