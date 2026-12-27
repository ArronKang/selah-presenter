import { createReadStream, promises as fs } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'

export const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.webm': 'video/webm', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.aif': 'audio/aiff', '.aiff': 'audio/aiff', '.bcmap': 'application/octet-stream', '.wasm': 'application/wasm',
}
export const isMedia = (f: string) => /^(image|video|audio)\//.test(MIME[path.extname(f).toLowerCase()] ?? '')

/** Range 헤더를 해석한다. 영상 탐색(seek)에 필요하다. */
export function parseRange(h: string | null | undefined, size: number): { start: number; end: number } | null | 'bad' {
  const m = /^bytes=(\d*)-(\d*)$/.exec(h ?? '')
  if (!m || (!m[1] && !m[2])) return null
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1
  return start > end || start >= size ? 'bad' : { start, end }
}
export async function openFile(file: string, range?: string | null) {
  const st = await fs.stat(file)
  if (!st.isFile()) throw new Error('not a file')
  const type = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', r = parseRange(range, st.size)
  if (r === 'bad') return { status: 416, headers: { 'Content-Range': `bytes */${st.size}` } as Record<string, string>, stream: null }
  const { start, end } = r ?? { start: 0, end: st.size - 1 }
  const headers: Record<string, string> = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(st.size ? end - start + 1 : 0), 'X-Content-Type-Options': 'nosniff' }
  if (r) headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`
  return { status: r ? 206 : 200, headers, stream: st.size ? createReadStream(file, { start, end }) : Readable.from([]) }
}
/** root 밖으로 나가는 경로를 막는다 */
export function inside(root: string, rel: string): string | null {
  const f = path.resolve(root, '.' + path.sep + rel)
  return f === root || f.startsWith(root + path.sep) ? f : null
}
