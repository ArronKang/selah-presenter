import { useContext, useEffect, useRef, useState } from 'react'
import type { MediaItem, Playback, LiveInput } from '../model/types'
import { mediaUrl } from '../lib/media'
import { playPos } from '../lib/time'
import { StillCtx, now } from './ctx'

const mediaFilter = (m: MediaItem) => [m.dim ? `brightness(${1 - m.dim})` : '', m.blur ? `blur(${m.blur}px)` : ''].filter(Boolean).join(' ') || undefined

/** 기준 시각에 맞춰 재생되는 영상. 모든 출력이 같은 순간을 보여 준다. */
function SyncedVideo({ pb }: { pb: Playback }) {
  const ref = useRef<HTMLVideoElement>(null)
  const m = pb.media
  const last = useRef(0)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const sync = (force: boolean) => {
      const want = playPos(pb, now())
      const d = m.duration ?? v.duration
      let diff = Math.abs(v.currentTime - want)
      if (m.loop && d) diff = Math.min(diff, d - diff)
      const cool = performance.now() - last.current > 2500
      if ((force && diff > 0.05) || (diff > 0.3 && cool)) { v.currentTime = want; last.current = performance.now() }
      const ended = !m.loop && d && want >= d - 0.05
      if (pb.playing && !ended) { if (v.paused) v.play().catch(() => {}) } else if (!v.paused) v.pause()
    }
    const force = () => sync(true)
    if (v.readyState >= 1) force(); else v.addEventListener('loadedmetadata', force, { once: true })
    const id = setInterval(() => sync(false), 700)
    return () => { clearInterval(id); v.removeEventListener('loadedmetadata', force) }
  }, [pb.key, pb.playing, pb.anchor, pb.pos, m.loop])
  return <video ref={ref} src={mediaUrl(m.src)} poster={m.thumb && !m.thumb.startsWith('data') ? mediaUrl(m.thumb) : m.thumb} muted playsInline loop={m.loop} preload="auto"
    style={{ width: '100%', height: '100%', objectFit: m.fit, filter: mediaFilter(m), display: 'block' }} />
}

export function MediaView({ pb }: { pb: Playback }) {
  const m = pb.media, still = useContext(StillCtx)
  if (still && m.kind === 'video' && m.loop && m.thumb) return <img draggable={false} src={mediaUrl(m.thumb)} style={{ width: '100%', height: '100%', objectFit: m.fit, filter: mediaFilter(m), display: 'block' }} />
  if (m.kind === 'color') return <div style={{ position: 'absolute', inset: 0, background: m.src }} />
  if (m.kind === 'image') return <img draggable={false} src={mediaUrl(m.src)} style={{ width: '100%', height: '100%', objectFit: m.fit, filter: mediaFilter(m), display: 'block' }} />
  if (m.kind === 'video') return <SyncedVideo pb={pb} />
  return null
}

export function InputView({ input }: { input: LiveInput }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let s: MediaStream | null = null, dead = false
    navigator.mediaDevices?.getUserMedia({ video: { deviceId: { exact: input.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then((x) => { if (dead) return x.getTracks().forEach((t) => t.stop()); s = x; if (ref.current) ref.current.srcObject = x })
      .catch(() => setErr('입력 장치를 열 수 없습니다'))
    return () => { dead = true; s?.getTracks().forEach((t) => t.stop()) }
  }, [input.deviceId])
  return err ? <div className="input-err">{err}</div> : <video ref={ref} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
}
