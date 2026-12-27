import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react'
import { I } from '../ui/icons'
import { Btn, Check, Color, IB, InlineEdit, Num, Range, Row, Sel, Seg, curDrag, half, menuFrom, openMenu, openPopover, startDrag, useSize, type MenuItem } from '../ui/base'
import { doc, edit, editPres, undo, redo, useDoc } from '../store/doc'
import { setUI, ui, useUI, type EditTarget, openModal, toast } from '../store/ui'
import { usePacketStore } from '../store/live'
import { COMMANDS, chooseFiles, clipboardSize, setMode } from '../store/commands'
import { addMedia, deleteSlides, editSlides, insertSlides, moveSlides, newSlide, applyThemeTo } from '../store/ops'
import { findSlide, flatten, mediaBefore } from '../model/flow'
import { applyTheme, cloneEl, cloneSlide, el, shiftMarks, slide as mkSlide, textEl, textStyle, uid } from '../model/make'
import type { Doc, El, LinkType, Mark, Slide, TextStyle, Transition } from '../model/types'
import { SH, SW } from '../model/types'
import { ElView, Scaled, SlideView, segments, textCss } from '../render/SlideView'
import { PacketCtx } from '../render/ctx'
import { L } from '../lib/i18n'
import { Thumb, thumbUrl } from '../ui/Thumb'
import { importFiles } from '../lib/media'
import { fontList } from '../lib/fonts'
import { TR, actionMenu, actionText } from './SlideGrid'
import { addSlide, general, useGeneral } from '../store/mode'

/* ───── 편집 대상 추상화: 슬라이드·테마·소품·스테이지·메시지 ───── */
type Canvas = { els: El[]; bg?: string | null }
function read(d: Doc, t: EditTarget): (Canvas & { title: string }) | null {
  if (t.type === 'slide') { const p = d.presentations[t.presId], f = p && findSlide(p, t.slideId); return f ? { els: f.s.els, bg: f.s.bg, title: p.name } : null }
  if (t.type === 'theme') { const h = d.themes.find((x) => x.id === t.themeId), s = h?.slides.find((x) => x.id === t.slideId); return s ? { els: s.els, bg: s.bg, title: L('테마: ', 'Theme: ') + h!.name } : null }
  if (t.type === 'prop') { const p = d.props.find((x) => x.id === t.propId); return p ? { els: p.els, bg: null, title: L('소품: ', 'Prop: ') + p.name } : null }
  if (t.type === 'stage') { const p = d.stageLayouts.find((x) => x.id === t.layoutId); return p ? { els: p.els, bg: p.bg, title: L('스테이지: ', 'Stage: ') + p.name } : null }
  const m = d.messages.find((x) => x.id === t.messageId); return m ? { els: [{ ...m.el, text: m.text }], bg: null, title: L('메시지: ', 'Message: ') + m.name } : null
}
function mutate(t: EditTarget, label: string, fn: (c: Canvas) => void, tag?: string) {
  if (t.type === 'slide') return editPres(label, t.presId, (p) => { const f = findSlide(p, t.slideId); if (f) fn(f.s) }, { tag })
  edit(label, (d) => {
    if (t.type === 'theme') { const s = d.themes.find((x) => x.id === t.themeId)?.slides.find((x) => x.id === t.slideId); if (s) fn(s) }
    if (t.type === 'prop') { const p = d.props.find((x) => x.id === t.propId); if (p) fn(p) }
    if (t.type === 'stage') { const p = d.stageLayouts.find((x) => x.id === t.layoutId); if (p) { const c = { els: p.els, bg: p.bg as string | null }; fn(c); p.els = c.els; p.bg = c.bg ?? '#000000' } }
    if (t.type === 'message') { const m = d.messages.find((x) => x.id === t.messageId); if (m) { const c = { els: [{ ...m.el, text: m.text }] }; fn(c); if (c.els[0]) { m.el = c.els[0]; m.text = c.els[0].text ?? '' } } }
  }, { tag })
}

let clip: El[] = []
const LINKS: [LinkType, string, string][] = [['clock', '현재 시각', 'Clock'], ['date', '오늘 날짜', 'Date'], ['timer', '타이머', 'Timer'], ['video-time', '영상 남은 시간', 'Video Countdown']]
const STAGE_LINKS: [LinkType, string, string][] = [['cur-text', '현재 자막', 'Current Text'], ['next-text', '다음 자막', 'Next Text'], ['cur-slide', '현재 슬라이드 화면', 'Current Slide'], ['next-slide', '다음 슬라이드 화면', 'Next Slide'], ['cur-notes', '현재 메모', 'Current Notes'], ['next-notes', '다음 메모', 'Next Notes'], ['cur-group', '현재 그룹', 'Current Group'], ['next-group', '다음 그룹', 'Next Group'], ['pres-name', '프레젠테이션 이름', 'Presentation Name'], ['slide-count', '슬라이드 번호', 'Slide Count'], ['stage-message', '스테이지 메시지', 'Stage Message']]

/* ───── 글자 직접 편집 (한글 조합을 끊지 않도록 DOM을 다시 그리지 않는다) ───── */
const selState = { s: 0, e: 0 }
function TextEdit({ e, change, onSel }: { e: El; change: (text: string, marks?: Mark[]) => void; onSel: (s: number, e: number) => void }) {
  const ref = useRef<HTMLDivElement>(null), own = useRef<{ text?: string; marks?: Mark[] }>({})
  const paint = () => { const r = ref.current!; r.replaceChildren(...segments(e.text ?? '', e.marks).map((s) => { if (!s.css) return document.createTextNode(s.t); const n = document.createElement('span'); Object.assign(n.style, Object.fromEntries(Object.entries(s.css).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))); n.textContent = s.t; return n })) }
  const setSel = (s: number, en: number) => {
    const w = document.createTreeWalker(ref.current!, NodeFilter.SHOW_TEXT), rg = document.createRange(); let n: Node | null, at = 0, a = false
    rg.selectNodeContents(ref.current!); rg.collapse(false)
    while ((n = w.nextNode())) { const l = n.textContent!.length; if (!a && s <= at + l) { rg.setStart(n, s - at); a = true } if (en <= at + l) { rg.setEnd(n, en - at); break } at += l }
    const g = getSelection()!; g.removeAllRanges(); g.addRange(rg)
  }
  useLayoutEffect(() => { paint(); own.current = { text: e.text, marks: e.marks }; ref.current!.focus(); setSel(0, (e.text ?? '').length); selState.s = 0; selState.e = (e.text ?? '').length; onSel(selState.s, selState.e) }, [e.id])
  useLayoutEffect(() => { if (own.current.text === e.text && own.current.marks === e.marks) return; own.current = { text: e.text, marks: e.marks }; const { s, e: en } = selState; paint(); if (document.activeElement === ref.current) setSel(s, en) }, [e.text, e.marks])
  useEffect(() => {
    const f = () => { const g = getSelection(); const r = ref.current; if (!g?.rangeCount || !r || !r.contains(g.anchorNode)) return; const x = g.getRangeAt(0), p = document.createRange(); p.selectNodeContents(r); p.setEnd(x.startContainer, x.startOffset); selState.s = p.toString().length; selState.e = selState.s + x.toString().length; onSel(selState.s, selState.e) }
    document.addEventListener('selectionchange', f); return () => document.removeEventListener('selectionchange', f)
  }, [])
  const ts = e.ts!
  return <div ref={ref} className="sv-text sv-edit" contentEditable={'plaintext-only' as any} suppressContentEditableWarning role="textbox" aria-label={L('글자 편집', 'Edit text')} spellCheck={false}
    style={{ ...textCss(ts), alignSelf: ts.valign === 'top' ? 'flex-start' : ts.valign === 'bottom' ? 'flex-end' : 'center', ...(ts.bar ? { background: ts.barColor } : {}) }}
    onPointerDown={(x) => x.stopPropagation()} onKeyDown={(x) => { if (x.key !== 'Escape') x.stopPropagation() }}
    onInput={() => { const t = ref.current!.textContent!.replace(/\n$/, ''); const m = shiftMarks(e.marks, e.text ?? '', t); own.current = { text: t, marks: m }; change(t, m) }} />
}
function addMark(marks: Mark[] | undefined, s: number, e: number, p: Partial<Mark>): Mark[] {
  const keys = Object.keys(p)
  const rest = (marks ?? []).filter((m) => !(m.s >= s && m.e <= e && Object.keys(m).every((k) => k === 's' || k === 'e' || keys.includes(k))))
  return [...rest, { s, e, ...p }]
}

/* ───── 캔버스 ───── */
interface DragState { mode: 'move' | 'size' | 'rot' | 'mq'; x: number; y: number; els: El[]; hx: number; hy: number; tag: string; moved?: boolean }
function CanvasArea({ t, c, sel, setSel, editing, setEditing, change, bgStyle, onSel, zoom }: { t: EditTarget; c: Canvas; sel: string[]; setSel: (s: string[]) => void; editing: string | null; setEditing: (id: string | null) => void; change: (label: string, fn: (c: Canvas) => void, tag?: string) => void; bgStyle?: React.CSSProperties; onSel: (s: number, e: number) => void; zoom: number }) {
  const [ref, sz, box] = useSize<HTMLDivElement>(), packet = usePacketStore((s) => s.packet)
  const k = Math.max(0.05, Math.min((sz.w - 90) / SW, (sz.h - 80) / SH)) * zoom
  const ox = (sz.w - SW * k) / 2, oy = (sz.h - SH * k) / 2
  const [guide, setGuide] = useState<{ x?: number; y?: number }>({}), [mq, setMq] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const st = useRef<DragState | null>(null), live = useRef({ c, sel, k }); live.current = { c, sel, k }
  const begin = (e: RPE, mode: DragState['mode'], els: El[], hx = 0, hy = 0) => {
    e.preventDefault(); e.stopPropagation();
    if (document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable) document.activeElement.blur()
    st.current = { mode, x: e.clientX, y: e.clientY, els: structuredClone(els), hx, hy, tag: 'drag' + uid() }
    const r = box!.getBoundingClientRect()
    const mv = (m: PointerEvent) => {
      const s = st.current!; const { k, c } = live.current
      let dx = (m.clientX - s.x) / k, dy = (m.clientY - s.y) / k
      if (!s.moved && Math.hypot(m.clientX - s.x, m.clientY - s.y) < 3) return
      s.moved = true
      if (s.mode === 'mq') {
        const X = (v: number) => (v - r.left - ox) / k, Y = (v: number) => (v - r.top - oy) / k
        const a = { x: Math.min(X(s.x), X(m.clientX)), y: Math.min(Y(s.y), Y(m.clientY)), w: Math.abs(dx), h: Math.abs(dy) }
        setMq(a); return setSel(c.els.filter((q) => !q.locked && !q.hidden && q.x < a.x + a.w && q.x + q.w > a.x && q.y < a.y + a.h && q.y + q.h > a.y).map((q) => q.id))
      }
      if (s.mode === 'rot') {
        const q = s.els[0], cx = r.left + ox + (q.x + q.w / 2) * k, cy = r.top + oy + (q.y + q.h / 2) * k
        let a = (Math.atan2(m.clientY - cy, m.clientX - cx) * 180) / Math.PI + 90
        a = m.shiftKey ? Math.round(a / 15) * 15 : Math.abs(((a + 540) % 90) - 0) < 2 || Math.abs((((a + 540) % 90) - 90)) < 2 ? Math.round(a / 90) * 90 : Math.round(a)
        if (a > 180) a -= 360
        return change(L('회전', 'Rotate'), (o) => { const z = o.els.find((y) => y.id === q.id); if (z) z.rot = a }, s.tag)
      }
      if (s.mode === 'move') {
        if (m.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0)
        const x0 = Math.min(...s.els.map((q) => q.x)), y0 = Math.min(...s.els.map((q) => q.y)), x1 = Math.max(...s.els.map((q) => q.x + q.w)), y1 = Math.max(...s.els.map((q) => q.y + q.h))
        const ids = new Set(s.els.map((q) => q.id)), oth = c.els.filter((q) => !ids.has(q.id) && !q.hidden)
        const g: { x?: number; y?: number } = {}
        if (!m.altKey) {
          const tol = 7 / k
          const snap = (vals: number[], lines: number[]) => { let best = tol, d = 0, at: number | undefined; for (const v of vals) for (const l of lines) if (Math.abs(l - v) < best) { best = Math.abs(l - v); d = l - v; at = l } return [d, at] as const }
          const [sx, gx] = snap([x0 + dx, (x0 + x1) / 2 + dx, x1 + dx], [0, SW / 2, SW, 96, SW - 96, ...oth.flatMap((q) => [q.x, q.x + q.w / 2, q.x + q.w])])
          const [sy, gy] = snap([y0 + dy, (y0 + y1) / 2 + dy, y1 + dy], [0, SH / 2, SH, 54, SH - 54, ...oth.flatMap((q) => [q.y, q.y + q.h / 2, q.y + q.h])])
          dx += sx; dy += sy; g.x = gx; g.y = gy
        }
        setGuide(g)
        return change(L('이동', 'Move'), (o) => { s.els.forEach((q) => { const z = o.els.find((y) => y.id === q.id); if (z) { z.x = Math.round(q.x + dx); z.y = Math.round(q.y + dy) } }) }, s.tag)
      }
      const q = s.els[0], a = (q.rot * Math.PI) / 180, lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a)
      let w = Math.max(8, q.w + s.hx * lx), h = Math.max(8, q.h + s.hy * ly)
      if ((m.shiftKey !== (q.type === 'image')) && s.hx && s.hy) { const rt = q.w / q.h; if (w / h > rt) h = w / rt; else w = h * rt }
      const cx = (s.hx * (w - q.w)) / 2, cy = (s.hy * (h - q.h)) / 2
      const nx = q.x + q.w / 2 + cx * Math.cos(a) - cy * Math.sin(a) - w / 2, ny = q.y + q.h / 2 + cx * Math.sin(a) + cy * Math.cos(a) - h / 2
      change(L('크기 조절', 'Resize'), (o) => { const z = o.els.find((y) => y.id === q.id); if (z) Object.assign(z, { x: Math.round(nx), y: Math.round(ny), w: Math.round(w), h: Math.round(h) }) }, s.tag)
    }
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); setGuide({}); setMq(null); st.current = null }
    addEventListener('pointermove', mv); addEventListener('pointerup', up)
  }
  const hit = (e: RPE, q: El) => {
    if (e.button !== 0 || q.locked) return
    if (editing && editing !== q.id) setEditing(null)
    const s = live.current.sel, n = e.shiftKey || e.metaKey || e.ctrlKey ? (s.includes(q.id) ? s.filter((x) => x !== q.id) : [...s, q.id]) : s.includes(q.id) ? s : [q.id]
    setSel(n); begin(e, 'move', c.els.filter((x) => n.includes(x.id)))
  }
  const one = sel.length === 1 ? c.els.find((x) => x.id === sel[0]) : undefined
  const pos = (q: El): React.CSSProperties => ({ left: ox + q.x * k, top: oy + q.y * k, width: q.w * k, height: q.h * k, transform: q.rot ? `rotate(${q.rot}deg)` : undefined })
  return <div className="cv" ref={ref} data-canvas onPointerDown={(e) => { if (e.button) return; setEditing(null); setSel([]); begin(e, 'mq', []) }}
    onDragOver={(e) => { if (e.dataTransfer.types.includes('Files') || curDrag()?.kind === 'media') e.preventDefault() }}
    onDrop={async (e) => { e.preventDefault(); const k0 = curDrag(); const ms = k0?.kind === 'media' ? k0.ids.map((i) => doc().media[i]) : await importFiles([...e.dataTransfer.files]); const im = ms.filter((m) => m.kind === 'image'); if (!k0) addMedia(im); if (im.length) change(L('이미지 추가', 'Add image'), (o) => { o.els.push(...im.map((m) => imgEl(m.src, m.name, m.w, m.h))) }) }}>
    <div className={'stage' + (bgStyle || c.bg ? '' : ' ckb')} style={{ left: ox, top: oy, width: SW * k, height: SH * k, ...bgStyle }}>
      <div style={{ width: SW, height: SH, transform: `scale(${k})`, transformOrigin: '0 0', position: 'absolute' }}><PacketCtx.Provider value={packet}><div className="sv" style={{ background: c.bg ?? undefined, overflow: 'visible' }}>
        {c.els.map((q) => <ElView key={q.id} e={q} editing={editing === q.id ? <TextEdit e={q} onSel={onSel} change={(text, marks) => change(L('글자 입력', 'Type'), (o) => { const z = o.els.find((y) => y.id === q.id); if (z) { z.text = text; z.marks = marks } }, 'type' + q.id)} /> : undefined} />)}</div></PacketCtx.Provider></div></div>
    {c.els.map((q) => q.hidden || editing === q.id ? null : <div key={q.id} className="hit" data-el={q.name} style={{ ...pos(q), pointerEvents: q.locked ? 'none' : undefined, cursor: 'move' }} onPointerDown={(e) => hit(e, q)} onDoubleClick={() => { if (q.type === 'text' && (!q.link || q.link.type === 'none')) { setSel([q.id]); setEditing(q.id) } }} onMouseEnter={(e) => e.currentTarget.classList.add('ho')} onMouseLeave={(e) => e.currentTarget.classList.remove('ho')} onContextMenu={(e) => { const s = sel.includes(q.id) ? sel : [q.id]; setSel(s); openMenu(e, elMenu(t, s)) }} />)}
    {c.els.filter((q) => sel.includes(q.id)).map((q) => <div key={q.id} className="box" style={pos(q)}>{one && !q.locked && <><span className="rot" onPointerDown={(e) => begin(e, 'rot', [q])} />{[[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([hx, hy]) => <span key={hx + ',' + hy} className="hd" style={{ left: `${(hx + 1) * 50}%`, top: `${(hy + 1) * 50}%`, cursor: hx * hy > 0 ? 'nwse-resize' : hx * hy < 0 ? 'nesw-resize' : hx ? 'ew-resize' : 'ns-resize' }} onPointerDown={(e) => begin(e, 'size', [q], hx, hy)} />)}</>}</div>)}
    <div className="safe" style={{ left: ox + 96 * k, top: oy + 54 * k, width: (SW - 192) * k, height: (SH - 108) * k }} />
    {guide.x !== undefined && <div className="gd" style={{ left: ox + guide.x * k, top: oy, width: 1, height: SH * k }} />}{guide.y !== undefined && <div className="gd" style={{ top: oy + guide.y * k, left: ox, height: 1, width: SW * k }} />}
    {mq && <div className="mq" style={{ left: ox + mq.x * k, top: oy + mq.y * k, width: mq.w * k, height: mq.h * k }} />}
  </div>
}
const imgEl = (src: string, name: string, w = 1280, h = 720): El => { const s = Math.min(1, 1200 / w, 800 / h); return el({ type: 'image', src, name, w: Math.round(w * s), h: Math.round(h * s), x: Math.round((SW - w * s) / 2), y: Math.round((SH - h * s) / 2), fit: 'contain' }) }

const order = (t: EditTarget, ids: string[], how: 'front' | 'back' | 'up' | 'down') => mutate(t, L('순서 변경', 'Reorder'), (c) => {
  const m = c.els.filter((e) => ids.includes(e.id)), r = c.els.filter((e) => !ids.includes(e.id))
  if (how === 'front') c.els = [...r, ...m]; else if (how === 'back') c.els = [...m, ...r]
  else { const i = c.els.findIndex((e) => e.id === ids[0]), j = i + (how === 'up' ? 1 : -1); if (j >= 0 && j < c.els.length) { const [x] = c.els.splice(i, 1); c.els.splice(j, 0, x) } }
})
const copyEls = (t: EditTarget, ids: string[]) => { clip = structuredClone(read(doc(), t)?.els.filter((e) => ids.includes(e.id)) ?? []) }
const pasteEls = (t: EditTarget, off = 30) => { const n = clip.map((e) => ({ ...cloneEl(e), x: e.x + off, y: e.y + off })); mutate(t, L('붙여넣기', 'Paste'), (c) => { c.els.push(...n) }); return n.map((e) => e.id) }
const delEls = (t: EditTarget, ids: string[]) => mutate(t, L('요소 삭제', 'Delete'), (c) => { c.els = c.els.filter((e) => !ids.includes(e.id)) })
const align = (t: EditTarget, ids: string[], how: string) => mutate(t, L('정렬', 'Align'), (c) => {
  const s = c.els.filter((e) => ids.includes(e.id)); if (!s.length) return
  const b = s.length > 1 ? { x0: Math.min(...s.map((e) => e.x)), x1: Math.max(...s.map((e) => e.x + e.w)), y0: Math.min(...s.map((e) => e.y)), y1: Math.max(...s.map((e) => e.y + e.h)) } : { x0: 0, x1: SW, y0: 0, y1: SH }
  s.forEach((e) => { if (how === 'l') e.x = b.x0; if (how === 'c') e.x = Math.round((b.x0 + b.x1 - e.w) / 2); if (how === 'r') e.x = b.x1 - e.w; if (how === 't') e.y = b.y0; if (how === 'm') e.y = Math.round((b.y0 + b.y1 - e.h) / 2); if (how === 'b') e.y = b.y1 - e.h })
})
const elMenu = (t: EditTarget, ids: string[]): MenuItem[] => [
  { label: L('복사', 'Copy'), key: 'Mod+C', run: () => copyEls(t, ids) }, { label: L('붙여넣기', 'Paste'), key: 'Mod+V', disabled: !clip.length, run: () => { pasteEls(t) } }, { label: L('복제', 'Duplicate'), key: 'Mod+D', run: () => { copyEls(t, ids); pasteEls(t) } }, { sep: true },
  { label: L('맨 앞으로', 'Bring to Front'), run: () => order(t, ids, 'front') }, { label: L('앞으로', 'Bring Forward'), run: () => order(t, ids, 'up') }, { label: L('뒤로', 'Send Backward'), run: () => order(t, ids, 'down') }, { label: L('맨 뒤로', 'Send to Back'), run: () => order(t, ids, 'back') }, { sep: true },
  { label: L('정렬', 'Align'), sub: [['l', '왼쪽', 'Left'], ['c', '가로 가운데', 'Center'], ['r', '오른쪽', 'Right'], ['t', '위', 'Top'], ['m', '세로 가운데', 'Middle'], ['b', '아래', 'Bottom']].map(([k, a, b]) => ({ label: L(a, b), run: () => align(t, ids, k) })) },
  { label: L('화면 전체 크기로', 'Fill Slide'), run: () => mutate(t, L('크기', 'Size'), (c) => c.els.filter((e) => ids.includes(e.id)).forEach((e) => Object.assign(e, { x: 0, y: 0, w: SW, h: SH, rot: 0 }))) },
  { label: L('잠그기', 'Lock'), run: () => mutate(t, L('잠금', 'Lock'), (c) => c.els.filter((e) => ids.includes(e.id)).forEach((e) => { e.locked = true })) }, { sep: true }, { label: L('삭제', 'Delete'), key: 'Backspace', danger: true, run: () => delEls(t, ids) },
]

/* ───── 글자 서식 (편집기·텍스트 팝오버 공용) ───── */
export function TextControls({ ts, set, compact }: { ts: TextStyle; set: (p: Partial<TextStyle>) => void; compact?: boolean }) {
  const [fonts, setFonts] = useState<{ v: string; l: string; g?: string }[]>([{ v: ts.font, l: ts.font }])
  useEffect(() => { fontList().then(setFonts) }, [])
  const opts = fonts.some((f) => f.v === ts.font) ? fonts : [{ v: ts.font, l: ts.font }, ...fonts]
  return <>
    <div className="fg"><Sel title={L('글꼴', 'Font')} v={ts.font} set={(v) => set({ font: v })} opts={opts} style={{ flex: 1 }} /></div>
    <div className="fg"><Num title={L('글자 크기', 'Size')} v={ts.size} set={(v) => set({ size: v })} min={8} max={600} unit="pt" w={74} /><Sel title={L('굵기', 'Weight')} v={String(ts.weight)} set={(v) => set({ weight: Number(v) })} opts={[['300', '가늘게', 'Light'], ['400', '보통', 'Regular'], ['500', '중간', 'Medium'], ['600', '약간 굵게', 'Semibold'], ['700', '굵게', 'Bold'], ['800', '아주 굵게', 'Extrabold'], ['900', '검정', 'Black']].map(([v, a, b]) => ({ v, l: L(a, b) }))} style={{ flex: 1 }} /><Color v={ts.color} set={(v) => set({ color: v })} alpha title={L('글자 색', 'Text color')} /></div>
    <div className="fg"><Seg v={ts.align} set={(v) => set({ align: v })} opts={[{ v: 'left', l: <I.alL size={14} />, t: L('왼쪽', 'Left') }, { v: 'center', l: <I.alC size={14} />, t: L('가운데', 'Center') }, { v: 'right', l: <I.alR size={14} />, t: L('오른쪽', 'Right') }, { v: 'justify', l: <I.alJ size={14} />, t: L('양쪽', 'Justify') }]} /><Seg v={ts.valign} set={(v) => set({ valign: v })} opts={[{ v: 'top', l: <I.vT size={14} />, t: L('위', 'Top') }, { v: 'middle', l: <I.vM size={14} />, t: L('중간', 'Middle') }, { v: 'bottom', l: <I.vB size={14} />, t: L('아래', 'Bottom') }]} /></div>
    <div className="fg"><IB on={ts.weight >= 700} title={L('굵게', 'Bold')} onClick={() => set({ weight: ts.weight >= 700 ? 400 : 700 })}><b>B</b></IB><IB on={!!ts.italic} title={L('기울임', 'Italic')} onClick={() => set({ italic: !ts.italic })}><i style={{ fontFamily: 'Georgia,serif' }}>I</i></IB><IB on={!!ts.underline} title={L('밑줄', 'Underline')} onClick={() => set({ underline: !ts.underline })}><u>U</u></IB><IB on={!!ts.strike} title={L('취소선', 'Strike')} onClick={() => set({ strike: !ts.strike })}><s>S</s></IB><IB on={!!ts.caps} title={L('영문 대문자', 'All caps')} onClick={() => set({ caps: !ts.caps })}><span style={{ fontSize: 11 }}>AA</span></IB></div>
    <div className="fg"><span className="lb">{L('줄 간격', 'Line')}</span><Range title={L('줄 간격', 'Line height')} v={ts.line} set={(v) => set({ line: v })} min={0.8} max={2.6} step={0.05} /><Num v={ts.line} set={(v) => set({ line: v })} min={0.5} max={4} step={0.05} w={50} title={L('줄 간격 값', 'Line height value')} /></div>
    <div className="fg"><span className="lb">{L('자간', 'Spacing')}</span><Range title={L('자간', 'Letter spacing')} v={ts.spacing} set={(v) => set({ spacing: v })} min={-10} max={40} step={1} /><Num v={ts.spacing} set={(v) => set({ spacing: v })} min={-20} max={200} w={50} title={L('자간 값', 'Letter spacing value')} /></div>
    <div className="fg"><Check on={ts.shadow.on} set={(v) => set({ shadow: { ...ts.shadow, on: v } })}>{L('그림자', 'Shadow')}</Check>{ts.shadow.on && <><Color v={ts.shadow.color} set={(v) => set({ shadow: { ...ts.shadow, color: v } })} title={L('그림자 색', 'Shadow color')} /><Range title={L('흐림', 'Blur')} v={ts.shadow.blur} set={(v) => set({ shadow: { ...ts.shadow, blur: v } })} min={0} max={60} step={1} /><Range title={L('진하기', 'Opacity')} v={ts.shadow.opacity} set={(v) => set({ shadow: { ...ts.shadow, opacity: v } })} /></>}</div>
    <div className="fg"><Check on={ts.stroke > 0} set={(v) => set({ stroke: v ? 6 : 0 })}>{L('외곽선', 'Outline')}</Check>{ts.stroke > 0 && <><Color v={ts.strokeColor} set={(v) => set({ strokeColor: v })} title={L('외곽선 색', 'Outline color')} /><Range title={L('외곽선 두께', 'Outline width')} v={ts.stroke} set={(v) => set({ stroke: v })} min={1} max={30} step={1} /></>}</div>
    <div className="fg"><Check on={ts.bar} set={(v) => set({ bar: v })}>{L('글줄 배경 띠', 'Line background')}</Check>{ts.bar && <><Color v={ts.barColor} set={(v) => set({ barColor: v })} alpha title={L('띠 색', 'Bar color')} /><Range title={L('띠 여백', 'Bar padding')} v={ts.barPad} set={(v) => set({ barPad: v })} min={0} max={80} step={1} /></>}</div>
    {!compact && <div className="fg"><Check on={ts.shrink} set={(v) => set({ shrink: v })}>{L('상자를 넘치면 글자 자동 축소', 'Shrink text to fit')}</Check></div>}
  </>
}

function Inspector({ t, c, sel: sel0, setSel, editing, setEditing, change, range }: { t: EditTarget; c: Canvas; sel: string[]; setSel: (s: string[]) => void; editing: string | null; setEditing: (s: string | null) => void; change: (l: string, fn: (c: Canvas) => void, tag?: string) => void; range: [number, number] }) {
  const g = useGeneral()
  // 일반 모드에서는 아무것도 고르지 않아도 본문 글자를 바로 바꿀 수 있다
  const pick0 = c.els.filter((e) => sel0.includes(e.id)), main = g && !pick0.length ? c.els.find((e) => e.ts && !e.link && (e.role ?? 'main') === 'main') : undefined, sel = main ? [main.id] : sel0
  const s = c.els.filter((e) => sel.includes(e.id)), q = s[0], d = useDoc((x) => x.doc)
  const [tab, setTab] = useState<'text' | 'shape' | 'slide' | 'list'>('slide'), prev = useRef('')
  useEffect(() => { const k = q ? q.id : ''; if (k !== prev.current) { prev.current = k; if (q && (tab === 'slide' || (tab === 'text' && q.type !== 'text') || (tab === 'shape' && q.type === 'text'))) setTab(q.type === 'text' ? 'text' : 'shape'); if (!q && tab !== 'list') setTab('slide') } }, [q?.id])
  const all = (label: string, p: Partial<El>, tag?: string) => change(label, (o) => o.els.forEach((e) => { if (sel.includes(e.id)) Object.assign(e, p) }), tag ?? Object.keys(p).join() + sel.join())
  const setTs = (p: Partial<TextStyle>) => {
    const [a, b] = range
    // 글자 일부를 선택한 상태면 그 부분에만 적용한다
    if (editing && q && b > a && b - a < (q.text ?? '').length) {
      const m: Partial<Mark> = {}
      if (p.color !== undefined) m.color = p.color
      if (p.weight !== undefined) m.bold = p.weight >= 700
      if (p.italic !== undefined) m.italic = !q.marks?.some((x) => x.s <= a && x.e >= b && x.italic)
      if (p.underline !== undefined) m.underline = !q.marks?.some((x) => x.s <= a && x.e >= b && x.underline)
      if (p.size !== undefined) m.scale = p.size / q.ts!.size
      if (Object.keys(m).length) return change(L('부분 서식', 'Format selection'), (o) => { const e = o.els.find((x) => x.id === q.id); if (e) e.marks = addMark(e.marks, a, b, m) }, 'mark' + Object.keys(m).join() + a + b)
    }
    change(L('글자 서식', 'Text style'), (o) => o.els.forEach((e) => { if (sel.includes(e.id) && e.ts) Object.assign(e.ts, p) }), 'ts' + Object.keys(p).join() + sel.join())
  }
  const sl = t.type === 'slide' ? findSlide(d.presentations[t.presId], t.slideId)?.s : undefined
  const setS = (label: string, fn: (x: Slide) => void, tag?: string) => t.type === 'slide' && editSlides(label, t.presId, [t.slideId], fn, tag)
  const media = sl?.actions.find((a) => a.type === 'media'), mi = media?.type === 'media' ? d.media[media.mediaId] : undefined
  const isStage = t.type === 'stage'
  if (g) return <EasyPanel t={t} q={q} sel={sel} set={setTs} all={all} notes={sl ? sl.notes ?? '' : null} picked={!!pick0.length} />
  return <div className="insp"><div className="tabs">{([['shape', '모양', 'Shape'], ['text', '글자', 'Text'], ['slide', '슬라이드', 'Slide'], ['list', '요소', 'Items']] as const).map(([k, a, b]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{L(a, b)}</button>)}</div>
    <div className="bd">
      {(tab === 'shape' || tab === 'text') && !q && <p className="hint" style={{ textAlign: 'center', paddingTop: 30 }}>{L('캔버스에서 요소를 선택하세요.', 'Select an item on the canvas.')}</p>}
      {tab === 'text' && q && (q.type === 'text' && q.ts ? <><div className="sec">{editing && range[1] > range[0] && range[1] - range[0] < (q.text ?? '').length && <p className="hint" style={{ margin: '0 0 6px', color: '#8cc0ff' }}>{L('선택한 글자에만 색·굵기·크기가 적용됩니다.', 'Color, weight and size apply to the selection.')}</p>}<TextControls ts={q.ts} set={setTs} />{!!q.marks?.length && <div className="fg"><Btn className="sm" onClick={() => all(L('부분 서식 지우기', 'Clear formatting'), { marks: undefined })}>{L('부분 서식 지우기', 'Clear partial formatting')}</Btn></div>}</div>
        <div className="sec"><h5>{L('라이브 정보 연결', 'Linked Text')}</h5><div className="fg"><Sel title={L('연결', 'Link')} style={{ flex: 1 }} v={q.link?.type ?? 'none'} set={(v) => all(L('연결', 'Link'), { link: v === 'none' ? undefined : { type: v as LinkType, timerId: q.link?.timerId ?? d.timers[0]?.id } })} opts={[{ v: 'none', l: L('없음 (직접 입력)', 'None') }, ...[...LINKS, ...(isStage ? STAGE_LINKS : [])].map(([v, a, b]) => ({ v, l: L(a, b) }))]} /></div>
          {q.link?.type === 'timer' && <div className="fg"><Sel title={L('타이머', 'Timer')} style={{ flex: 1 }} v={q.link.timerId ?? ''} set={(v) => all(L('연결', 'Link'), { link: { ...q.link!, timerId: v } })} opts={d.timers.map((x) => ({ v: x.id, l: x.name }))} /></div>}
          {q.link?.type === 'clock' && <div className="fg"><Check on={!!q.link.seconds} set={(v) => all(L('연결', 'Link'), { link: { ...q.link!, seconds: v } })}>{L('초까지 표시', 'Show seconds')}</Check></div>}
          {(!q.link || q.link.type === 'none') && t.type !== 'stage' && t.type !== 'message' && <div className="fg"><span className="lb">{L('역할', 'Role')}</span><Sel title={L('역할', 'Role')} style={{ flex: 1 }} v={q.role ?? ''} set={(v) => all(L('역할', 'Role'), { role: (v || null) as El['role'] })} opts={[['main', '본문 자막', 'Main'], ['sub', '보조 자막', 'Secondary'], ['title', '제목', 'Title'], ['ref', '구절 표시', 'Reference'], ['', '없음', 'None']].map(([v, a, b]) => ({ v, l: L(a, b) }))} /></div>}</div></> : <p className="hint" style={{ textAlign: 'center', paddingTop: 30 }}>{L('글상자를 선택하세요.', 'Select a text box.')}</p>)}
      {tab === 'shape' && q && <>
        <div className="sec"><h5>{L('위치와 크기', 'Position & Size')}</h5><div className="g4">{([['x', 'X'], ['y', 'Y'], ['w', L('너비', 'W')], ['h', L('높이', 'H')], ['rot', L('회전', 'Rot')]] as const).map(([k, l]) => <span className="f" key={k}><i>{l}</i><Num title={l} v={q[k]} set={(v) => all(L('위치와 크기', 'Position & size'), { [k]: v })} min={k === 'w' || k === 'h' ? 4 : -9999} max={9999} w={84} unit={k === 'rot' ? '°' : undefined} /></span>)}</div>
          <div className="fg" style={{ marginTop: 10 }}>{([['l', 'vB', 90], ['c', 'vM', 90], ['r', 'vT', 90], ['t', 'vT', 0], ['m', 'vM', 0], ['b', 'vB', 0]] as const).map(([h, ic, r]) => { const Ic = I[ic]; return <IB key={h} title={L({ l: '왼쪽 맞춤', c: '가로 가운데', r: '오른쪽 맞춤', t: '위 맞춤', m: '세로 가운데', b: '아래 맞춤' }[h], 'Align ' + h)} onClick={() => align(t, sel, h)}><Ic size={16} style={{ transform: `rotate(${r}deg)` }} /></IB> })}</div></div>
        <div className="sec"><h5>{L('채우기', 'Fill')}</h5>{q.type !== 'image' && <div className="fg"><Seg v={q.fill} set={(v) => all(L('채우기', 'Fill'), { fill: v })} opts={[{ v: 'none', l: L('없음', 'None') }, { v: 'solid', l: L('단색', 'Solid') }, { v: 'gradient', l: L('그라데이션', 'Gradient') }]} /></div>}
          {q.fill !== 'none' && q.type !== 'image' && <div className="fg"><Color v={q.color} set={(v) => all(L('색', 'Color'), { color: v })} alpha title={L('채우기 색', 'Fill color')} />{q.fill === 'gradient' && <><Color v={q.color2} set={(v) => all(L('색', 'Color'), { color2: v })} alpha title={L('두 번째 색', 'Second color')} /><Num title={L('각도', 'Angle')} v={q.angle} set={(v) => all(L('각도', 'Angle'), { angle: v })} min={0} max={360} unit="°" /></>}</div>}
          {q.type === 'image' && <div className="fg"><Seg v={q.fit ?? 'contain'} set={(v) => all(L('맞춤', 'Fit'), { fit: v })} opts={[{ v: 'contain', l: L('전체 보기', 'Fit') }, { v: 'cover', l: L('꽉 채우기', 'Fill') }, { v: 'fill', l: L('늘이기', 'Stretch') }]} /></div>}</div>
        <div className="sec"><h5>{L('테두리와 효과', 'Border & Effects')}</h5><div className="fg"><span className="lb">{L('테두리', 'Border')}</span><Num title={L('테두리 두께', 'Border width')} v={q.border} set={(v) => all(L('테두리', 'Border'), { border: v })} min={0} max={80} w={58} /><Color v={q.borderColor} set={(v) => all(L('테두리', 'Border'), { borderColor: v })} title={L('테두리 색', 'Border color')} /></div>
          <div className="fg"><span className="lb">{L('모서리', 'Radius')}</span><Range title={L('모서리 둥글기', 'Radius')} v={q.radius} set={(v) => all(L('모서리', 'Radius'), { radius: v })} min={0} max={300} step={1} /><Num title={L('모서리 값', 'Radius value')} v={q.radius} set={(v) => all(L('모서리', 'Radius'), { radius: v })} min={0} max={999} w={50} /></div>
          <div className="fg"><span className="lb">{L('불투명도', 'Opacity')}</span><Range title={L('불투명도', 'Opacity')} v={q.opacity} set={(v) => all(L('불투명도', 'Opacity'), { opacity: v })} /><span className="lb">{Math.round(q.opacity * 100)}%</span></div><div className="fg"><Check on={!!q.boxShadow} set={(v) => all(L('상자 그림자', 'Box shadow'), { boxShadow: v })}>{L('상자 그림자', 'Box shadow')}</Check></div></div></>}
      {tab === 'slide' && <>
        {t.type !== 'prop' && t.type !== 'message' && <div className="sec"><h5>{L('배경색', 'Background')}</h5><div className="fg"><Check on={!!c.bg} set={(v) => change(L('배경색', 'Background'), (o) => { o.bg = v ? '#101418' : null })} disabled={isStage}>{L('배경색 사용', 'Use background')}</Check>{c.bg && <Color v={c.bg} set={(v) => change(L('배경색', 'Background'), (o) => { o.bg = v }, 'bg')} title={L('배경색', 'Background')} />}</div></div>}
        {sl && t.type === 'slide' && <><div className="sec"><h5>{L('배경 미디어', 'Background Media')}</h5>{mi ? <div className="fg"><div style={{ width: 84, aspectRatio: '16/9', borderRadius: 3, background: mi.kind === 'color' ? mi.src : `#000 url("${thumbUrl(mi)}") center/cover` }} /><span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mi.name}</span><IB title={L('빼기', 'Remove')} onClick={() => setS(L('미디어 제거', 'Remove media'), (x) => { x.actions = x.actions.filter((a) => a.type !== 'media') })}><I.x size={12} /></IB></div> : <p className="hint" style={{ margin: 0 }}>{L('아래 "동작 추가"에서 미디어를 고르거나 쇼 화면에서 끌어다 놓으세요.', 'Add via "Add action" or drag in Show mode.')}</p>}</div>
          <div className="sec"><h5>{L('동작', 'Actions')}<Btn className="sm" onClick={(e) => menuFrom(e, actionMenu(d, (a) => setS(L('동작 추가', 'Add action'), (x) => { if (a.type === 'media') x.actions = x.actions.filter((y) => y.type !== 'media'); x.actions.push(a) })))}>{L('동작 추가', 'Add action')}</Btn></h5>{sl.actions.filter((a) => a.type !== 'media').map((a) => <div key={a.id} className="fg"><span className="grow">{actionText(a, d)}</span><IB title={L('빼기', 'Remove')} onClick={() => setS(L('동작 제거', 'Remove action'), (x) => { x.actions = x.actions.filter((y) => y.id !== a.id) })}><I.x size={11} /></IB></div>)}</div>
          <div className="sec"><h5>{L('전환 효과', 'Transition')}</h5><div className="fg"><Sel title={L('전환 효과', 'Transition')} style={{ flex: 1 }} v={sl.transition?.type ?? ''} set={(v) => setS(L('전환 효과', 'Transition'), (x) => { x.transition = v ? { type: v as Transition['type'], ms: v === 'cut' ? 0 : x.transition?.ms || 500 } : null })} opts={[{ v: '', l: L('기본값', 'Default') }, ...TR.map(([v, a, b]) => ({ v, l: L(a, b) }))]} />{sl.transition && sl.transition.type !== 'cut' && <Num title={L('시간', 'Duration')} v={sl.transition.ms / 1000} set={(v) => setS(L('전환 효과', 'Transition'), (x) => { x.transition!.ms = v * 1000 }, 'trms')} min={0.1} max={10} step={0.1} unit={L('초', 's')} w={66} />}</div></div>
          <div className="sec"><h5>{L('메모 (스테이지에만 표시)', 'Notes (stage only)')}</h5><textarea className="ta" rows={5} value={sl.notes ?? ''} aria-label={L('메모', 'Notes')} onChange={(e) => { const v = e.target.value; setS(L('메모', 'Notes'), (x) => { x.notes = v || undefined }, 'notes') }} /></div></>}</>}
      {tab === 'list' && <div className="sec" style={{ border: 0 }}>{[...c.els].reverse().map((e) => <LayerRow key={e.id} e={e} on={sel.includes(e.id)} pick={(m) => setSel(m ? [...sel, e.id] : [e.id])} t={t} edit={() => { setSel([e.id]); if (e.type === 'text') setEditing(e.id) }} />)}{!c.els.length && <p className="hint">{L('요소가 없습니다.', 'No items.')}</p>}</div>}
    </div></div>
}
/** 일반 모드의 속성 패널: 탭으로 나누지 않고 고른 것에 맞는 것만 보여 준다 */
const SIZES = [32, 40, 48, 56, 64, 72, 80, 88, 96, 110, 130, 150, 180]
function EasyPanel({ t, q, sel, set, all, notes, picked }: { picked: boolean; t: EditTarget; q?: El; sel: string[]; set: (p: Partial<TextStyle>) => void; all: (label: string, p: Partial<El>, tag?: string) => void; notes: string | null }) {
  const [fonts, setFonts] = useState<{ v: string; l: string; g?: string }[]>([]), ts = q?.ts
  useEffect(() => { fontList().then(setFonts) }, [])
  const every = () => { if (t.type !== 'slide' || !ts) return; editPres(L('글자 모양 모두 적용', 'Apply style to all'), t.presId, (p) => p.groups.forEach((x) => x.slides.forEach((s) => s.els.forEach((e) => { if (e.ts && !e.link && (e.role ?? 'main') === (q!.role ?? 'main')) { e.ts = structuredClone(ts); Object.assign(e, { x: q!.x, y: q!.y, w: q!.w, h: q!.h }) } })))); toast(L('이 곡의 모든 슬라이드에 같은 글자 모양을 입혔습니다', 'Applied to every slide'), 'ok') }
  const tog = (on: boolean, label: string, f: () => void) => <Btn className={'sm' + (on ? ' tog' : '')} aria-pressed={on} onClick={f}>{label}</Btn>
  return <div className="insp easy" data-easy><div className="bd">
    {ts && <div className="sec"><h5>{L('글자', 'Text')}</h5><div className="fg"><Sel title={L('글꼴', 'Font')} v={ts.font} set={(v) => set({ font: v })} opts={fonts.some((f) => f.v === ts.font) ? fonts : [{ v: ts.font, l: ts.font }, ...fonts]} style={{ flex: 1 }} /></div>
      <div className="fg"><span className="lb grow">{L('크기', 'Size')}</span><Btn className="sm" title={L('글자 작게', 'Smaller')} onClick={() => set({ size: [...SIZES].reverse().find((x) => x < ts.size) ?? Math.max(8, ts.size - 4) })}>{L('작게', 'A−')}</Btn><Num title={L('글자 크기', 'Size')} v={ts.size} set={(v) => set({ size: v })} min={8} max={600} w={52} /><Btn className="sm" title={L('글자 크게', 'Larger')} onClick={() => set({ size: SIZES.find((x) => x > ts.size) ?? ts.size + 20 })}>{L('크게', 'A+')}</Btn></div>
      <div className="fg"><span className="lb grow">{L('색', 'Color')}</span><Color v={ts.color} set={(v) => set({ color: v })} title={L('글자 색', 'Text color')} /></div>
      <div className="fg">{tog(ts.weight >= 700, L('굵게', 'Bold'), () => set({ weight: ts.weight >= 700 ? 400 : 700 }))}{tog(!!ts.italic, L('기울임', 'Italic'), () => set({ italic: !ts.italic }))}{tog(!!ts.underline, L('밑줄', 'Underline'), () => set({ underline: !ts.underline }))}</div>
      <div className="fg">{tog(ts.shadow.on, L('그림자', 'Shadow'), () => set({ shadow: { ...ts.shadow, on: !ts.shadow.on } }))}{tog(ts.stroke > 0, L('외곽선', 'Outline'), () => set({ stroke: ts.stroke > 0 ? 0 : 6 }))}</div>
      <div className="fg" style={{ justifyContent: 'space-between' }}><Seg v={ts.align} set={(v) => set({ align: v })} opts={[{ v: 'left', l: <I.alL size={14} />, t: L('왼쪽', 'Left') }, { v: 'center', l: <I.alC size={14} />, t: L('가운데', 'Center') }, { v: 'right', l: <I.alR size={14} />, t: L('오른쪽', 'Right') }]} /><Seg v={ts.valign} set={(v) => set({ valign: v })} opts={[{ v: 'top', l: <I.vT size={14} />, t: L('위', 'Top') }, { v: 'middle', l: <I.vM size={14} />, t: L('중간', 'Middle') }, { v: 'bottom', l: <I.vB size={14} />, t: L('아래', 'Bottom') }]} /></div>
      {t.type === 'slide' && <Btn style={{ width: '100%', marginTop: 4 }} onClick={every}>{L('이 모양을 곡 전체에 적용', 'Apply to All Slides')}</Btn>}</div>}
    {q && !ts && <div className="sec"><h5>{q.type === 'image' ? L('그림', 'Image') : L('도형', 'Shape')}</h5>{q.type !== 'image' && <div className="fg"><span className="lb grow">{L('색', 'Color')}</span><Color v={q.color} set={(v) => all(L('색', 'Color'), { color: v, fill: 'solid' })} alpha title={L('채우기 색', 'Fill color')} /></div>}
      <div className="fg"><span className="lb">{L('진하기', 'Opacity')}</span><Range title={L('진하기', 'Opacity')} v={q.opacity} set={(v) => all(L('불투명도', 'Opacity'), { opacity: v })} /></div><div className="fg"><Btn className="sm" onClick={() => all(L('크기', 'Size'), { x: 0, y: 0, w: SW, h: SH, rot: 0 })}>{L('화면에 꽉 채우기', 'Fill Slide')}</Btn></div></div>}
    {q && picked && <div className="sec"><div className="fg"><Btn className="sm" onClick={() => order(t, sel, 'front')}>{L('맨 앞으로', 'To Front')}</Btn><Btn className="sm" onClick={() => order(t, sel, 'back')}>{L('맨 뒤로', 'To Back')}</Btn><span className="grow" /><Btn className="sm" danger onClick={() => delEls(t, sel)}>{L('삭제', 'Delete')}</Btn></div></div>}
    {t.type === 'slide' && <div className="sec"><h5>{L('배경', 'Background')}</h5><Btn style={{ width: '100%' }} onClick={(e) => openPopover('bg', e)}><I.media size={14} />{L('배경 바꾸기…', 'Change Background…')}</Btn></div>}
    {t.type === 'slide' && notes !== null && <div className="sec" style={{ border: 0 }}><h5>{L('메모 (화면에는 안 나옵니다)', 'Notes (operator only)')}</h5><textarea className="ta" rows={4} value={notes} aria-label={L('메모', 'Notes')} onChange={(e) => { const x = e.target.value; editSlides(L('메모', 'Notes'), t.presId, [t.slideId], (s) => { s.notes = x || undefined }, 'notes' + t.slideId) }} /></div>}
    {!picked && <p className="hint">{L('글상자를 더블클릭하면 바로 글자를 고칠 수 있습니다.', 'Double-click a text box to edit it.')}</p>}
  </div></div>
}
function LayerRow({ e, on, pick, t, edit: ed }: { e: El; on: boolean; pick: (m: boolean) => void; t: EditTarget; edit: () => void }) {
  const [dr, setDr] = useState(false), [ren, setRen] = useState(false)
  const put = (p: Partial<El>) => mutate(t, L('요소 설정', 'Item'), (c) => { Object.assign(c.els.find((x) => x.id === e.id)!, p) })
  return <div className={'lyr' + (on ? ' on' : '') + (dr ? ' dt' : '')} draggable={!ren} onClick={(x) => pick(x.shiftKey || x.metaKey || x.ctrlKey)} onDoubleClick={() => setRen(true)} onDragStart={(x) => startDrag(x, { kind: 'el', id: e.id }, e.name)} onDragOver={(x) => { if (curDrag()?.kind === 'el') { x.preventDefault(); setDr(true) } }} onDragLeave={() => setDr(false)}
    onDrop={(x) => { x.preventDefault(); setDr(false); const k = curDrag(); if (k?.kind === 'el' && k.id !== e.id) mutate(t, L('순서 변경', 'Reorder'), (c) => { const [m] = c.els.splice(c.els.findIndex((y) => y.id === k.id), 1); c.els.splice(c.els.findIndex((y) => y.id === e.id) + 1, 0, m) }) }}>
    {e.type === 'text' ? <I.T size={13} /> : e.type === 'image' ? <I.media size={14} /> : <I.rect size={14} />}<span className="n"><InlineEdit v={e.name + (e.type === 'text' && e.text && !ren ? ` — ${e.text.split('\n')[0].slice(0, 24)}` : '')} on={ren} done={(v) => { setRen(false); if (v) put({ name: v.split(' — ')[0] }) }} /></span>
    <IB title={e.hidden ? L('보이기', 'Show') : L('숨기기', 'Hide')} onClick={(x) => { x.stopPropagation(); put({ hidden: !e.hidden }) }}>{e.hidden ? <I.eyeOff size={14} /> : <I.eye size={14} />}</IB><IB on={!!e.locked} title={e.locked ? L('잠금 풀기', 'Unlock') : L('잠그기', 'Lock')} onClick={(x) => { x.stopPropagation(); put({ locked: !e.locked }) }}><I.lock size={12} style={{ opacity: e.locked ? 1 : 0.4 }} /></IB></div>
}

/* ───── 왼쪽 목록 ───── */
function List({ t }: { t: EditTarget }) {
  const d = useDoc((s) => s.doc), [drop, setDrop] = useState(''), W = 158, g = useGeneral()
  const cur = useRef<HTMLDivElement>(null)
  useEffect(() => { cur.current?.scrollIntoView({ block: 'nearest' }) }, [JSON.stringify(t)])
  if (t.type === 'slide') {
    const p = d.presentations[t.presId], go = (id: string) => setUI({ target: { type: 'slide', presId: p.id, slideId: id }, sel: [id] })
    const flat = flatten(p, null)
    return <div className="ed-l">{flat.map((f) => <div key={f.slide.id} ref={f.slide.id === t.slideId ? cur : undefined} className={'es' + (f.slide.id === t.slideId ? ' on' : '') + (drop === f.slide.id ? ' dt' : '')} onClick={() => go(f.slide.id)} draggable onDragStart={(e) => startDrag(e, { kind: 'slide', presId: p.id, ids: [f.slide.id] }, L('슬라이드', 'Slide'))} onDragOver={(e) => { if (curDrag()?.kind === 'slide') { e.preventDefault(); setDrop(f.slide.id) } }} onDragLeave={() => setDrop('')} onDrop={(e) => { e.preventDefault(); setDrop(''); const k = curDrag(); if (k?.kind === 'slide') moveSlides(p.id, k.ids, f.slide.id, half(e) === 1) }}
      onContextMenu={(e) => { go(f.slide.id); openMenu(e, [{ label: L('새 슬라이드', 'New Slide'), run: () => { const n = newSlide(p.id, f.slide.id); if (n) go(n) } }, ...(g ? [{ label: L('복사', 'Copy'), run: COMMANDS.copy }, { label: L('붙여넣기', 'Paste'), disabled: !clipboardSize(), run: COMMANDS.paste }, { label: f.slide.disabled ? L('숨기기 취소', 'Unhide') : L('슬라이드 숨기기', 'Hide Slide'), run: () => editSlides(L('슬라이드 숨기기', 'Hide slide'), p.id, [f.slide.id], (x) => { x.disabled = !x.disabled }) }] : []), { label: L('복제', 'Duplicate'), run: () => { const c = cloneSlide(f.slide); insertSlides(p.id, [c], f.slide.id); go(c.id) } }, { sep: true }, { label: L('삭제', 'Delete'), danger: true, disabled: flatten(p, null).length < 2, run: () => { const l = flatten(p, null), i = l.findIndex((x) => x.slide.id === f.slide.id), n = l[i + 1] ?? l[i - 1]; deleteSlides(p.id, [f.slide.id]); go(n.slide.id) } }]) }}>
      <div style={f.slide.disabled ? { opacity: 0.4 } : undefined}><Thumb slide={f.slide} w={W} bg={g ? mediaBefore(flat, f.pos) : undefined} /><div style={{ background: f.group.color, fontSize: 11, padding: '1px 5px', height: 17, color: '#fff', display: 'flex', gap: 5 }}><b>{f.pos + 1}</b>{f.first && f.group.name}</div></div></div>)}<div style={{ padding: '8px 12px' }}><Btn style={{ width: '100%' }} onClick={() => { const n = newSlide(p.id, t.slideId); if (n) go(n) }}><I.plus size={13} />{L('새 슬라이드', 'New Slide')}</Btn></div></div>
  }
  const rows: { id: string; name: string; c: Canvas; go: () => void; on: boolean; ren: (v: string) => void; del?: () => void }[] =
    t.type === 'theme' ? (d.themes.find((x) => x.id === t.themeId)?.slides ?? []).map((s) => ({ id: s.id, name: s.name, c: s, on: s.id === t.slideId, go: () => setUI({ target: { ...t, slideId: s.id } }), ren: (v) => edit(L('이름 변경', 'Rename'), (x) => { x.themes.find((y) => y.id === t.themeId)!.slides.find((y) => y.id === s.id)!.name = v }), del: () => edit(L('삭제', 'Delete'), (x) => { const h = x.themes.find((y) => y.id === t.themeId)!; if (h.slides.length > 1) h.slides = h.slides.filter((y) => y.id !== s.id) }) }))
      : t.type === 'prop' ? d.props.map((s) => ({ id: s.id, name: s.name, c: { els: s.els, bg: null }, on: s.id === t.propId, go: () => setUI({ target: { type: 'prop', propId: s.id } }), ren: (v) => edit(L('이름 변경', 'Rename'), (x) => { x.props.find((y) => y.id === s.id)!.name = v }) }))
        : t.type === 'stage' ? d.stageLayouts.map((s) => ({ id: s.id, name: s.name, c: s, on: s.id === t.layoutId, go: () => setUI({ target: { type: 'stage', layoutId: s.id } }), ren: (v) => edit(L('이름 변경', 'Rename'), (x) => { x.stageLayouts.find((y) => y.id === s.id)!.name = v }) })) : []
  return <div className="ed-l">{rows.map((r) => <div key={r.id} ref={r.on ? cur : undefined} className={'es' + (r.on ? ' on' : '')} onClick={r.go} onContextMenu={(e) => openMenu(e, [{ label: L('이름 변경…', 'Rename…'), run: () => openModal('prompt', { title: L('이름', 'Name'), value: r.name, run: r.ren }) }, ...(r.del ? [{ label: L('삭제', 'Delete'), danger: true, disabled: rows.length < 2, run: () => { const n = rows.find((x) => x.id !== r.id)!; n.go(); r.del!() } }] : [])])}><div><Scaled w={W} className={r.c.bg ? '' : 'ckb'}><SlideView slide={{ els: r.c.els, bg: r.c.bg ?? null }} /></Scaled></div><span style={{ fontSize: 12 }}>{r.name}</span></div>)}
    {t.type === 'theme' && <div style={{ padding: '8px 12px' }}><Btn style={{ width: '100%' }} onClick={() => { const id = uid('ts'), src = d.themes.find((x) => x.id === t.themeId)!.slides.find((x) => x.id === t.slideId)!; edit(L('새 모양', 'New layout'), (x) => { x.themes.find((y) => y.id === t.themeId)!.slides.push({ ...structuredClone(src), id, name: L('새 모양', 'New layout') }) }); setUI({ target: { ...t, slideId: id } }) }}><I.plus size={13} />{L('새 모양', 'New Layout')}</Btn></div>}</div>
}

export function Editor() {
  const t = useUI((s) => s.target), d = useDoc((s) => s.doc)
  const c = useMemo(() => (t ? read(d, t) : null), [d, t])
  const [sel, setSel] = useState<string[]>([]), [editing, setEditing] = useState<string | null>(null), [range, setRange] = useState<[number, number]>([0, 0]), [zoom, setZoom] = useState(1)
  const key = JSON.stringify(t)
  useEffect(() => { setSel([]); setEditing(null) }, [key])
  const g = useGeneral(), onList = useRef(false)
  useEffect(() => { if (!c) setMode('show') }, [!c])
  const change = useCallback((l: string, fn: (c: Canvas) => void, tag?: string) => { if (t) mutate(t, l, fn, tag) }, [key])
  useEffect(() => {
    if (!t) return
    const act = (id: string) => {
      if (id === 'copy' || id === 'cut') { if (!sel.length) return false; copyEls(t, sel); if (id === 'cut') { delEls(t, sel); setSel([]) } return true }
      if (id === 'paste') { if (!clip.length) return false; setSel(pasteEls(t)); return true }
      if (id === 'duplicate') { if (!sel.length) return false; copyEls(t, sel); setSel(pasteEls(t)); return true }
      if (id === 'selectAll') { setSel(read(doc(), t)?.els.filter((e) => !e.locked && !e.hidden).map((e) => e.id) ?? []); return true }
      return false
    }
    const f = (e: KeyboardEvent) => {
      const el0 = e.target as HTMLElement, typing = el0.tagName === 'INPUT' || el0.tagName === 'TEXTAREA' || el0.tagName === 'SELECT' || el0.isContentEditable
      if (e.key === 'Escape' && !ui().modal) { if (editing) setEditing(null); else if (sel.length) setSel([]); else done(t); return }
      if (typing || ui().modal) return
      const mod = e.metaKey || e.ctrlKey
      // 일반 모드: PPT처럼 왼쪽 목록에서 슬라이드를 고르고 옮기고 지운다
      if (general() && t.type === 'slide') {
        const p = doc().presentations[t.presId], l = p ? flatten(p, null) : [], i = l.findIndex((x) => x.slide.id === t.slideId), go = (x?: { slide: Slide }) => { if (x) setUI({ target: { ...t, slideId: x.slide.id }, sel: [x.slide.id] }) }
        const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key]
        if (dir && !mod && (onList.current || !sel.length || e.key.startsWith('Page'))) { e.preventDefault(); return go(l[i + dir]) }
        if (onList.current) {
          if (mod && ['KeyC', 'KeyX', 'KeyV', 'KeyD'].includes(e.code)) { e.preventDefault(); if (e.code === 'KeyC') COMMANDS.copy(); if (e.code === 'KeyV') COMMANDS.paste(); if (e.code === 'KeyD') COMMANDS.duplicate(); if (e.code === 'KeyX' && l.length > 1) { COMMANDS.copy(); go(l[i + 1] ?? l[i - 1]); deleteSlides(t.presId, [t.slideId]) } return }
          if (e.key === 'Enter') { e.preventDefault(); return addSlide() }
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (l.length > 1) { deleteSlides(t.presId, [t.slideId]); go(l[i + 1] ?? l[i - 1]) } return }
        }
      }
      if (mod) { const m: Record<string, string> = { KeyC: 'copy', KeyX: 'cut', KeyV: 'paste', KeyD: 'duplicate', KeyA: 'selectAll' }; if (m[e.code] && act(m[e.code])) e.preventDefault(); return }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) { e.preventDefault(); delEls(t, sel); setSel([]) }
      if (e.key === 'Enter' && sel.length === 1) { const q = read(doc(), t)?.els.find((x) => x.id === sel[0]); if (q?.type === 'text' && !q.link) { e.preventDefault(); setEditing(q.id) } }
      const n = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (n && sel.length) { e.preventDefault(); const k = e.shiftKey ? 20 : 2; change(L('이동', 'Nudge'), (o) => o.els.forEach((x) => { if (sel.includes(x.id)) { x.x += n[0] * k; x.y += n[1] * k } }), 'nudge') }
    }
    const g = (e: Event) => act((e as CustomEvent).detail)
    addEventListener('keydown', f); addEventListener('selah-edit', g)
    return () => { removeEventListener('keydown', f); removeEventListener('selah-edit', g) }
  }, [key, sel, editing])
  if (!t || !c) return null
  const add = (e: El, ed = false) => { change(L('요소 추가', 'Add item'), (o) => { o.els.push(e) }); setSel([e.id]); if (ed) setTimeout(() => setEditing(e.id)) }
  const sl = t.type === 'slide' ? findSlide(d.presentations[t.presId], t.slideId)?.s : undefined, ma = sl?.actions.find((a) => a.type === 'media'), m = ma?.type === 'media' ? d.media[ma.mediaId] : undefined
  const inh = g && !m && !c.bg && t.type === 'slide' ? (() => { const l = flatten(d.presentations[t.presId], null), i = mediaBefore(l, l.findIndex((x) => x.slide.id === t.slideId)); return i ? d.media[i] : undefined })() : undefined
  const bm = m ?? inh, bg = bm && !c.bg ? { background: bm.kind === 'color' ? bm.src : `#000 url("${thumbUrl(bm)}") center/cover` } : g && t.type === 'slide' && !c.bg ? { background: '#000' } : undefined
  const link = (ty: LinkType, n: string) => add(ty.endsWith('-slide') ? el({ type: 'text', name: n, x: 480, y: 270, w: 960, h: 540, text: '', role: null, ts: textStyle(), link: { type: ty } }) : textEl('', { size: ty === 'timer' ? 160 : 80 }, { name: n, x: 460, y: 400, w: 1000, h: 240, role: null, link: { type: ty, timerId: d.timers[0]?.id } }))
  const insp = <Inspector t={t} c={c} sel={sel} setSel={setSel} editing={editing} setEditing={setEditing} change={change} range={range} />
  return <div className="ed" data-editor onPointerDownCapture={(e) => { onList.current = !!(e.target as HTMLElement).closest('.ed-l') }}>{t.type !== 'message' && <List t={t} />}
    <div className="ed-c"><div className="ed-t">
      {t.type !== 'message' && <><Btn className="sm" onClick={() => add(textEl(L('글자를 입력하세요', 'Type here'), {}, { x: 360, y: 420, w: 1200, h: 240, role: t.type === 'slide' && c.els.some((e) => e.role === 'main') ? 'sub' : t.type === 'slide' || t.type === 'theme' ? 'main' : null }), true)}><I.T size={13} />{L('글상자', 'Text')}</Btn>
        <Btn className="sm" onClick={(e) => menuFrom(e, ([['rect', '사각형', 'Rectangle', 'rect'], ['ellipse', '원', 'Ellipse', 'circle'], ['triangle', '삼각형', 'Triangle', 'tri'], ['line', '선', 'Line', 'ln']] as const).map(([v, a, b, ic]) => { const Ic = I[ic]; return { label: L(a, b), icon: <Ic size={14} />, run: () => add(el({ type: 'shape', shape: v, name: L(a, b), x: 660, y: 340, w: 600, h: v === 'line' ? 20 : 400, border: v === 'line' ? 6 : 0, color: v === 'line' ? '#ffffff' : '#1f6feb' })) } }))}><I.rect size={13} />{L('도형', 'Shape')}</Btn>
        <Btn className="sm" onClick={async () => { const f = await chooseFiles('image/*'); const r = await importFiles(f); if (r.length) { addMedia(r); r.forEach((x) => add(imgEl(x.src, x.name, x.w, x.h))) } else if (f.length) toast(L('이미지를 읽지 못했습니다', 'Could not read image'), 'error') }}><I.media size={14} />{L('이미지', 'Image')}</Btn>
        {!g && <Btn className="sm" onClick={(e) => menuFrom(e, [...LINKS, ...(t.type === 'stage' ? STAGE_LINKS : [])].map(([v, a, b]) => ({ label: L(a, b), run: () => link(v, L(a, b)) })))}><I.timer size={14} />{L('라이브 정보', 'Live Info')}</Btn>}</>}
      <span className="ttl">{c.title}</span>
      <IB title={L('실행 취소', 'Undo')} onClick={undo}><I.undo size={16} /></IB><IB title={L('다시 실행', 'Redo')} onClick={redo}><I.redo size={16} /></IB><i className="vs" /><Range title={L('확대', 'Zoom')} v={zoom} set={setZoom} min={0.5} max={2.5} step={0.05} w={74} />
      {!g && t.type === 'slide' && <Btn className="sm" onClick={(e) => menuFrom(e, d.themes.map((h) => ({ label: h.name, sub: h.slides.map((x) => ({ label: x.name, run: () => applyThemeTo(t.presId, [t.slideId], h.id, x.id) })) })))}><I.theme size={13} />{L('테마', 'Theme')}</Btn>}
      <Btn className="sm" primary onClick={() => done(t)}>{L('완료', 'Done')}</Btn></div>
      <CanvasArea t={t} c={c} sel={sel} setSel={setSel} editing={editing} setEditing={setEditing} change={change} bgStyle={bg} onSel={(a, b) => setRange([a, b])} zoom={zoom} /></div>
    {insp}</div>
}
const done = (t: EditTarget) => { setUI({ mode: 'show', target: null }); if (t.type === 'theme') openModal('themes'); if (t.type === 'slide') setUI({ sel: [t.slideId] }) }
export { applyTheme, mkSlide, Row }
