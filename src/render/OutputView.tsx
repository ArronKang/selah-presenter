import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { LayerKey, Message, Packet, Prop, ScreenDef, Transition, El } from '../model/types'
import { SW, SH } from '../model/types'
import { applyTheme } from '../model/make'
import { clockText, timerText } from '../lib/time'
import { PacketCtx, now, useNow, usePacket } from './ctx'
import { MediaView, InputView } from './Media'
import { SlideView, TextBody, boxCss, fillCss, textCss } from './SlideView'

interface Entry<T> { key: string | number; item: T; out: boolean; hasNext: boolean; fresh: boolean; tr: Transition }

/** 한 레이어 안에서 이전 내용 → 새 내용 전환 */
function Swap<T>({ item, id, tr, render, solid }: { item: T | null; id: string | number | null; tr: Transition; render: (t: T) => ReactNode; solid?: boolean }) {
  const [stack, set] = useState<Entry<T>[]>(() => (item != null && id != null ? [{ key: id, item, out: false, hasNext: false, fresh: false, tr }] : []))
  const first = useRef(true)
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return }
    set((st) => {
      const cur = st.find((e) => !e.out)
      if (id != null && cur && cur.key === id) return st.map((e) => (e === cur ? { ...e, item: item as T } : e))
      const outs = tr.type === 'cut' ? [] : st.map((e) => ({ ...e, out: true, hasNext: id != null, tr }))
      return id != null ? [...outs.filter((e) => e.key !== id), { key: id, item: item as T, out: false, hasNext: false, fresh: true, tr }] : outs
    })
  }, [item, id])
  const leaving = stack.filter((e) => e.out).map((e) => e.key).join()
  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => set((s) => s.filter((e) => !e.out)), Math.max(...stack.map((e) => e.tr.ms)) + 60)
    return () => clearTimeout(t)
  }, [leaving])
  return <>{stack.map((e) => {
    const c = e.tr.type
    // 배경 영상은 새 화면이 위에서 덮으며 나타나야 중간에 어두워지지 않는다
    const cls = e.out ? (solid && e.hasNext && (c === 'dissolve' || c === 'zoom' || c === 'blur' || c === 'wipe') ? '' : `tr-${c}-out`) : e.fresh ? `tr-${c}-in` : ''
    return <div key={e.key} className={'ly ' + cls} style={{ animationDuration: `${e.tr.ms}ms`, zIndex: e.out ? 0 : 1 }}>{render(e.item)}</div>
  })}</>
}

/** 여러 개가 동시에 떠 있을 수 있는 레이어(소품·메시지) */
function Presence<T extends { key: number }>({ items, ms, render }: { items: T[]; ms: number; render: (t: T) => ReactNode }) {
  const [list, set] = useState<{ it: T; out: boolean }[]>(() => items.map((it) => ({ it, out: false })))
  useLayoutEffect(() => {
    set((l) => {
      const keep = l.map((x) => { const n = items.find((i) => i.key === x.it.key); return n ? { it: n, out: false } : { ...x, out: true } })
      return [...keep, ...items.filter((i) => !l.some((x) => x.it.key === i.key)).map((it) => ({ it, out: false }))]
    })
  }, [items])
  useEffect(() => {
    if (!list.some((x) => x.out)) return
    const t = setTimeout(() => set((l) => l.filter((x) => !x.out)), ms + 60)
    return () => clearTimeout(t)
  }, [list, ms])
  return <>{list.map((x) => <div key={x.it.key} className={'ly ' + (x.out ? 'tr-dissolve-out' : 'tr-dissolve-in')} style={{ animationDuration: ms + 'ms' }}>{render(x.it)}</div>)}</>
}

export function messageText(m: Message, values: Record<string, string>, p: Packet | null, t: number) {
  return m.text.replace(/\{([^}]+)\}/g, (_, n) => {
    const k = m.tokens.find((x) => x.name === n)
    if (!k) return ''
    if (k.type === 'clock') return clockText(t)
    if (k.type === 'timer') { const tm = p?.timers.find((x) => x.id === k.timerId) ?? p?.timers[0]; return tm ? timerText(tm, tm.run, t) : '' }
    return values[n] ?? k.value
  })
}
function MessageView({ m, values }: { m: Message; values: Record<string, string> }) {
  const p = usePacket()
  const live = m.tokens.some((t) => t.type !== 'text')
  const t = useNow(250, live)
  const text = messageText(m, values, p, t)
  const e: El = { ...m.el, text }
  const run = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => { if (m.ticker && run.current) setW(run.current.offsetWidth) }, [text, m.ticker, m.el])
  const box = <div className="sv-el" style={{ ...boxCss(e), background: fillCss(e), borderRadius: e.radius, border: e.border ? `${e.border}px solid ${e.borderColor}` : undefined, overflow: m.ticker ? 'hidden' : undefined }}>
    {m.ticker
      ? <div ref={run} className="ticker" style={{ ...textCss(e.ts!), textAlign: 'left', '--from': `${e.w}px`, '--to': `${-w}px`, animationDuration: `${(e.w + w) / Math.max(40, m.speed)}s` } as any}>{text}</div>
      : <TextBody e={e} text={text} />}
  </div>
  return <div className="sv">{box}</div>
}

const CUT: Transition = { type: 'cut', ms: 0 }

export function OutputView({ packet: p, screen, only }: { packet: Packet; screen: ScreenDef; only?: LayerKey[] }) {
  const look = p.look?.screens[screen.id]
  const on = (l: LayerKey) => look?.layers[l] !== false && (!only || only.includes(l))
  const theme = look?.themeId ? p.themes.find((t) => t.id === look.themeId) : undefined
  const st = (s: Packet['slide']) => (s ? (theme ? { ...s, slide: applyTheme(s.slide, theme) } : s) : null)
  const slide = on('slide') ? st(p.slide) : null
  const ann = on('announcements') ? p.ann : null
  const media = on('media') ? p.media : null
  const annMedia = on('announcements') ? p.annMedia : null
  const input = on('input') ? p.input : null
  return (
    <PacketCtx.Provider value={p}>
      <div className="out">
        <Swap item={input} id={input?.key ?? null} tr={p.mediaTransition} render={(i) => <InputView input={i} />} solid />
        <Swap item={media} id={media?.key ?? null} tr={p.mediaTransition} render={(m) => <MediaView pb={m} />} solid />
        <Swap item={slide} id={slide?.key ?? null} tr={slide?.transition ?? p.slide?.transition ?? { type: 'dissolve', ms: 300 }} render={(s) => <SlideView slide={s.slide} />} />
        <Swap item={annMedia} id={annMedia?.key ?? null} tr={p.mediaTransition} render={(m) => <MediaView pb={m} />} solid />
        <Swap item={ann} id={ann?.key ?? null} tr={ann?.transition ?? { type: 'dissolve', ms: 300 }} render={(s) => <SlideView slide={s.slide} />} />
        {on('props') && <Presence items={p.props} ms={400} render={(x: { key: number; prop: Prop }) => <SlideView slide={{ els: x.prop.els, bg: null }} />} />}
        {on('messages') && <Presence items={p.messages} ms={400} render={(x: Packet['messages'][number]) => <MessageView m={x.message} values={x.values} />} />}
      </div>
    </PacketCtx.Provider>
  )
}

export function StageView({ packet: p, screen }: { packet: Packet; screen: ScreenDef }) {
  const l = p.layouts.find((x) => x.id === (p.assign[screen.id] ?? screen.layoutId)) ?? p.layouts[0]
  return (
    <PacketCtx.Provider value={p}>
      <div className="out" style={{ background: l?.bg ?? '#000' }}>{l && <SlideView slide={{ els: l.els, bg: l.bg }} />}</div>
    </PacketCtx.Provider>
  )
}

/** 화면 정의에 맞춰 주어진 크기의 상자에 그린다(여백은 화면 바탕색) */
export function ScreenBox({ packet, screen, w, h, black }: { packet: Packet; screen: ScreenDef; w: number; h: number; black?: boolean }) {
  const rot = screen.rotate ?? 0
  const side = rot === 90 || rot === 270
  const vw = side ? h : w, vh = side ? w : h
  const k = Math.min(vw / SW, vh / SH)
  const off = black ?? (screen.kind === 'audience' ? !packet.audienceOn : !packet.stageOn)
  const ident = useNow(500, packet.identify > now())
  return (
    <div style={{ position: 'relative', width: w, height: h, overflow: 'hidden', background: off ? '#000' : screen.bg }}>
      {!off && <div style={{ position: 'absolute', left: '50%', top: '50%', width: SW, height: SH, transform: `translate(-50%,-50%) rotate(${rot}deg) scale(${screen.mirror ? -k : k},${k})` }}>
        {screen.kind === 'stage' ? <StageView packet={packet} screen={screen} /> : <OutputView packet={packet} screen={screen} />}
      </div>}
      {packet.identify > ident && <div className="identify" style={{ fontSize: h / 7 }}><b>{packet.screens.findIndex((s) => s.id === screen.id) + 1}</b><span>{screen.name}</span></div>}
    </div>
  )
}
export { CUT }
