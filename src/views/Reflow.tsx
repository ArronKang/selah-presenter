import { useEffect, useRef, useState } from 'react'
import { I } from '../ui/icons'
import { Btn, Num, menuFrom, useSize } from '../ui/base'
import { editPres, useDoc } from '../store/doc'
import { setUI, useUI } from '../store/ui'
import { setMode } from '../store/commands'
import { setGroup, setMainText } from '../store/ops'
import { findSlide, flatten } from '../model/flow'
import { cloneSlide, mainText } from '../model/make'
import type { Presentation, Slide } from '../model/types'
import { L } from '../lib/i18n'
import { Thumb } from '../ui/Thumb'
import { trigger, useLive } from '../store/live'
import { ink } from './SlideGrid'

/** 글로 보며 슬라이드를 나누고 합친다 */
export function Reflow() {
  const d = useDoc((s) => s.doc), pid = useUI((s) => s.presId), itemId = useUI((s) => s.itemId), p = d.presentations[pid ?? '']
  const live = useLive((s) => s.slide?.slideId), [cur, setCur] = useState(''), [per, setPer] = useState(d.settings.linesPerSlide), [ref, sz] = useSize<HTMLDivElement>()
  const focus = useRef<{ id: string; at: number } | null>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!p) setMode('show') }, [!p])
  useEffect(() => { const f = focus.current; if (!f) return; const t = box.current?.querySelector<HTMLTextAreaElement>(`[data-t="${f.id}"]`); if (t) { t.focus(); t.setSelectionRange(f.at, f.at); focus.current = null } })
  if (!p) return null
  const split = (s: Slide, at: number) => {
    const t = mainText(s), c = cloneSlide(s); c.actions = []; c.notes = undefined
    editPres(L('슬라이드 나누기', 'Split slide'), p.id, (x) => { const f = findSlide(x as Presentation, s.id)!; setMainText(f.s, t.slice(0, at).replace(/\n+$/, '')); setMainText(c, t.slice(at).replace(/^\n+/, '')); c.els.forEach((e) => { if (e.role === 'sub') e.text = '' }); x.groups[f.gi].slides.splice(f.si + 1, 0, c) })
    focus.current = { id: c.id, at: 0 }
  }
  const merge = (s: Slide) => {
    const l = p.groups.flatMap((g) => g.slides), i = l.findIndex((x) => x.id === s.id); if (i <= 0) return
    const a = l[i - 1], ta = mainText(a), tb = mainText(s)
    editPres(L('슬라이드 합치기', 'Merge slides'), p.id, (x) => {
      const f = findSlide(x as Presentation, a.id)!, g = findSlide(x as Presentation, s.id)!
      setMainText(f.s, [ta, tb].filter(Boolean).join('\n')); f.s.actions.push(...g.s.actions.filter((q) => q.type !== 'media' || !f.s.actions.some((z) => z.type === 'media')))
      x.groups[g.gi].slides.splice(g.si, 1)
      if (!x.groups[g.gi].slides.length) { const gone = x.groups[g.gi].id; x.groups.splice(g.gi, 1); x.arrangements.forEach((r) => { r.groupIds = r.groupIds.filter((q) => q !== gone) }) }
    })
    focus.current = { id: a.id, at: ta.length + (ta && tb ? 1 : 0) }
  }
  const refit = () => editPres(L('줄 수로 다시 나누기', 'Resplit'), p.id, (x) => {
    x.groups.forEach((g) => {
      const has = g.slides.filter((s) => mainText(s as Slide)); if (!has.length) return
      const lines = has.flatMap((s) => mainText(s as Slide).split('\n')).filter((l) => l.trim()), subs = has.flatMap((s) => (s.els.find((e) => e.role === 'sub')?.text ?? '').split('\n')).filter((l) => l.trim())
      const n = Math.max(1, Math.ceil(lines.length / per)), base = structuredClone(JSON.parse(JSON.stringify(has[0]))) as Slide, out: Slide[] = []
      let i = 0, j = 0
      for (let k = 0; k < n; k++) {
        const take = Math.ceil((lines.length - i) / (n - k)), tk = Math.ceil((subs.length - j) / (n - k))
        const s = (has[k] ? JSON.parse(JSON.stringify(has[k])) : { ...cloneSlide(base), actions: [], notes: undefined }) as Slide
        setMainText(s, lines.slice(i, i + take).join('\n')); const sb = s.els.find((e) => e.role === 'sub'); if (sb) sb.text = subs.slice(j, j + tk).join('\n')
        out.push(s); i += take; j += tk
      }
      g.slides = [...g.slides.filter((s) => !mainText(s as Slide)), ...out]
    })
  })
  const flat = flatten(p, null), w = Math.max(120, Math.floor((sz.w - 44 - 14 * (Math.max(1, Math.round(sz.w / 220)) - 1)) / Math.max(1, Math.round(sz.w / 220))))
  return <div className="main" data-reflow><div className="ed-t"><I.reflow size={16} /><b>{p.name}</b><span className="grow" />
    <span className="lb">{L('한 슬라이드에', 'Lines per slide')}</span><Num title={L('줄 수', 'Lines')} v={per} set={(v) => setPer(Math.round(v))} min={1} max={12} w={54} unit={L('줄', '')} /><Btn className="sm" onClick={refit}>{L('다시 나누기', 'Resplit')}</Btn><Btn className="sm" primary onClick={() => setMode('show')}>{L('완료', 'Done')}</Btn></div>
    <div className="rf"><div className="rf-t" ref={box}>{p.groups.map((g) => <div key={g.id}><div className="rf-g" style={{ background: g.color, color: ink(g.color) }}><button onClick={(e) => menuFrom(e, d.groups.map((x) => ({ label: x.name, color: x.color, checked: x.name === g.name, run: () => setGroup(p.id, g.slides.map((s) => s.id), x.name, x.color, x.key) })))} style={{ fontWeight: 700 }}>{g.name || L('그룹', 'Group')} ▾</button></div>
      {g.slides.map((s) => { const n = flat.findIndex((f) => f.slide.id === s.id) + 1, t = mainText(s); return <div key={s.id} className={'rf-s' + (cur === s.id ? ' on' : '')}><i>{n}</i><textarea data-t={s.id} rows={Math.max(1, t.split('\n').length)} value={t} aria-label={L(`${n}번 슬라이드 글자`, `Slide ${n} text`)} placeholder={L('(글자 없는 슬라이드)', '(no text)')} onFocus={() => { setCur(s.id); setUI({ sel: [s.id] }) }}
        onChange={(e) => { const v = e.target.value; const m = v.match(/^([\s\S]*?)\n\n\n?([\s\S]*)$/); if (m && m[1].trim()) { split({ ...s, els: s.els.map((x) => (x.role === 'main' || (!x.role && x.type === 'text') ? { ...x, text: m[1] + '\n' + m[2] } : x)) }, m[1].length + 1); return } editPres(L('글자 편집', 'Edit text'), p.id, (x) => setMainText(findSlide(x as Presentation, s.id)!.s, v), { tag: 'rf' + s.id }) }}
        onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; const a = e.currentTarget; if (e.key === 'Enter' && (e.altKey || e.ctrlKey || e.metaKey)) { e.preventDefault(); split(s, a.selectionStart) } if (e.key === 'Backspace' && a.selectionStart === 0 && a.selectionEnd === 0) { e.preventDefault(); merge(s) } }} /></div> })}</div>)}
      <p className="hint" style={{ padding: '12px 16px' }}>{L('빈 줄을 넣으면(엔터 두 번) 그 자리에서 슬라이드가 나뉩니다. 맨 앞에서 백스페이스를 누르면 앞 슬라이드와 합쳐집니다.', 'Leave a blank line to split. Press Backspace at the start to merge.')}</p></div>
      <div className="rf-p" ref={ref}><div className="gr" style={{ gridTemplateColumns: `repeat(auto-fill, ${w}px)` }}>{flat.map((f) => <div key={f.slide.id} className={'sl' + (live === f.slide.id ? ' live' : cur === f.slide.id ? ' sel' : '')} style={{ width: w + 8 }} onClick={() => { setCur(f.slide.id); trigger(p.id, f.slide.id, { itemId, arrangementId: null, pos: f.pos }) }}><div className="pic"><Thumb slide={f.slide} w={w} /></div><div className="lbl" style={{ background: f.group.color, color: ink(f.group.color) }}><b>{f.pos + 1}</b><span className="g">{f.first ? f.group.name : ''}</span></div></div>)}</div></div></div></div>
}
