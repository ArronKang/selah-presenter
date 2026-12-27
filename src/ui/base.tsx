import { Component, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties, type MouseEvent as RME, type DragEvent } from 'react'
import { create } from 'zustand'
import { I } from './icons'
import { setUI, useUI, closeModal } from '../store/ui'
import { L } from '../lib/i18n'
import { isMac } from '../lib/bridge'

/* ───── 단축키 표기 ───── */
export const keyLabel = (k?: string) => !k ? '' : k.split('+').map((p) => ({ Mod: isMac ? '⌘' : 'Ctrl', Shift: isMac ? '⇧' : 'Shift', Alt: isMac ? '⌥' : 'Alt', Space: L('스페이스', 'Space'), ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', Enter: '↵', Backspace: '⌫' } as Record<string, string>)[p] ?? p).join(isMac ? '' : '+')

/* ───── 우클릭 메뉴 ───── */
export type MenuItem = { label?: string; icon?: ReactNode; key?: string; checked?: boolean; disabled?: boolean; danger?: boolean; header?: boolean; sep?: boolean; sub?: MenuItem[]; run?: () => void; color?: string }
interface MenuState { items: MenuItem[] | null; x: number; y: number }
const useMenu = create<MenuState>(() => ({ items: null, x: 0, y: 0 }))
export function openMenu(e: { clientX: number; clientY: number; preventDefault?: () => void; stopPropagation?: () => void }, items: MenuItem[]) {
  e.preventDefault?.(); e.stopPropagation?.()
  useMenu.setState({ items, x: e.clientX, y: e.clientY })
}
export function menuFrom(e: RME, items: MenuItem[]) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  openMenu({ clientX: r.left, clientY: r.bottom + 4, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() }, items)
}
export const closeMenu = () => useMenu.setState({ items: null })

export function MenuList({ items, x, y, left, done }: { items: MenuItem[]; x: number; y: number; left?: number; done: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x, y, ok: false })
  const [open, setOpen] = useState<{ i: number; r: DOMRect } | null>(null)
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect()
    let nx = x, ny = y
    if (nx + r.width > innerWidth - 6) nx = left !== undefined ? left - r.width + 4 : Math.max(6, innerWidth - r.width - 6)
    if (ny + r.height > innerHeight - 6) ny = Math.max(6, innerHeight - r.height - 6)
    setPos({ x: nx, y: ny, ok: true })
  }, [x, y])
  return (
    <>
      <div ref={ref} className="menu" style={{ left: pos.x, top: pos.y, visibility: pos.ok ? 'visible' : 'hidden' }} role="menu" onContextMenu={(e) => e.preventDefault()}>
        {items.map((m, i) => m.sep ? <div key={i} className="menu-sep" /> : m.header ? <div key={i} className="menu-h">{m.label}</div> : (
          <button key={i} role="menuitem" disabled={m.disabled} className={'menu-i' + (open?.i === i ? ' on' : '') + (m.danger ? ' danger' : '')}
            onMouseEnter={(e) => setOpen(m.sub && !m.disabled ? { i, r: e.currentTarget.getBoundingClientRect() } : null)}
            onClick={(e) => { if (m.sub) return setOpen({ i, r: e.currentTarget.getBoundingClientRect() }); done(); m.run?.() }}>
            <span className="menu-c">{m.checked ? <I.check size={13} /> : null}</span>
            {m.color && <span className="dot" style={{ background: m.color }} />}{m.icon}
            <span className="menu-l">{m.label}</span>
            {m.sub ? <I.right size={11} /> : m.key ? <kbd>{keyLabel(m.key)}</kbd> : null}
          </button>))}
      </div>
      {open && items[open.i]?.sub && <MenuList key={open.i} items={items[open.i].sub!} x={open.r.right - 2} y={open.r.top - 6} left={open.r.left} done={done} />}
    </>
  )
}
export function MenuHost() {
  const { items, x, y } = useMenu()
  useEffect(() => {
    if (!items) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeMenu() } }
    addEventListener('keydown', k, true); addEventListener('blur', closeMenu)
    return () => { removeEventListener('keydown', k, true); removeEventListener('blur', closeMenu) }
  }, [items])
  if (!items) return null
  return <div className="menu-back" onMouseDown={(e) => { if (e.target === e.currentTarget) closeMenu() }} onContextMenu={(e) => { e.preventDefault(); if (e.target === e.currentTarget) closeMenu() }}>
    <MenuList key={x + ',' + y} items={items} x={x} y={y} done={closeMenu} />
  </div>
}

/* ───── 팝오버 ───── */
export function openPopover(type: string, e: { currentTarget: EventTarget }, props?: any) {
  const at = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const cur = useUI.getState().popover
  setUI({ popover: cur?.type === type ? null : { type, at, props } })
}
export function PopFrame({ at, children, width = 280, align = 'center' }: { at: DOMRect; children: ReactNode; width?: number; align?: 'center' | 'right' | 'left' }) {
  const ref = useRef<HTMLDivElement>(null)
  const x0 = align === 'right' ? at.right - width : align === 'left' ? at.left : at.left + at.width / 2 - width / 2
  const x = Math.max(8, Math.min(innerWidth - width - 8, x0))
  const [top, setTop] = useState(at.bottom + 6)
  useLayoutEffect(() => {
    const h = ref.current!.offsetHeight
    setTop(at.bottom + 6 + h > innerHeight - 8 ? Math.max(8, at.top > h + 14 ? at.top - h - 6 : innerHeight - h - 8) : at.bottom + 6)
  })
  return <div className="pop-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setUI({ popover: null }) }}>
    <div ref={ref} className="pop" style={{ left: x, top, width }}>{children}</div>
  </div>
}

/* ───── 대화상자 ───── */
export function Modal({ title, children, foot, width = 520, height, onClose = closeModal, bare }: { title: string; children: ReactNode; foot?: ReactNode; width?: number | string; height?: number | string; onClose?: () => void; bare?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const a = ref.current?.querySelector<HTMLElement>('[autofocus],[data-focus]') ?? ref.current
    a?.focus()
    if (a instanceof HTMLInputElement) a.select()
  }, [])
  return <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
    <div ref={ref} tabIndex={-1} className="modal" role="dialog" aria-label={title} style={{ width, height }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <header><b>{title}</b><button className="ib" onClick={onClose} aria-label={L('닫기', 'Close')}><I.x size={14} /></button></header>
      <div className={'modal-b' + (bare ? ' bare' : '')}>{children}</div>
      {foot && <footer>{foot}</footer>}
    </div>
  </div>
}

/* ───── 입력 요소 ───── */
export const Btn = ({ children, primary, danger, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; danger?: boolean }) =>
  <button type="button" {...p} className={'btn' + (primary ? ' primary' : '') + (danger ? ' danger' : '') + ' ' + (p.className ?? '')}>{children}</button>
export const IB = ({ on, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) => <button type="button" {...p} aria-label={p['aria-label'] ?? p.title} className={'ib' + (on ? ' on' : '') + ' ' + (p.className ?? '')}>{children}</button>
export const Row = ({ label, children, hint, top }: { label: ReactNode; children: ReactNode; hint?: ReactNode; top?: boolean }) =>
  <div className={'row' + (top ? ' top' : '')}><label>{label}</label><div className="row-c">{children}{hint && <p className="hint">{hint}</p>}</div></div>
export const Check = ({ on, set, children, disabled }: { on: boolean; set: (v: boolean) => void; children?: ReactNode; disabled?: boolean }) =>
  <label className={'chk' + (disabled ? ' dis' : '')}><input type="checkbox" checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} /><i>{on && <I.check size={11} />}</i>{children && <span>{children}</span>}</label>
export const Sel = ({ v, set, opts, ...p }: { v: string; set: (v: string) => void; opts: { v: string; l: string; g?: string }[]; style?: CSSProperties; title?: string; disabled?: boolean }) => {
  const gs = [...new Set(opts.map((o) => o.g))]
  return <span className="selb" style={p.style}><select value={v} title={p.title} disabled={p.disabled} onChange={(e) => set(e.target.value)}>
    {gs.map((g) => { const o = opts.filter((x) => x.g === g).map((x) => <option key={x.v} value={x.v}>{x.l}</option>); return g ? <optgroup key={g} label={g}>{o}</optgroup> : o })}
  </select><b><svg width="8" height="12" viewBox="0 0 8 12"><path d="M1.5 4.5L4 2l2.5 2.5M1.5 7.5L4 10l2.5-2.5" fill="none" stroke="#fff" strokeWidth="1.3" /></svg></b></span>
}
export function Num({ v, set, min = -1e9, max = 1e9, step = 1, unit, w = 64, title }: { v: number; set: (v: number) => void; min?: number; max?: number; step?: number; unit?: string; w?: number; title?: string }) {
  const [t, setT] = useState<string | null>(null)
  const f = (x: number) => String(Math.round(x * 100) / 100)
  const commit = (x: number) => { if (isFinite(x)) set(Math.max(min, Math.min(max, x))) }
  return <span className="num" style={{ width: w }} title={title}>
    <input value={t ?? f(v)} inputMode="decimal" aria-label={title} onFocus={(e) => { setT(f(v)); e.target.select() }} onChange={(e) => { setT(e.target.value); const n = parseFloat(e.target.value); if (e.target.value.trim() !== '' && n >= min && n <= max) commit(n) }}
      onBlur={() => { if (t !== null) commit(parseFloat(t)); setT(null) }}
      onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const n = (parseFloat(t ?? '') || v) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1); commit(n); setT(f(Math.max(min, Math.min(max, n)))) } if (e.key === 'Enter') e.currentTarget.blur() }} />
    {unit && <i>{unit}</i>}
  </span>
}
export const Range = ({ v, set, min = 0, max = 1, step = 0.01, w, title }: { v: number; set: (v: number) => void; min?: number; max?: number; step?: number; w?: number | string; title?: string }) =>
  <input type="range" className="rng" title={title} aria-label={title} min={min} max={max} step={step} value={v} style={{ width: w, flex: w === undefined ? undefined : `0 1 ${typeof w === 'number' ? w + 'px' : w}`, '--p': `${((v - min) / (max - min)) * 100}%` } as any} onChange={(e) => set(Number(e.target.value))} />
export const Txt = ({ v, set, commit, ...p }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> & { v: string; set?: (v: string) => void; commit?: (v: string) => void }) => {
  const [t, setT] = useState(v)
  useEffect(() => setT(v), [v])
  return <input type="text" {...p} className={'inp ' + (p.className ?? '')} value={t} onChange={(e) => { setT(e.target.value); set?.(e.target.value) }}
    onBlur={() => { if (commit && t !== v) commit(t) }} onKeyDown={(e) => { p.onKeyDown?.(e); if (e.key === 'Enter' && commit && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />
}
const SWATCH = ['#ffffff', '#d1d5db', '#6b7280', '#111111', '#000000', '#ef4444', '#f97316', '#f5b642', '#fde047', '#84cc16', '#22c55e', '#14b8a6', '#0ea5e9', '#2563eb', '#4f46e5', '#9333ea', '#db2777', '#7f1d1d']
/** 색상 + 투명도. rgba()도 받아들인다 */
export function parseColor(c: string): { hex: string; a: number } {
  if (c === 'transparent') return { hex: '#000000', a: 0 }
  const m = c.match(/rgba?\(([^)]+)\)/)
  if (m) { const [r, g, b, a = 1] = m[1].split(',').map((x) => parseFloat(x)); return { hex: '#' + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join(''), a: Number(a) } }
  return { hex: /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff', a: 1 }
}
export function Color({ v, set, alpha, title }: { v: string; set: (v: string) => void; alpha?: boolean; title?: string }) {
  const { hex, a } = parseColor(v)
  const [open, setOpen] = useState<DOMRect | null>(null)
  const out = (h: string, al: number) => { const n = parseInt(h.slice(1), 16); set(al >= 1 ? h : `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.round(al * 100) / 100})`) }
  return <>
    <button type="button" className="clr" title={title ?? L('색상', 'Color')} aria-label={title ?? L('색상', 'Color')} onClick={(e) => setOpen(e.currentTarget.getBoundingClientRect())}><i style={{ background: v }} /></button>
    {open && <div className="menu-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(null) }}>
      <div className="pop clrpop" style={{ left: Math.min(open.left, innerWidth - 226), top: Math.min(open.bottom + 5, innerHeight - 210), width: 216 }}>
        <div className="sw">{SWATCH.map((s) => <button key={s} style={{ background: s }} className={s === hex ? 'on' : ''} onClick={() => out(s, a || 1)} aria-label={s} />)}</div>
        <div className="line"><input type="color" value={hex} onChange={(e) => out(e.target.value, a || 1)} /><Txt v={hex} commit={(t) => { if (/^#?[0-9a-f]{6}$/i.test(t)) out('#' + t.replace('#', '').toLowerCase(), a || 1) }} /></div>
        {alpha && <div className="line"><span className="lb">{L('불투명도', 'Opacity')}</span><Range v={a} set={(x) => out(hex, x)} /><span className="lb" style={{ width: 34 }}>{Math.round(a * 100)}%</span></div>}
      </div>
    </div>}
  </>
}
export const Seg = <T extends string>({ v, set, opts }: { v: T; set: (v: T) => void; opts: { v: T; l: ReactNode; t?: string }[] }) =>
  <span className="seg">{opts.map((o) => <button type="button" key={o.v} title={o.t} aria-label={o.t} aria-pressed={v === o.v} className={v === o.v ? 'on' : ''} onClick={() => set(o.v)}>{o.l}</button>)}</span>

export const Empty = ({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) => <div className="empty">{icon}<b>{title}</b>{children}</div>

/* ───── 크기 조절 막대 ───── */
export function Split({ dir, get, set, min, max, invert }: { dir: 'x' | 'y'; get: () => number; set: (v: number) => void; min: number; max: number | (() => number); invert?: boolean }) {
  return <div className={'split ' + dir} onPointerDown={(e) => {
    e.preventDefault()
    const s = dir === 'x' ? e.clientX : e.clientY, b = get(), mx = typeof max === 'function' ? max() : max
    const mv = (m: PointerEvent) => set(Math.max(min, Math.min(mx, b + ((dir === 'x' ? m.clientX : m.clientY) - s) * (invert ? -1 : 1))))
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); document.body.style.cursor = '' }
    document.body.style.cursor = dir === 'x' ? 'col-resize' : 'row-resize'
    addEventListener('pointermove', mv); addEventListener('pointerup', up)
  }} />
}
/** 요소 크기. 요소가 나중에 나타나거나 바뀌어도 따라간다. */
export function useSize<T extends HTMLElement>() {
  const [el, ref] = useState<T | null>(null)
  const [s, set] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    if (!el) return
    const f = () => set((o) => (o.w === el.clientWidth && o.h === el.clientHeight ? o : { w: el.clientWidth, h: el.clientHeight }))
    f()
    const ro = new ResizeObserver(f); ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [ref, s, el] as const
}

/* ───── 끌어 놓기 ───── */
export type Drag = { kind: 'pres'; ids: string[] } | { kind: 'item'; id: string; playlistId: string } | { kind: 'media'; ids: string[] } | { kind: 'slide'; presId: string; ids: string[] } | { kind: 'group'; id: string; index?: number } | { kind: 'el'; id: string }
let drag: Drag | null = null
export const startDrag = (e: DragEvent, d: Drag, label?: string) => {
  drag = d; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/selah', d.kind)
  if (label) {
    const g = document.createElement('div'); g.className = 'drag-ghost'; g.textContent = label; document.body.append(g)
    e.dataTransfer.setDragImage(g, -8, 10); setTimeout(() => g.remove())
  }
}
export const curDrag = () => drag
export const endDrag = () => { drag = null }
if (typeof window !== 'undefined') addEventListener('dragend', () => { drag = null })
// 펼침 목록이 열려 있을 때 Esc는 목록만 닫는다. 뒤의 창까지 닫히지 않게 먼저 가로챈다
if (typeof window !== 'undefined') addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('select:open')) e.stopImmediatePropagation() }, true)
/** 위/아래 어느 쪽에 놓을지 */
export const half = (e: DragEvent, axis: 'x' | 'y' = 'y') => { const r = e.currentTarget.getBoundingClientRect(); return axis === 'y' ? (e.clientY > r.top + r.height / 2 ? 1 : 0) : e.clientX > r.left + r.width / 2 ? 1 : 0 }

export function Toasts() {
  const t = useUI((s) => s.toasts)
  return <div className="toasts" role="status">{t.map((x) => <div key={x.id} className={'toast ' + x.kind}>{x.kind === 'error' ? <I.warn size={15} /> : x.kind === 'ok' ? <I.check size={14} /> : null}{x.text}</div>)}</div>
}
/** 이름을 그 자리에서 고치는 글자 */
export function InlineEdit({ v, on, done }: { v: string; on: boolean; done: (v: string | null) => void }) {
  const cancel = useRef(false)
  if (!on) return <>{v}</>
  return <input className="inline" defaultValue={v} autoFocus onFocus={(e) => e.target.select()} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
    onKeyDown={(e) => { e.stopPropagation(); if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cancel.current = true; e.currentTarget.blur() } }}
    onBlur={(e) => done(cancel.current ? null : e.target.value.trim() || null)} />
}

/** 한 화면에서 오류가 나도 프로그램 전체와 송출은 계속 돌아가게 한다 */
export class Guard extends Component<{ children: ReactNode; id?: string }, { err: Error | null; id?: string }> {
  state = { err: null as Error | null, id: this.props.id }
  static getDerivedStateFromError(err: Error) { return { err } }
  static getDerivedStateFromProps(p: { id?: string }, s: { err: Error | null; id?: string }) { return p.id !== s.id ? { err: null, id: p.id } : null }
  componentDidCatch(e: Error) { console.error(e) }
  render() {
    return this.state.err ? <div className="empty" role="alert" style={{ flex: 1 }}><b>{L('이 화면을 그리는 중 문제가 생겼습니다', 'Something went wrong in this view')}</b><span>{L('송출은 계속됩니다. 작업 내용은 저장되어 있습니다.', 'Output keeps running. Your work is saved.')}</span><Btn onClick={() => this.setState({ err: null })}>{L('다시 열기', 'Reopen')}</Btn></div> : this.props.children
  }
}
