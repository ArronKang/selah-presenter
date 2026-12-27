import type { Playback, Timer, TimerRun } from '../model/types'

const p2 = (n: number) => String(n).padStart(2, '0')
/** 1:02:03 / 0:05:00 */
export function hms(sec: number, always = true): string {
  const neg = sec < 0, s = Math.floor(Math.abs(sec))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return (neg && s > 0 ? '-' : '') + (h || always ? `${p2(h)}:${p2(m)}:${p2(s % 60)}` : `${m}:${p2(s % 60)}`)
}
export const ms = (sec: number) => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${p2(s % 60)}` }
/** 트랜스포트 표시용 분:초;프레임 */
export function tc(sec: number, fps = 30): string {
  const neg = sec < 0, a = Math.abs(sec)
  return `${neg ? '-' : ''}${p2(Math.floor(a / 60))}:${p2(Math.floor(a % 60))};${p2(Math.floor((a % 1) * fps))}`
}
export const parseDur = (t: string): number | null => {
  const v = t.trim().split(':').map((x) => Number(x))
  if (!v.length || v.some((x) => !isFinite(x) || x < 0)) return null
  return v.reduce((a, b) => a * 60 + b, 0)
}

/** 타이머의 현재 값(초). 카운트다운은 남은 시간, 경과는 지난 시간 */
export function timerValue(t: Timer, r: TimerRun | undefined, now: number): number {
  if (t.type === 'target') {
    const [h, m] = t.target.split(':').map(Number)
    const d = new Date(now); d.setHours(h || 0, m || 0, 0, 0)
    let left = (d.getTime() - now) / 1000
    // 목표가 6시간 넘게 지났으면 다음 날로 본다
    if (left < -6 * 3600) left += 86400
    return !t.overrun && left < 0 ? 0 : left
  }
  const el = ((r?.acc ?? 0) + (r?.running ? now - r.anchor : 0)) / 1000
  if (t.type === 'elapsed') return t.duration > 0 && !t.overrun ? Math.min(el, t.duration) : el
  const left = t.duration - el
  return !t.overrun && left < 0 ? 0 : left
}
/** 남은 시간은 올림으로 보여 줘야 5:00에서 바로 4:59로 떨어지지 않는다 */
export const timerText = (t: Timer, r: TimerRun | undefined, now: number) => {
  const v = timerValue(t, r, now)
  const n = t.type === 'elapsed' ? Math.floor(v) : Math.ceil(v - 0.001)
  return hms(n, Math.abs(n) >= 3600)
}

export function playPos(p: Playback, now: number): number {
  const raw = p.pos + (p.playing ? (now - p.anchor) / 1000 : 0)
  const d = p.media.duration
  if (!d) return Math.max(0, raw)
  if (p.media.loop) return ((raw % d) + d) % d
  return Math.min(Math.max(0, raw), d)
}
export const clockText = (now: number, sec = false) => new Date(now).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) })
export const dateText = (now: number) => new Date(now).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })
