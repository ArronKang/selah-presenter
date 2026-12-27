import { memo, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from 'react'
import { I, PlIcon } from '../ui/icons'
import { Empty, IB, Num, Range, curDrag, half, menuFrom, openMenu, openPopover, startDrag, useSize, type MenuItem, InlineEdit } from '../ui/base'
import { doc, edit, editPres, useDoc } from '../store/doc'
import { openModal, setUI, ui, useUI, layerName } from '../store/ui'
import { trigger, triggerMedia, useLive } from '../store/live'
import { COMMANDS, clipboardSize, importAny, setMode } from '../store/commands'
import { addAction, applyThemeTo, deleteSlides, editSlides, HEADER_COLORS, insertSlides, moveSlides, newSlide, setGroup, setMainText } from '../store/ops'
import { flatten, type FlatSlide, mediaBefore } from '../model/flow'
import { cloneSlide, mainText, slideText, uid } from '../model/make'
import type { Action, Doc, ID, Presentation, Slide, Transition } from '../model/types'
import { LAYERS } from '../model/types'
import { carryBg, general, useGeneral } from '../store/mode'
import { L } from '../lib/i18n'
import { hms, ms } from '../lib/time'
import { Thumb, thumbUrl } from '../ui/Thumb'

export const ink = (hex: string) => { const n = parseInt(hex.replace('#', ''), 16); return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 165 ? '#111' : '#fff' }
export const actionText = (a: Action, d: Doc): string => {
  switch (a.type) {
    case 'media': return L('미디어: ', 'Media: ') + (d.media[a.mediaId]?.name ?? '?')
    case 'audio': return L('오디오: ', 'Audio: ') + (d.media[a.mediaId]?.name ?? '?')
    case 'timer': return L('타이머: ', 'Timer: ') + (d.timers.find((t) => t.id === a.timerId)?.name ?? '?') + ' ' + ({ start: L('시작', 'start'), stop: L('정지', 'stop'), reset: L('초기화', 'reset'), restart: L('처음부터 시작', 'restart') })[a.op]
    case 'message': return L('메시지: ', 'Message: ') + (d.messages.find((t) => t.id === a.messageId)?.name ?? '?') + (a.op === 'show' ? '' : L(' 숨김', ' hide'))
    case 'prop': return L('소품: ', 'Prop: ') + (d.props.find((t) => t.id === a.propId)?.name ?? '?') + (a.op === 'show' ? '' : L(' 숨김', ' hide'))
    case 'clear': return L('지우기: ', 'Clear: ') + (a.layer === 'all' ? L('전체', 'All') : L(...layerName[a.layer]))
    case 'macro': return L('매크로: ', 'Macro: ') + (d.macros.find((t) => t.id === a.macroId)?.name ?? '?')
    case 'look': return L('룩: ', 'Look: ') + (d.looks.find((t) => t.id === a.lookId)?.name ?? '?')
    case 'stage': return L('스테이지: ', 'Stage: ') + (d.stageLayouts.find((t) => t.id === a.layoutId)?.name ?? '?')
  }
}
type NA = Action extends infer A ? (A extends Action ? Omit<A, 'id'> : never) : never
export function actionMenu(d: Doc, add: (a: Action) => void): MenuItem[] {
  const A = (a: NA) => () => add({ ...a, id: uid('a') } as Action)
  const none: MenuItem[] = [{ label: L('항목 없음', 'None'), disabled: true }]
  const or = (x: MenuItem[]) => (x.length ? x : none)
  return [
    { label: L('미디어', 'Media'), icon: <I.media size={14} />, sub: or(d.mediaPlaylists.map((p) => ({ label: p.name, sub: or(p.mediaIds.filter((i) => d.media[i]).map((i) => ({ label: d.media[i].name, run: A({ type: 'media', mediaId: i }) }))) }))) },
    { label: L('오디오', 'Audio'), icon: <I.note size={14} />, sub: or(d.audioPlaylists.flatMap((p) => p.mediaIds).filter((i) => d.media[i]).map((i) => ({ label: d.media[i].name, run: A({ type: 'audio', mediaId: i }) }))) },
    { label: L('타이머', 'Timer'), icon: <I.timer size={14} />, sub: or(d.timers.map((t) => ({ label: t.name, sub: [{ label: L('처음부터 시작', 'Restart'), run: A({ type: 'timer', timerId: t.id, op: 'restart' }) }, { label: L('시작', 'Start'), run: A({ type: 'timer', timerId: t.id, op: 'start' }) }, { label: L('정지', 'Stop'), run: A({ type: 'timer', timerId: t.id, op: 'stop' }) }, { label: L('초기화', 'Reset'), run: A({ type: 'timer', timerId: t.id, op: 'reset' }) }] }))) },
    { label: L('메시지', 'Message'), icon: <I.plane size={14} />, sub: or(d.messages.map((t) => ({ label: t.name, run: A({ type: 'message', messageId: t.id, op: 'show' }) }))) },
    { label: L('소품', 'Prop'), icon: <I.layers size={14} />, sub: or(d.props.map((t) => ({ label: t.name, sub: [{ label: L('보이기', 'Show'), run: A({ type: 'prop', propId: t.id, op: 'show' }) }, { label: L('숨기기', 'Hide'), run: A({ type: 'prop', propId: t.id, op: 'hide' }) }] }))) },
    { label: L('지우기', 'Clear'), icon: <I.x size={14} />, sub: [{ label: L('전체', 'All'), run: A({ type: 'clear', layer: 'all' }) }, ...LAYERS.map((l) => ({ label: L(...layerName[l]), run: A({ type: 'clear', layer: l }) }))] },
    { label: L('매크로', 'Macro'), icon: <I.macro size={14} />, sub: or(d.macros.map((t) => ({ label: t.name, color: t.color, run: A({ type: 'macro', macroId: t.id }) }))) },
    { label: L('룩', 'Look'), icon: <I.look size={14} />, sub: d.looks.map((t) => ({ label: t.name, run: A({ type: 'look', lookId: t.id }) })) },
    { label: L('스테이지 레이아웃', 'Stage Layout'), icon: <I.stage size={14} />, sub: d.stageLayouts.map((t) => ({ label: t.name, run: A({ type: 'stage', layoutId: t.id }) })) },
  ]
}
export const TR: [Transition['type'], string, string][] = [['cut', '컷', 'Cut'], ['dissolve', '디졸브', 'Dissolve'], ['black', '검정으로 페이드', 'Fade Through Black'], ['push-left', '왼쪽으로 밀기', 'Push Left'], ['push-right', '오른쪽으로 밀기', 'Push Right'], ['push-up', '위로 밀기', 'Push Up'], ['push-down', '아래로 밀기', 'Push Down'], ['wipe', '닦아내기', 'Wipe'], ['zoom', '확대', 'Zoom'], ['blur', '흐림', 'Blur']]

function slideMenu(p: Presentation, f: FlatSlide, ids: ID[]): MenuItem[] {
  const d = doc(), s = f.slide, one = ids.length === 1
  const tr = (t: Transition | null) => editSlides(L('전환 효과', 'Transition'), p.id, ids, (x) => { x.transition = t })
  if (general()) return [
    { label: L('편집', 'Edit'), run: () => { setUI({ presId: p.id, sel: ids }); setMode('edit') } }, { label: L('여기서 글자 고치기', 'Quick Edit'), disabled: !one, run: () => setUI({ editing: s.id }) }, { sep: true },
    { label: L('복사', 'Copy'), key: 'Mod+C', run: COMMANDS.copy }, { label: L('붙여넣기', 'Paste'), key: 'Mod+V', disabled: !clipboardSize(), run: COMMANDS.paste }, { label: L('복제', 'Duplicate'), key: 'Mod+D', run: COMMANDS.duplicate }, { sep: true },
    { label: s.disabled ? L('숨기기 취소', 'Unhide') : L('슬라이드 숨기기', 'Hide Slide'), run: () => editSlides(L('슬라이드 숨기기', 'Hide slide'), p.id, ids, (x) => { x.disabled = !s.disabled }) }, { label: L('삭제', 'Delete'), key: 'Backspace', danger: true, run: () => deleteSlides(p.id, ids) },
  ]
  return [
    { label: L('편집', 'Edit'), run: () => { setUI({ presId: p.id, sel: ids }); setMode('edit') } }, { label: L('빠른 편집', 'Quick Edit'), key: 'Enter', disabled: !one, run: () => setUI({ editing: s.id }) }, { sep: true },
    { label: L('그룹', 'Group'), sub: d.groups.map((g) => ({ label: g.name, color: g.color, key: g.key, checked: f.group.name === g.name, run: () => setGroup(p.id, ids, g.name, g.color, g.key) })) },
    { label: L('라벨', 'Label'), sub: [{ label: L('없음', 'None'), checked: !s.label, run: () => editSlides(L('라벨', 'Label'), p.id, ids, (x) => { x.label = null }) }, ...d.labels.map((l) => ({ label: l.name, color: l.color, checked: s.label?.name === l.name, run: () => editSlides(L('라벨', 'Label'), p.id, ids, (x) => { x.label = { name: l.name, color: l.color } }) }))] },
    { label: L('테마', 'Theme'), sub: d.themes.map((t) => ({ label: t.name, sub: t.slides.map((x) => ({ label: x.name, run: () => applyThemeTo(p.id, ids, t.id, x.id) })) })) },
    { label: L('전환 효과', 'Transition'), sub: [{ label: L('기본값 사용', 'Use Default'), checked: !s.transition, run: () => tr(null) }, ...TR.map(([v, k, e]) => ({ label: L(k, e), checked: s.transition?.type === v, run: () => tr({ type: v, ms: v === 'cut' ? 0 : s.transition?.ms || 500 }) }))] },
    { sep: true },
    { label: L('동작 추가', 'Add Action'), sub: actionMenu(d, (a) => addAction(p.id, ids, a)) },
    { label: L('동작 제거', 'Remove Action'), disabled: !s.actions.length, sub: s.actions.map((a) => ({ label: actionText(a, d), run: () => editSlides(L('동작 제거', 'Remove action'), p.id, [s.id], (x) => { x.actions = x.actions.filter((y) => y.id !== a.id) }) })) },
    { label: L('메모…', 'Notes…'), disabled: !one, run: () => openModal('notes', { presId: p.id, slideId: s.id }) }, { sep: true },
    { label: L('잘라내기', 'Cut'), key: 'Mod+X', run: COMMANDS.cut }, { label: L('복사', 'Copy'), key: 'Mod+C', run: COMMANDS.copy }, { label: L('붙여넣기', 'Paste'), key: 'Mod+V', disabled: !clipboardSize(), run: COMMANDS.paste }, { label: L('복제', 'Duplicate'), key: 'Mod+D', run: COMMANDS.duplicate },
    { label: L('새 슬라이드', 'New Slide'), run: () => newSlide(p.id, s.id) }, { sep: true },
    { label: s.disabled ? L('다시 사용', 'Enable') : L('건너뛰기', 'Disable'), run: () => editSlides(L('건너뛰기', 'Disable'), p.id, ids, (x) => { x.disabled = !s.disabled }) }, { label: L('삭제', 'Delete'), key: 'Backspace', danger: true, run: () => deleteSlides(p.id, ids) },
  ]
}
function QuickEdit({ p, s }: { p: Presentation; s: Slide }) {
  const cancel = useRef(false)
  return <div className="qe" onClick={(e) => e.stopPropagation()}><textarea autoFocus defaultValue={mainText(s)} aria-label={L('빠른 편집', 'Quick edit')} onFocus={(e) => e.target.select()} onKeyDown={(e) => { e.stopPropagation(); if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') { cancel.current = true; e.currentTarget.blur() } if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.blur() }}
    onBlur={(e) => { const v = e.target.value; setUI({ editing: null }); if (!cancel.current && v !== mainText(s)) editSlides(L('빠른 편집', 'Quick edit'), p.id, [s.id], (x) => setMainText(x, v)) }} /></div>
}

function click(e: MouseEvent, p: Presentation, f: FlatSlide, itemId: ID | null, aid: ID | null) {
  const u = ui()
  if (e.metaKey || e.ctrlKey) return setUI({ presId: p.id, itemId, anchor: f.slide.id, sel: u.presId === p.id ? (u.sel.includes(f.slide.id) ? u.sel.filter((x) => x !== f.slide.id) : [...u.sel, f.slide.id]) : [f.slide.id] })
  if (e.shiftKey && u.presId === p.id && u.anchor) {
    const l = flatten(p, aid), a = l.findIndex((x) => x.slide.id === u.anchor), b = f.pos
    if (a >= 0) return setUI({ sel: [...new Set(l.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.slide.id))] })
  }
  if (general()) carryBg(p, f.pos, aid)
  trigger(p.id, f.slide.id, { itemId, pos: f.pos, arrangementId: aid })
}
const Badges = ({ s }: { s: Slide }) => {
  const ic = { media: <I.media size={14} />, audio: <I.note size={13} />, timer: <I.timer size={14} />, message: <I.plane size={13} />, prop: <I.layers size={14} />, clear: <I.x size={12} />, macro: <I.macro size={14} />, look: <I.look size={14} />, stage: <I.stage size={13} /> }
  const d = doc()
  return <div className="acts">{s.actions.map((a) => <span key={a.id} title={actionText(a, d)}>{ic[a.type]}</span>)}{s.notes && <span title={s.notes}><I.clip size={13} /></span>}</div>
}
const Cell = memo(function Cell({ p, f, w, live, sel, itemId, aid, ed, bg }: { bg?: ID | null; p: Presentation; f: FlatSlide; w: number; live: boolean; sel: boolean; itemId: ID | null; aid: ID | null; ed: boolean }) {
  const s = f.slide
  const ma = s.actions.find((a) => a.type === 'media')
  const m = useDoc((x) => (ma?.type === 'media' ? x.doc.media[ma.mediaId] : undefined))
  const [drop, setDrop] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (live) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [live])
  const over = (e: DragEvent) => { const k = curDrag(); if (k?.kind === 'slide' && k.presId === p.id && !aid) { e.preventDefault(); setDrop(half(e, 'x') ? ' dr' : ' dl') } else if (k?.kind === 'slide' && k.presId !== p.id) { e.preventDefault(); setDrop(' dr') } else if (k?.kind === 'media') { e.preventDefault(); setDrop(' md') } }
  return (
    <div ref={ref} className={'sl' + (live ? ' live' : sel ? ' sel' : '') + (s.disabled ? ' dis' : '') + drop} data-slide={s.id} role="button" aria-label={`${f.pos + 1} ${f.group.name} ${mainText(s)}`} style={{ width: w + 8 }}
      onClick={(e) => click(e, p, f, itemId, aid)} onDoubleClick={() => setUI({ editing: s.id })}
      onContextMenu={(e) => { const u = ui(), ids = u.presId === p.id && u.sel.includes(s.id) ? u.sel : [s.id]; setUI({ presId: p.id, itemId, sel: ids, anchor: s.id }); openMenu(e, slideMenu(p, f, ids)) }}
      draggable={!ed} onDragStart={(e) => { const u = ui(), ids = u.presId === p.id && u.sel.includes(s.id) ? u.sel : [s.id]; startDrag(e, { kind: 'slide', presId: p.id, ids }, L(`슬라이드 ${ids.length}장`, `${ids.length} slide(s)`)) }}
      onDragOver={over} onDragLeave={() => setDrop('')}
      onDrop={(e) => { const k = curDrag(); setDrop(''); if (!k) return; e.preventDefault(); e.stopPropagation(); if (k.kind === 'media') { const md = doc().media[k.ids[0]]; addAction(p.id, [s.id], md.kind === 'audio' ? { id: '', type: 'audio', mediaId: md.id } : { id: '', type: 'media', mediaId: md.id }) } if (k.kind === 'slide') { if (k.presId === p.id) moveSlides(p.id, k.ids, s.id, half(e, 'x') === 1); else { const o = doc().presentations[k.presId]; if (o) insertSlides(p.id, flatten(o, null).filter((x) => k.ids.includes(x.slide.id)).map((x) => cloneSlide(x.slide)), s.id) } } }}>
      <div className="pic"><Thumb slide={s} w={w} bg={bg} />
        {f.first && f.group.key && <span className="kb">{f.group.key}</span>}<Badges s={s} />{m?.duration ? <span className="dur">{hms(m.duration, false)}.00</span> : null}{ed && <QuickEdit p={p} s={s} />}</div>
      <div className="lbl" style={{ background: f.group.color, color: ink(f.group.color) }}><b>{f.pos + 1}</b><span className="g">{f.first ? f.group.name : ''}</span>{s.label ? <span className="lb" style={{ background: s.label.color }}>{s.label.name}</span> : m && w > 150 ? <span className="m">{m.name}</span> : null}</div>
    </div>
  )
})

function Arranger({ p, aid, setAid }: { p: Presentation; aid: ID | null; setAid: (id: ID | null) => void }) {
  const a = p.arrangements.find((x) => x.id === aid), [drop, setDrop] = useState(-1)
  const put = (fn: (g: ID[]) => void) => editPres(L('배열 변경', 'Edit arrangement'), p.id, (x) => { const t = x.arrangements.find((y) => y.id === aid); if (t) fn(t.groupIds) })
  const make = () => { const id = uid('ar'); editPres(L('새 배열', 'New arrangement'), p.id, (x) => { x.arrangements.push({ id, name: L(`배열 ${x.arrangements.length + 1}`, `Arrangement ${x.arrangements.length + 1}`), groupIds: a ? [...a.groupIds] : x.groups.map((g) => g.id) }) }); setAid(id) }
  return <div className="arrb">
    <button className="btn sm" onClick={(e) => menuFrom(e, [{ label: L('전체 순서', 'Master'), checked: !a, run: () => setAid(null) }, ...p.arrangements.map((x) => ({ label: x.name, checked: x.id === aid, run: () => setAid(x.id) })), { sep: true }, { label: L('새 배열 만들기', 'New Arrangement'), run: make }, { label: L('이름 변경…', 'Rename…'), disabled: !a, run: () => openModal('prompt', { title: L('배열 이름', 'Arrangement name'), value: a!.name, run: (v: string) => editPres(L('이름 변경', 'Rename'), p.id, (x) => { x.arrangements.find((y) => y.id === aid)!.name = v }) }) }, { label: L('이 배열 삭제', 'Delete Arrangement'), danger: true, disabled: !a, run: () => { editPres(L('배열 삭제', 'Delete arrangement'), p.id, (x) => { x.arrangements = x.arrangements.filter((y) => y.id !== aid); if (x.arrangementId === aid) x.arrangementId = null }); setAid(null) } }])}>{a?.name ?? L('전체 순서', 'Master')} <I.down size={10} /></button>
    {(a ? a.groupIds : p.groups.map((g) => g.id)).map((id, i) => { const g = p.groups.find((x) => x.id === id); return g && <span key={i} className={'tok' + (drop === i ? ' d' : '')} style={{ background: g.color, color: ink(g.color) }} draggable={!!a} onDragStart={(e) => startDrag(e, { kind: 'group', id, index: i }, g.name)} onDragOver={(e) => { if (curDrag()?.kind === 'group') { e.preventDefault(); setDrop(i) } }} onDragLeave={() => setDrop(-1)}
      onDrop={(e) => { e.preventDefault(); setDrop(-1); const k = curDrag(); if (k?.kind === 'group') put((l) => { if (k.index !== undefined) { l.splice(k.index, 1); l.splice(k.index < i ? i - 1 : i, 0, k.id) } else l.splice(i, 0, k.id) }) }}>{g.name}{a && <button className="ib" aria-label={L('빼기', 'Remove')} onClick={() => put((l) => { l.splice(i, 1) })}><I.x size={9} /></button>}</span> })}
    {a ? <button className="ib" title={L('그룹 추가', 'Add group')} onClick={(e) => menuFrom(e, p.groups.map((g) => ({ label: g.name, color: g.color, run: () => put((l) => { l.push(g.id) }) })))}><I.plus size={14} /></button> : <button className="btn sm" onClick={make}>{L('배열 만들기', 'New arrangement')}</button>}
  </div>
}

function Block({ p, itemId, aid, w, cur }: { p: Presentation; itemId: ID | null; aid: ID | null; w: number; cur: boolean }) {
  const view = useUI((s) => s.view), sel = useUI((s) => (s.presId === p.id && (s.itemId === itemId) ? s.sel : null)), editing = useUI((s) => s.editing)
  const lv = useLive((s) => { const r = s.slide?.presId === p.id && s.slide.itemId === itemId ? s.slide : s.ann?.presId === p.id && s.ann.itemId === itemId ? s.ann : null; return r ? r.pos + '|' + r.slideId : '' })
  const [arr, setArr] = useState(false), g = useGeneral()
  const dest = useDoc((s) => { const it = itemId ? s.doc.playlists.flatMap((x) => x.items).find((i) => i.id === itemId) : null; return (it?.type === 'pres' && it.dest) || p.dest })
  const flat = flatten(p, aid), ref = useRef<HTMLDivElement>(null)
  const st = useUI((s) => s.scrollTo)
  useEffect(() => { if (st && st.presId === p.id && st.itemId === itemId && Date.now() - st.n < 800) ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [st])
  const setAid = (id: ID | null) => (itemId ? edit(L('배열', 'Arrangement'), (d) => { for (const pl of d.playlists) for (const i of pl.items) if (i.id === itemId && i.type === 'pres') i.arrangementId = id }) : editPres(L('배열', 'Arrangement'), p.id, (x) => { x.arrangementId = id }))
  const setDest = (v: 'slide' | 'announcements') => (itemId ? edit(L('송출 레이어', 'Destination'), (d) => { for (const pl of d.playlists) for (const i of pl.items) if (i.id === itemId && i.type === 'pres') i.dest = v }) : editPres(L('송출 레이어', 'Destination'), p.id, (x) => { x.dest = v }))
  const isLive = (f: FlatSlide) => lv === f.pos + '|' + f.slide.id
  return (
    <section ref={ref} data-pres={p.id}>
      <div className={'ph' + (cur ? ' cur' : '')} onClick={() => setUI({ presId: p.id, itemId, sel: [] })}>
        <I.logo size={17} /><b>{p.name}</b>{p.auto.on && <span className="sub">{hms(flat.length * p.auto.sec, false)}</span>}{aid && <span className="sub">{p.arrangements.find((a) => a.id === aid)?.name}</span>}{dest === 'announcements' && <span className="sub">{L('공지 레이어', 'Announcements')}</span>}
        <span className="sp" />
        {(!g || p.auto.on) && <><button className={'pb' + (p.auto.on ? ' on' : '')} title={L('자동 넘김', 'Auto advance')} onClick={(e) => { e.stopPropagation(); openPopover('auto', e, { id: p.id }) }}>{p.auto.on && `${p.auto.sec.toFixed(1)}s`}<I.auto size={19} /></button></>}
        {!g && <><i className="vs" />
        <button className="pb" title={L('곡 정보와 메모', 'Song info')} onClick={(e) => { e.stopPropagation(); openModal('presInfo', { id: p.id }) }}><I.clip size={16} /></button>
        <button className={'pb' + (arr ? ' on' : '')} title={L('배열', 'Arrangement')} onClick={(e) => { e.stopPropagation(); setArr(!arr) }}><I.arrange size={19} /></button>
        <button className="pb" title={L('리플로우로 열기', 'Open in Reflow')} onClick={(e) => { e.stopPropagation(); setUI({ presId: p.id, itemId }); setMode('reflow') }}><I.cols size={19} /></button><i className="vs" />
        <button className={'pb' + (dest === 'announcements' ? ' on' : '')} title={L('송출 레이어', 'Destination')} onClick={(e) => menuFrom(e, [{ label: L('슬라이드 레이어', 'Presentation'), checked: dest === 'slide', run: () => setDest('slide') }, { label: L('공지 레이어', 'Announcements'), checked: dest === 'announcements', run: () => setDest('announcements') }])}><I.target size={16} /></button>
        <button className={'pb' + (p.transition ? ' on' : '')} title={L('전환 효과', 'Transition')} onClick={(e) => menuFrom(e, [{ label: L('기본값 사용', 'Use Default'), checked: !p.transition, run: () => editPres(L('전환 효과', 'Transition'), p.id, (x) => { x.transition = null }) }, ...TR.map(([v, k, en]) => ({ label: L(k, en), checked: p.transition?.type === v, run: () => editPres(L('전환 효과', 'Transition'), p.id, (x) => { x.transition = { type: v, ms: v === 'cut' ? 0 : 500 } }) }))])}><I.trans size={17} /></button></>}
        {g && <button className="btn sm" onClick={(e) => { e.stopPropagation(); setUI({ presId: p.id, itemId, sel: [] }); setMode('edit') }}><I.edit size={13} />{L('편집', 'Edit')}</button>}
      </div>
      {arr && <Arranger p={p} aid={aid} setAid={setAid} />}
      {!flat.length ? <div style={{ padding: 22, color: '#999', display: 'flex', gap: 12, alignItems: 'center' }}>{L('슬라이드가 없습니다', 'No slides')}<button className="btn sm" onClick={() => newSlide(p.id)}>{L('새 슬라이드', 'New slide')}</button></div> :
        view === 'grid' ? <div className="gr" style={{ gridTemplateColumns: `repeat(auto-fill, ${w}px)`, contentVisibility: 'auto', containIntrinsicSize: `auto ${Math.ceil(flat.length / 5) * (w * 0.5625 + 40)}px` } as any}>{flat.map((f) => <Cell key={f.pos + f.slide.id} p={p} f={f} w={w} live={isLive(f)} sel={!!sel?.includes(f.slide.id)} itemId={itemId} aid={aid} ed={editing === f.slide.id && !!sel} bg={g ? mediaBefore(flat, f.pos) : undefined} />)}</div> :
          view === 'easy' ? <div className="easy">{[...new Map(flat.map((f) => [f.gi, f.group])).entries()].map(([gi, g]) => <div key={gi} className="eg"><div className="gl" style={{ background: g.color, color: ink(g.color) }}>{g.name}{g.key && <div style={{ opacity: 0.75, fontWeight: 500 }}>{g.key}</div>}</div><div className="gt">{flat.filter((f) => f.gi === gi).map((f) => <button key={f.pos} data-slide={f.slide.id} className={'et' + (isLive(f) ? ' live' : sel?.includes(f.slide.id) ? ' sel' : '') + (f.slide.disabled ? ' dis' : '')} onClick={(e) => click(e, p, f, itemId, aid)} onContextMenu={(e) => { setUI({ presId: p.id, itemId, sel: [f.slide.id] }); openMenu(e, slideMenu(p, f, [f.slide.id])) }}>{slideText(f.slide) || <span style={{ color: '#888' }}>{L('(글자 없음)', '(No text)')}</span>}</button>)}</div></div>)}</div> :
            <table className="tbl"><thead><tr><th style={{ width: 44 }}>#</th><th style={{ width: 110 }}>{L('그룹', 'Group')}</th><th>{L('내용', 'Text')}</th><th style={{ width: '18%' }}>{L('동작', 'Actions')}</th><th style={{ width: '18%' }}>{L('메모', 'Notes')}</th></tr></thead><tbody>{flat.map((f) => <tr key={f.pos} data-slide={f.slide.id} className={isLive(f) ? 'live' : sel?.includes(f.slide.id) ? 'sel' : ''} style={f.slide.disabled ? { opacity: 0.4 } : undefined} onClick={(e) => click(e, p, f, itemId, aid)} onContextMenu={(e) => { setUI({ presId: p.id, itemId, sel: [f.slide.id] }); openMenu(e, slideMenu(p, f, [f.slide.id])) }}><td>{f.pos + 1}</td><td><span className="gc" style={{ background: f.group.color, color: ink(f.group.color) }}>{f.group.name}</span></td><td>{slideText(f.slide).replace(/\n/g, ' / ')}</td><td style={{ color: '#aaa' }}>{f.slide.actions.map((a) => actionText(a, doc())).join(', ')}</td><td style={{ color: '#aaa' }}>{f.slide.notes}</td></tr>)}</tbody></table>}
    </section>
  )
}
function HeaderBar({ pl, it }: { pl: ID; it: { id: ID; name: string; color: string } }) {
  const ed = useUI((s) => s.editing === 'hb' + it.id)
  const put = (fn: (h: any) => void) => edit(L('머리글', 'Header'), (d) => { const h = d.playlists.find((p) => p.id === pl)!.items.find((i) => i.id === it.id); if (h) fn(h) })
  return <div className="phd" style={{ background: `color-mix(in srgb, ${it.color} 78%, #6aa6d8 22%)` }}><span onDoubleClick={() => setUI({ editing: 'hb' + it.id })}><InlineEdit v={it.name} on={ed} done={(v) => { if (v) put((h) => { h.name = v }); setUI({ editing: null }) }} /></span>
    <button className="gb" title={L('머리글 설정', 'Header settings')} onClick={(e) => menuFrom(e, [{ label: L('이름 변경', 'Rename'), run: () => setUI({ editing: 'hb' + it.id }) }, { header: true, label: L('색상', 'Color') }, ...HEADER_COLORS.map(([k, en, c]) => ({ label: L(k, en), color: c, checked: c === it.color, run: () => put((h) => { h.color = c }) }))])}><I.gear size={15} /></button></div>
}

export function TransBar({ kind }: { kind: 'slideTransition' | 'mediaTransition' }) {
  const t = useDoc((s) => s.doc.settings[kind]), c = kind === 'slideTransition' ? 'org' : 'pur'
  const nm = kind === 'slideTransition' ? L('슬라이드 전환', 'Slide transition') : L('미디어 전환', 'Media transition')
  const set = (x: Partial<Transition>) => edit(nm, (d) => { const n = { ...d.settings[kind], ...x }; if (n.type !== 'cut' && !n.ms) n.ms = 500; d.settings[kind] = n }, { undo: false })
  return <><IB className={c} on={t.type === 'cut'} title={`${nm}: ${L('컷', 'Cut')}`} onClick={() => set({ type: 'cut' })}><I.cut size={16} /></IB><IB className={c} on={t.type === 'dissolve'} title={`${nm}: ${L('디졸브', 'Dissolve')}`} onClick={() => set({ type: 'dissolve' })}><I.dissolve size={16} /></IB>
    <IB className={c} on={t.type !== 'cut' && t.type !== 'dissolve'} title={`${nm}: ${L('효과 선택', 'Choose')}`} onClick={(e) => menuFrom(e, TR.map(([v, k, en]) => ({ label: L(k, en), checked: t.type === v, run: () => set({ type: v }) })))}><I.trans size={16} /></IB>
    {t.type !== 'cut' && <><span style={{ width: 29, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{(t.ms / 1000).toFixed(1)}s</span><Range title={nm + ' ' + L('시간', 'duration')} v={t.ms} set={(v) => set({ ms: v })} min={100} max={3000} step={100} w={62} /></>}</>
}

export function SlideGrid() {
  const g = useGeneral(), d = useDoc((s) => s.doc), src = useUI((s) => s.source), presId = useUI((s) => s.presId), itemId = useUI((s) => s.itemId), view = useUI((s) => s.view), thumb = useUI((s) => s.thumb)
  const adhoc = useLive((s) => s.adhoc), liveMedia = useLive((s) => s.media?.media.id)
  const [ref, size] = useSize<HTMLDivElement>()
  const [over, setOver] = useState(false)
  // 격자 폭에 딱 맞게 칸 크기를 조정한다
  const w = useMemo(() => { const inner = Math.max(120, size.w - 44), n = Math.max(1, Math.round((inner + 14) / (thumb + 14))); return Math.floor((inner - (n - 1) * 14) / n) }, [size.w, thumb])
  const pl = src.type === 'playlist' ? d.playlists.find((p) => p.id === src.id) : undefined
  const single = d.presentations[presId ?? ''] ?? adhoc[presId ?? '']
  const inPl = !!pl && (!presId || pl.items.some((i) => i.type === 'pres' && i.presId === presId))
  return (
    <div className="main" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={(e) => { if (e.target === e.currentTarget || !e.relatedTarget) setOver(false) }} onDrop={(e) => { setOver(false); if (e.dataTransfer.files.length) { e.preventDefault(); importAny([...e.dataTransfer.files]) } }}>
      <div className="sg" ref={ref} tabIndex={-1}>
        {inPl ? (pl!.items.length ? pl!.items.map((it) => {
          if (it.type === 'header') return <HeaderBar key={it.id} pl={pl!.id} it={it} />
          if (it.type === 'media') { const m = d.media[it.mediaId]; return m && <section key={it.id}><div className="ph"><I.media size={15} /><b>{m.name}</b><span className="sub">{m.duration ? ms(m.duration) : ''}</span></div><div className="gr"><div className={'sl' + (liveMedia === m.id ? ' live' : itemId === it.id ? ' sel' : '')} style={{ width: w + 8 }} onClick={() => { setUI({ itemId: it.id, presId: null }); triggerMedia(m.id) }}><div className="pic" style={{ aspectRatio: '16/9', background: m.kind === 'color' ? m.src : `#000 url("${thumbUrl(m)}") center/cover` }} /><div className="lbl" style={{ background: '#5b3aa8' }}><span className="g">{L('미디어', 'Media')}</span></div></div></div></section> }
          const p = d.presentations[it.presId]
          return p && <Block key={it.id} p={p} itemId={it.id} aid={it.arrangementId !== undefined ? it.arrangementId ?? null : p.arrangementId} w={w} cur={itemId === it.id} />
        }) : <Empty icon={<PlIcon size={44} />} title={L('재생목록이 비어 있습니다', 'This playlist is empty')}><span>{L('라이브러리에서 곡을 끌어다 놓거나 파일을 여기에 놓으세요.', 'Drag presentations here or drop files.')}</span><span style={{ display: 'flex', gap: 8 }}><button className="btn primary" onClick={COMMANDS.newPres}>{L('새 프레젠테이션', 'New Presentation')}</button><button className="btn" onClick={() => openModal('search', { add: true })}>{L('라이브러리에서 추가', 'Add from Library')}</button></span></Empty>)
          : single ? <Block p={single} itemId={null} aid={single.arrangementId} w={w} cur /> : <Empty icon={<I.logo size={48} />} title={L('프레젠테이션을 선택하세요', 'Select a presentation')}><span>{L('왼쪽 목록에서 고르면 슬라이드가 여기에 나타납니다.', 'Pick one from the list on the left.')}</span></Empty>}
      </div>
      {over && <div className="dropv">{L('놓으면 가져옵니다', 'Drop to import')}</div>}
      <div className="bb">
        <IB title={L('추가', 'Add')} onClick={(e) => menuFrom(e, [{ label: L('새 슬라이드', 'New Slide'), disabled: !d.presentations[presId ?? ''], run: COMMANDS.newSlide }, { label: L('새 프레젠테이션…', 'New Presentation…'), key: 'Mod+N', run: COMMANDS.newPres }, { label: L('가져오기…', 'Import…'), run: COMMANDS.import }])}><I.plus size={16} /></IB><i className="vs" />
        {!g && <><TransBar kind="slideTransition" /><i className="vs" /><TransBar kind="mediaTransition" /></>}<span className="grow" />
        <IB on={view === 'grid'} title={L('격자 보기', 'Grid')} onClick={() => setUI({ view: 'grid' })}><I.grid size={16} /></IB><IB on={view === 'easy'} title={L('글자 보기', 'Easy')} onClick={() => setUI({ view: 'easy' })}><I.T size={15} /></IB>{!g && <IB on={view === 'table'} title={L('표 보기', 'Table')} onClick={() => setUI({ view: 'table' })}><I.rows size={16} /></IB>}
        {!g && <IB title={L('보기 설정', 'View options')} onClick={(e) => openPopover('view', e)}><I.dots size={16} /></IB>}<Range title={L('슬라이드 크기', 'Slide size')} v={thumb} set={(v) => setUI({ thumb: v })} min={110} max={420} step={2} w={82} />
      </div>
    </div>
  )
}
export { Num }
