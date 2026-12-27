import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { El, Mark, Packet, Slide, TextStyle } from '../model/types'
import { SH, SW } from '../model/types'
import { mainText } from '../model/make'
import { mediaUrl } from '../lib/media'
import { clockText, dateText, hms, playPos, timerText, timerValue } from '../lib/time'
import { useFontVersion, useNow, usePacket } from './ctx'

export const hexA = (hex: string, a: number) => {
  const h = hex.replace('#', ''), n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
export const fillCss = (e: Pick<El, 'fill' | 'color' | 'color2' | 'angle'>): string | undefined =>
  e.fill === 'solid' ? e.color : e.fill === 'gradient' ? `linear-gradient(${e.angle}deg, ${e.color}, ${e.color2})` : undefined

export const textCss = (t: TextStyle, k = 1): CSSProperties => ({
  fontFamily: `"${t.font}", "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans CJK KR", sans-serif`,
  fontSize: t.size * k, fontWeight: t.weight, fontStyle: t.italic ? 'italic' : undefined,
  textDecoration: [t.underline && 'underline', t.strike && 'line-through'].filter(Boolean).join(' ') || undefined,
  textDecorationThickness: '0.06em', textUnderlineOffset: '0.14em',
  textTransform: t.caps ? 'uppercase' : undefined, color: t.color, textAlign: t.align, lineHeight: t.line,
  letterSpacing: t.spacing ? `${t.spacing / 100}em` : undefined,
  WebkitTextStroke: t.stroke ? `${t.stroke}px ${t.strokeColor}` : undefined, paintOrder: t.stroke ? 'stroke fill' : undefined,
  textShadow: t.shadow.on ? `${t.shadow.x}px ${t.shadow.y}px ${t.shadow.blur}px ${hexA(t.shadow.color, t.shadow.opacity)}` : undefined,
})

export const markCss = (m: Mark): CSSProperties => ({
  color: m.color, fontWeight: m.bold ? 800 : undefined, fontStyle: m.italic ? 'italic' : undefined,
  textDecoration: m.underline ? 'underline' : undefined, fontSize: m.sup ? '0.58em' : m.scale ? `${m.scale}em` : undefined,
  verticalAlign: m.sup ? '0.45em' : undefined, lineHeight: m.sup ? 0 : undefined,
})
/** 부분 서식을 겹침 없는 조각으로 나눈다 */
export function segments(text: string, marks?: Mark[]): { t: string; css?: CSSProperties; m?: Mark }[] {
  if (!marks?.length) return [{ t: text }]
  const pts = new Set([0, text.length])
  marks.forEach((m) => { pts.add(Math.max(0, Math.min(m.s, text.length))); pts.add(Math.max(0, Math.min(m.e, text.length))) })
  const p = [...pts].sort((a, b) => a - b)
  return p.slice(0, -1).map((s, i) => {
    const e = p[i + 1]
    const on = marks.filter((m) => m.s <= s && m.e >= e)
    if (!on.length) return { t: text.slice(s, e) }
    const merged = Object.assign({}, ...on) as Mark
    return { t: text.slice(s, e), css: markCss(merged), m: merged }
  })
}

/* ───── 글자 자동 줄임 ───── */
const fitCache = new Map<string, number>()
function useFit(e: El, text: string) {
  const ts = e.ts!
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const ver = useFontVersion()
  const key = `${ver}|${ts.shrink}|${e.w}|${e.h}|${ts.font}|${ts.size}|${ts.weight}|${ts.line}|${ts.spacing}|${ts.bar ? ts.barPad : ''}|${ts.caps ? 1 : 0}|${e.marks?.length ? JSON.stringify(e.marks) : ''}|${text}`
  const [k, set] = useState(() => fitCache.get(key) ?? 1)
  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    if (!ts.shrink || !text) { if (k !== 1) set(1); return }
    const hit = fitCache.get(key)
    if (hit !== undefined) { if (hit !== k) set(hit); return }
    const ok = (v: number) => { el.style.fontSize = ts.size * v + 'px'; return el.offsetHeight <= e.h + 1 && el.scrollWidth <= e.w + 1 }
    let r = 1
    if (!ok(1)) {
      let lo = 0.2, hi = 1
      for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; ok(m) ? (lo = m) : (hi = m) }
      r = lo
    }
    el.style.fontSize = ts.size * r + 'px'
    if (fitCache.size > 6000) fitCache.clear()
    if (el.offsetHeight) fitCache.set(key, r)
    set(r)
  }, [key])
  return { box, inner, k }
}

export function TextBody({ e, text, children }: { e: El; text: string; children?: ReactNode }) {
  const ts = e.ts!
  const { inner, k } = useFit(e, text)
  const seg = useMemo(() => segments(text, e.marks), [text, e.marks])
  const body = children ?? seg.map((s, i) => (s.css ? <span key={i} style={s.css}>{s.t}</span> : s.t))
  return (
    <div ref={inner} className="sv-text" style={{ ...textCss(ts, k), alignSelf: ts.valign === 'top' ? 'flex-start' : ts.valign === 'bottom' ? 'flex-end' : 'center' }}>
      {ts.bar && text ? <span className="sv-bar" style={{ background: ts.barColor, padding: `0.02em ${ts.barPad}px` }}>{body}</span> : body}
    </div>
  )
}

export const boxCss = (e: El): CSSProperties => ({
  left: e.x, top: e.y, width: e.w, height: e.h, opacity: e.opacity,
  transform: e.rot ? `rotate(${e.rot}deg)` : undefined,
})
const shapeCss = (e: El): CSSProperties => ({
  background: e.shape === 'line' ? undefined : fillCss(e),
  border: e.border && e.shape !== 'line' && e.shape !== 'triangle' ? `${e.border}px solid ${e.borderColor}` : undefined,
  borderRadius: e.shape === 'ellipse' ? '50%' : e.radius || undefined,
  clipPath: e.shape === 'triangle' ? 'polygon(50% 0, 100% 100%, 0 100%)' : undefined,
  boxShadow: e.boxShadow ? '0 18px 50px rgba(0,0,0,.45)' : undefined,
})

function linkValue(e: El, p: Packet | null, now: number): string {
  const l = e.link!
  switch (l.type) {
    case 'clock': return clockText(now, l.seconds)
    case 'date': return dateText(now)
    case 'timer': { const t = p?.timers.find((x) => x.id === l.timerId) ?? p?.timers[0]; return t ? timerText(t, t.run, now) : '00:00' }
    case 'cur-text': return p?.slide ? mainText(p.slide.slide) : ''
    case 'next-text': return p?.next ? mainText(p.next.slide) : ''
    case 'cur-notes': return p?.slide?.slide.notes ?? ''
    case 'next-notes': return p?.next?.slide.notes ?? ''
    case 'pres-name': return p?.slide?.name ?? ''
    case 'cur-group': return p?.slide?.group ?? ''
    case 'next-group': return p?.next?.group ?? ''
    case 'stage-message': return p?.stageMessage ?? ''
    case 'slide-count': return p?.slide ? `${p.slide.pos + 1} / ${p.slide.total}` : ''
    case 'video-time': { const m = p?.media; return m?.media.kind === 'video' && m.media.duration ? hms(Math.ceil(m.media.duration - playPos(m, now)), false) : '' }
    default: return e.text ?? ''
  }
}
const TICKING = new Set(['clock', 'timer', 'video-time', 'date'])

function LinkedText({ e }: { e: El }) {
  const p = usePacket()
  const t = useNow(200, TICKING.has(e.link!.type))
  if (e.link!.type === 'cur-slide' || e.link!.type === 'next-slide') {
    const s = e.link!.type === 'cur-slide' ? p?.slide : p?.next
    const k = Math.min(e.w / SW, e.h / SH)
    return <div style={{ width: SW * k, height: SH * k, margin: 'auto', background: '#000', overflow: 'hidden', position: 'relative' }}>
      {s && <div style={{ width: SW, height: SH, transform: `scale(${k})`, transformOrigin: '0 0', position: 'absolute' }}><SlideView slide={s.slide} /></div>}
    </div>
  }
  let el = e
  if (e.link!.type === 'timer') {
    const tm = p?.timers.find((x) => x.id === e.link!.timerId) ?? p?.timers[0]
    if (tm && tm.type !== 'elapsed') {
      const v = timerValue(tm, tm.run, t)
      if (v < 0) el = { ...e, ts: { ...e.ts!, color: '#ff453a' } }
      else if (tm.warnAt && v <= tm.warnAt && tm.run.running) el = { ...e, ts: { ...e.ts!, color: '#ffd60a' } }
    }
  }
  if (e.link!.type === 'cur-group' || e.link!.type === 'next-group') {
    const s = e.link!.type === 'cur-group' ? p?.slide : p?.next
    if (!s) return null
    if (s.color) el = { ...e, ts: { ...e.ts!, bar: true, barColor: s.color, shadow: { ...e.ts!.shadow, on: false } } }
  }
  return <TextBody e={el} text={linkValue(e, p, t)} />
}

export const ElView = memo(function ElView({ e, editing }: { e: El; editing?: ReactNode }) {
  if (e.hidden) return null
  return (
    <div className="sv-el" style={{ ...boxCss(e), ...shapeCss(e) }}>
      {e.type === 'image' && e.src && <img draggable={false} src={mediaUrl(e.src)} style={{ width: '100%', height: '100%', objectFit: e.fit ?? 'contain', borderRadius: e.radius || undefined, display: 'block' }} />}
      {e.type === 'shape' && e.shape === 'line' && <div style={{ width: '100%', height: Math.max(1, e.border || 4), background: e.color, alignSelf: 'center' }} />}
      {e.type === 'text' && e.ts && (editing ?? (e.link && e.link.type !== 'none' ? <LinkedText e={e} /> : <TextBody e={e} text={e.text ?? ''} />))}
    </div>
  )
})

/** 1920×1080 좌표계로 그린 슬라이드 */
export const SlideView = memo(function SlideView({ slide, noBg }: { slide: Pick<Slide, 'els' | 'bg'>; noBg?: boolean }) {
  return (
    <div className="sv" style={{ background: noBg ? undefined : slide.bg ?? undefined }}>
      {slide.els.map((e) => <ElView key={e.id} e={e} />)}
    </div>
  )
})

/** 원하는 폭으로 줄여 그리는 틀 */
export function Scaled({ w, h, children, className, style }: { w: number; h?: number; children: ReactNode; className?: string; style?: CSSProperties }) {
  const k = w / SW
  return (
    <div className={'scaled ' + (className ?? '')} style={{ width: w, height: h ?? SH * k, ...style }}>
      <div style={{ width: SW, height: SH, transform: `scale(${k})`, transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 }}>{children}</div>
    </div>
  )
}
