import { useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent, type DragEvent } from 'react'
import { I, LibIcon, PlIcon } from '../ui/icons'
import { InlineEdit, menuFrom, openMenu, startDrag, curDrag, half, Split, type MenuItem } from '../ui/base'
import { doc, edit, editPres, useDoc } from '../store/doc'
import { openModal, setUI, ui, useUI } from '../store/ui'
import { useLive, triggerMedia, live, trigger } from '../store/live'
import { COMMANDS, setMode } from '../store/commands'
import { addToPlaylist, deletePres, duplicatePres, HEADER_COLORS, mediaItem, moveItem, presItem, selectPres } from '../store/ops'
import { flatten, presInLibrary } from '../model/flow'
import { uid, clonePresentation } from '../model/make'
import type { Playlist, PlaylistItem, Presentation } from '../model/types'
import { L } from '../lib/i18n'
import { match } from '../lib/hangul'
import { isElectron } from '../lib/bridge'
import { general } from '../store/mode'
import { inLyrics } from '../lib/songs'

export function presMenu(p: Presentation, item?: { pl: Playlist; it: PlaylistItem }): MenuItem[] {
  const d = doc()
  const setItem = (fn: (x: any) => void) => item && edit(L('항목 설정', 'Item settings'), (x) => { const i = x.playlists.find((q) => q.id === item.pl.id)!.items.find((q) => q.id === item.it.id); if (i) fn(i) })
  const aid = item?.it.type === 'pres' && item.it.arrangementId !== undefined ? item.it.arrangementId : p.arrangementId
  const dest = (item?.it.type === 'pres' && item.it.dest) || p.dest
  const pls = d.playlists.filter((x) => !x.isFolder)
  const del: MenuItem = { label: L('라이브러리에서 삭제…', 'Delete from Library…'), danger: true, run: () => openModal('confirm', { title: L('프레젠테이션 삭제', 'Delete Presentation'), text: L(`"${p.name}"을(를) 라이브러리와 모든 재생목록에서 삭제할까요? 실행 취소로 되돌릴 수 있습니다.`, `Delete "${p.name}" from the library and every playlist? You can undo this.`), ok: L('삭제', 'Delete'), run: () => deletePres([p.id]) }) }
  if (general()) return [
    { label: L('재생목록에 넣기', 'Add to Playlist'), sub: pls.map((x) => ({ label: x.name, icon: <PlIcon />, run: () => addToPlaylist(x.id, [presItem(p.id)]) })) },
    { label: L('이름 변경', 'Rename'), run: () => setUI({ editing: item?.it.id ?? p.id }) }, { label: L('복제', 'Duplicate'), run: () => duplicatePres(p.id) },
    ...(aid ? [{ label: L('부르는 순서 되돌리기', 'Reset Arrangement'), run: () => (item ? setItem((x) => { x.arrangementId = null }) : editPres(L('배열', 'Arrangement'), p.id, (x) => { x.arrangementId = null })) }] : []), { sep: true },
    ...(item ? [{ label: L('재생목록에서 빼기', 'Remove from Playlist'), run: () => removeItem(item.pl.id, item.it.id) }] : []), del,
  ]
  return [
    { label: L('추가할 곳', 'Add to'), sub: [{ header: true, label: L('재생목록', 'PLAYLIST') }, ...pls.map((x) => ({ label: x.name, icon: <PlIcon />, run: () => addToPlaylist(x.id, [presItem(p.id)]) }))] },
    { label: L('이동할 곳', 'Move to'), sub: [{ header: true, label: L('라이브러리', 'LIBRARY') }, ...d.libraries.map((l) => ({ label: l.name, icon: <LibIcon />, checked: l.id === p.libraryId, disabled: l.id === p.libraryId, run: () => editPres(L('라이브러리 이동', 'Move'), p.id, (x) => { x.libraryId = l.id }) }))] },
    { sep: true },
    { label: L('배열', 'Arrangement'), disabled: !p.arrangements.length, sub: [{ label: L('전체 순서', 'Master'), checked: !aid, run: () => (item ? setItem((x) => { x.arrangementId = null }) : editPres(L('배열', 'Arrangement'), p.id, (x) => { x.arrangementId = null })) }, ...p.arrangements.map((a) => ({ label: a.name, checked: a.id === aid, run: () => (item ? setItem((x) => { x.arrangementId = a.id }) : editPres(L('배열', 'Arrangement'), p.id, (x) => { x.arrangementId = a.id })) }))] },
    { label: L('송출 레이어', 'Destination'), sub: [['slide', L('슬라이드', 'Presentation')], ['announcements', L('공지', 'Announcements')]].map(([v, l]) => ({ label: l, checked: dest === v, run: () => (item ? setItem((x) => { x.dest = v }) : editPres(L('송출 레이어', 'Destination'), p.id, (x) => { x.dest = v as any })) })) },
    { sep: true },
    { label: L('편집', 'Edit'), run: () => { selectPres(p.id, item?.it.id ?? null); setMode('edit') } },
    { label: L('리플로우', 'Reflow'), run: () => { selectPres(p.id, item?.it.id ?? null); setMode('reflow') } },
    { label: L('곡 정보…', 'Song Info…'), run: () => openModal('presInfo', { id: p.id }) },
    { sep: true },
    { label: L('복제', 'Duplicate'), run: () => duplicatePres(p.id) },
    { label: L('이름 변경', 'Rename'), run: () => setUI({ editing: item?.it.id ?? p.id }) },
    ...(item ? [{ label: L('재생목록에서 빼기', 'Remove from Playlist'), run: () => removeItem(item.pl.id, item.it.id) }] : []),
    del,
    { sep: true },
    { label: L('묶음 파일로 내보내기…', 'Export as Bundle…'), disabled: !isElectron, run: () => openModal('export', { kind: 'bundle', ids: [p.id] }) },
    { label: L('이미지로 내보내기…', 'Export as Images…'), disabled: !isElectron, run: () => openModal('export', { kind: 'images', ids: [p.id] }) },
  ]
}
const removeItem = (pl: string, id: string) => edit(L('재생목록에서 빼기', 'Remove from playlist'), (d) => { const p = d.playlists.find((x) => x.id === pl)!; p.items = p.items.filter((i) => i.id !== id) })

function Sources() {
  const d = useDoc((s) => s.doc), src = useUI((s) => s.source), editing = useUI((s) => s.editing), focus = useUI((s) => s.presId === null && s.mode === 'show')
  const [open, setOpen] = useState(true), [drop, setDrop] = useState('')
  const pick = (type: 'library' | 'playlist', id: string) => setUI({ source: { type, id }, presId: null, itemId: null, sel: [], mode: ui().mode === 'bible' ? 'show' : ui().mode })
  const rename = (kind: 'libraries' | 'playlists', id: string) => (v: string | null) => { if (v) edit(L('이름 변경', 'Rename'), (x) => { const t = (x[kind] as { id: string; name: string }[]).find((q) => q.id === id); if (t) t.name = v }); setUI({ editing: null }) }
  const onDrop = (type: 'library' | 'playlist', id: string) => ({
    onDragOver: (e: DragEvent) => { const k = curDrag(); if (k && (k.kind === 'pres' || (type === 'playlist' && (k.kind === 'item' || k.kind === 'media')))) { e.preventDefault(); setDrop(id) } },
    onDragLeave: () => setDrop(''),
    onDrop: (e: DragEvent) => {
      e.preventDefault(); setDrop(''); const k = curDrag()
      if (!k) return
      if (type === 'library' && k.kind === 'pres') edit(L('라이브러리 이동', 'Move'), (x) => k.ids.forEach((i) => { x.presentations[i].libraryId = id }))
      if (type === 'playlist' && k.kind === 'pres') addToPlaylist(id, k.ids.map(presItem))
      if (type === 'playlist' && k.kind === 'media') addToPlaylist(id, k.ids.map(mediaItem))
      if (type === 'playlist' && k.kind === 'item' && k.playlistId !== id) moveItem(k.playlistId, k.id, id, doc().playlists.find((p) => p.id === id)!.items.length)
    },
  })
  const plMenu = (p: Playlist): MenuItem[] => [
    ...(p.isFolder ? [{ label: L('안에 새 재생목록', 'New Playlist Inside'), run: () => { const id = uid('pl'); edit(L('새 재생목록', 'New playlist'), (x) => { x.playlists.push({ id, name: L('새 재생목록', 'New playlist'), items: [], folder: p.id }) }); setUI({ editing: id }) } }] : []),
    { label: L('이름 변경', 'Rename'), run: () => setUI({ editing: p.id }) },
    ...(!p.isFolder ? [{ label: L('복제', 'Duplicate'), run: () => edit(L('재생목록 복제', 'Duplicate playlist'), (x) => { x.playlists.push({ ...structuredClone(p), id: uid('pl'), name: p.name + ' ' + L('복사본', 'copy'), items: p.items.map((i) => ({ ...i, id: uid('i') })) }) }) },
      { label: L('폴더로 이동', 'Move to Folder'), sub: [{ label: L('폴더 없음', 'None'), checked: !p.folder, run: () => edit(L('폴더 이동', 'Move'), (x) => { x.playlists.find((q) => q.id === p.id)!.folder = null }) }, ...d.playlists.filter((q) => q.isFolder).map((f) => ({ label: f.name, checked: p.folder === f.id, run: () => edit(L('폴더 이동', 'Move'), (x) => { x.playlists.find((q) => q.id === p.id)!.folder = f.id }) }))] }] : []),
    { sep: true },
    { label: L('삭제…', 'Delete…'), danger: true, run: () => openModal('confirm', { title: L('재생목록 삭제', 'Delete Playlist'), text: L(`"${p.name}" 재생목록을 삭제할까요? 안에 있던 프레젠테이션은 라이브러리에 그대로 남습니다.`, `Delete "${p.name}"? Presentations stay in the library.`), ok: L('삭제', 'Delete'), run: () => { edit(L('재생목록 삭제', 'Delete playlist'), (x) => { x.playlists = x.playlists.filter((q) => q.id !== p.id); x.playlists.forEach((q) => { if (q.folder === p.id) q.folder = null }) }); if (src.id === p.id) pick('library', doc().libraries[0].id) } }) },
  ]
  const row = (p: Playlist, inner = false) => <div key={p.id}>
    <div className={'si' + (src.id === p.id ? ' on' : '') + (src.id === p.id && focus ? ' focus' : '') + (drop === p.id ? ' drop' : '') + (inner ? ' in' : '')} data-src={p.id} onClick={() => !p.isFolder && pick('playlist', p.id)} onDoubleClick={() => setUI({ editing: p.id })} onContextMenu={(e) => openMenu(e, plMenu(p))} {...(p.isFolder ? {} : onDrop('playlist', p.id))}>
      <PlIcon kind={p.isFolder ? 'folder' : 'pl'} /><span className="n"><InlineEdit v={p.name} on={editing === p.id} done={rename('playlists', p.id)} /></span></div>
    {p.isFolder && d.playlists.filter((q) => q.folder === p.id).map((q) => row(q, true))}
  </div>
  return (
    <div className="src">
      <div className="sh"><span>{L('라이브러리', 'LIBRARY')}</span>
        <button className="ib" title={L('추가', 'Add')} onClick={(e) => menuFrom(e, [{ label: L('새 재생목록', 'New Playlist'), icon: <PlIcon />, run: COMMANDS.newPlaylist }, { label: L('새 재생목록 폴더', 'New Playlist Folder'), icon: <PlIcon kind="folder" />, run: () => { const id = uid('pf'); edit(L('새 폴더', 'New folder'), (x) => { x.playlists.push({ id, name: L('새 폴더', 'New folder'), items: [], isFolder: true }) }); setUI({ editing: id }) } }, { label: L('새 라이브러리', 'New Library'), icon: <LibIcon />, run: COMMANDS.newLibrary }])}><I.plus size={15} /></button>
        <button className="ib" title={L('라이브러리 접기/펴기', 'Collapse')} onClick={() => setOpen(!open)} style={{ transform: open ? '' : 'rotate(180deg)' }}><I.up size={14} /></button></div>
      {open && d.libraries.map((l) => <div key={l.id} data-src={l.id} className={'si' + (src.id === l.id ? ' on' : '') + (src.id === l.id && focus ? ' focus' : '') + (drop === l.id ? ' drop' : '')} onClick={() => pick('library', l.id)} onDoubleClick={() => setUI({ editing: l.id })} {...onDrop('library', l.id)}
        onContextMenu={(e) => openMenu(e, [{ label: L('이름 변경', 'Rename'), run: () => setUI({ editing: l.id }) }, { label: L('삭제…', 'Delete…'), danger: true, disabled: d.libraries.length < 2, run: () => { const n = presInLibrary(doc(), l.id).length; openModal('confirm', { title: L('라이브러리 삭제', 'Delete Library'), text: L(`"${l.name}" 라이브러리와 안에 있는 프레젠테이션 ${n}개를 삭제할까요? 실행 취소로 되돌릴 수 있습니다.`, `Delete "${l.name}" and its ${n} presentation(s)? You can undo this.`), ok: L('삭제', 'Delete'), run: () => { const ids = presInLibrary(doc(), l.id).map((p) => p.id); edit(L('라이브러리 삭제', 'Delete library'), (x) => { ids.forEach((i) => delete x.presentations[i]); x.playlists.forEach((p) => { p.items = p.items.filter((i) => i.type !== 'pres' || !ids.includes(i.presId)) }); x.libraries = x.libraries.filter((q) => q.id !== l.id) }); if (src.id === l.id) pick('library', doc().libraries[0].id) } }) } }])}>
        <LibIcon /><span className="n"><InlineEdit v={l.name} on={editing === l.id} done={rename('libraries', l.id)} /></span></div>)}
      <div className="sh"><span>{L('재생목록', 'PLAYLIST')}</span></div>
      {d.playlists.filter((p) => !p.folder).map((p) => row(p))}
    </div>
  )
}

function Items() {
  const d = useDoc((s) => s.doc), src = useUI((s) => s.source), presId = useUI((s) => s.presId), itemId = useUI((s) => s.itemId), editing = useUI((s) => s.editing)
  const liveSlide = useLive((s) => s.slide), liveAnn = useLive((s) => s.ann), cursor = useLive((s) => s.cursorItem), media = useLive((s) => s.media?.media.id)
  const [q0, setQ] = useState(''), q = useDeferredValue(q0), [drop, setDrop] = useState<{ id: string; b: number } | null>(null)
  const pl = src.type === 'playlist' ? d.playlists.find((p) => p.id === src.id) : undefined
  const list = useMemo(() => (pl ? [] : presInLibrary(d, src.id)), [pl, d.presentations, src.id])
  const hit = (p: Presentation) => match(p.name, q) || (q.length > 1 && inLyrics(p, q))
  const shown = useMemo(() => (q ? list.filter(hit) : list), [list, q])
  // 곡이 많으면 보이는 줄만 그린다(한 줄 26px)
  const box = useRef<HTMLDivElement>(null), [top, setTop] = useState(0), many = shown.length > 120, H = 26
  const rows = 26 + Math.ceil((box.current?.clientHeight ?? 800) / H), from = many ? Math.max(0, Math.min(shown.length - rows, Math.floor(top / H) - 12)) : 0, to = many ? Math.min(shown.length, from + rows) : shown.length
  useEffect(() => { box.current?.scrollTo(0, 0); setTop(0) }, [src.id, q])
  useEffect(() => { const i = many && presId ? shown.findIndex((p) => p.id === presId) : -1, b = box.current; if (b && i >= 0 && (i * H < b.scrollTop || (i + 1) * H > b.scrollTop + b.clientHeight)) b.scrollTop = i * H - b.clientHeight / 2 }, [presId, many, src.id])
  const items = pl ? (q ? pl.items.filter((i) => (i.type === 'pres' ? d.presentations[i.presId] && hit(d.presentations[i.presId]) : i.type === 'media' ? match(d.media[i.mediaId]?.name ?? '', q) : false)) : pl.items) : []
  const count = pl ? pl.items.filter((i) => i.type !== 'header').length : list.length
  const addMenu = (e: MouseEvent) => menuFrom(e, [
    { label: L('새 프레젠테이션…', 'New Presentation…'), key: 'Mod+N', run: COMMANDS.newPres }, { label: L('여러 곡 한 번에 붙여 넣기…', 'Paste Many Songs…'), run: COMMANDS.bulkSongs }, { label: L('가져오기…', 'Import…'), key: 'Mod+I', run: COMMANDS.import }, { label: L('곡 폴더 통째로 가져오기…', 'Import Song Folder…'), run: COMMANDS.importFolder }, { label: L('성경 구절…', 'Bible Verses…'), run: COMMANDS.bible },
    ...(pl ? [{ sep: true }, { label: L('라이브러리에서 추가…', 'Add from Library…'), run: () => openModal('search', { add: true }) }, { label: L('머리글', 'Header'), run: COMMANDS.addHeader }] : []),
  ])
  const dnd = (it: PlaylistItem, i: number) => ({
    draggable: editing !== it.id && !q,
    onDragStart: (e: DragEvent) => startDrag(e, { kind: 'item', id: it.id, playlistId: pl!.id }, it.type === 'header' ? it.name : it.type === 'pres' ? d.presentations[it.presId]?.name : d.media[it.mediaId]?.name),
    onDragOver: (e: DragEvent) => { const k = curDrag()?.kind; if (k === 'item' || k === 'pres' || k === 'media') { e.preventDefault(); e.stopPropagation(); setDrop({ id: it.id, b: half(e) }) } },
    onDragLeave: () => setDrop(null),
    onDrop: (e: DragEvent) => {
      const k = curDrag(); e.preventDefault(); e.stopPropagation(); setDrop(null)
      const at = pl!.items.findIndex((x) => x.id === it.id) + half(e)
      if (k?.kind === 'item') moveItem(k.playlistId, k.id, pl!.id, at)
      if (k?.kind === 'pres') addToPlaylist(pl!.id, k.ids.map(presItem), at)
      if (k?.kind === 'media') addToPlaylist(pl!.id, k.ids.map(mediaItem), at)
    },
  })
  const cls = (id: string) => (drop?.id === id ? (drop.b ? ' db' : ' dt') : '')
  const ren = (p: Presentation) => (v: string | null) => { if (v) editPres(L('이름 변경', 'Rename'), p.id, (x) => { x.name = v }); setUI({ editing: null }) }
  return <>
    <div className="ih"><span>{L(`${count}개 항목`, `${count} ITEMS`)}</span><button className="ib" title={L('항목 추가', 'Add item')} data-add onClick={addMenu}><I.plus size={15} /></button></div>
    <div className="items" ref={box} onScroll={(e) => { if (many && Math.abs(e.currentTarget.scrollTop - top) > H * 6) setTop(e.currentTarget.scrollTop) }} onDragOver={(e) => { const k = curDrag()?.kind; if (pl && (k === 'pres' || k === 'item' || k === 'media')) e.preventDefault() }}
      onDrop={(e) => { const k = curDrag(); if (!pl || !k) return; e.preventDefault(); if (k.kind === 'pres') addToPlaylist(pl.id, k.ids.map(presItem)); if (k.kind === 'media') addToPlaylist(pl.id, k.ids.map(mediaItem)); if (k.kind === 'item') moveItem(k.playlistId, k.id, pl.id, pl.items.length) }}
      onContextMenu={(e) => { if (e.target === e.currentTarget) { addMenu(e); e.preventDefault() } }}>
      {items.map((it, i) => {
        if (it.type === 'header') return <div key={it.id} className={'it hd' + cls(it.id)} style={{ background: it.color }} {...dnd(it, i)} onDoubleClick={() => setUI({ editing: it.id })} onContextMenu={(e) => openMenu(e, [
          { label: L('이름 변경', 'Rename'), run: () => setUI({ editing: it.id }) }, { label: L('색상', 'Color'), sub: HEADER_COLORS.map(([k, en, c]) => ({ label: L(k, en), color: c, checked: c === it.color, run: () => edit(L('머리글 색', 'Header color'), (x) => { const h = x.playlists.find((p) => p.id === pl!.id)!.items.find((z) => z.id === it.id); if (h?.type === 'header') h.color = c }) })) }, { sep: true }, { label: L('삭제', 'Delete'), danger: true, run: () => removeItem(pl!.id, it.id) }])}>
          <span className="n"><InlineEdit v={it.name} on={editing === it.id} done={(v) => { if (v) edit(L('이름 변경', 'Rename'), (x) => { const h = x.playlists.find((p) => p.id === pl!.id)!.items.find((z) => z.id === it.id); if (h?.type === 'header') h.name = v }); setUI({ editing: null }) }} /></span></div>
        if (it.type === 'media') { const m = d.media[it.mediaId]; return m ? <div key={it.id} className={'it' + (itemId === it.id ? ' on focus' : '') + (cursor === it.id && media === m.id ? ' live' : '') + cls(it.id)} {...dnd(it, i)} onClick={() => { setUI({ itemId: it.id, presId: null, sel: [] }) }} onDoubleClick={() => triggerMedia(m.id)} onContextMenu={(e) => openMenu(e, [{ label: L('송출', 'Trigger'), run: () => triggerMedia(m.id) }, { label: L('재생목록에서 빼기', 'Remove from Playlist'), run: () => removeItem(pl!.id, it.id) }])}><I.media size={14} /><span className="n">{m.name}</span><span className="lib">{L('미디어', 'Media')}</span></div> : null }
        const p = d.presentations[it.presId]
        if (!p) return null
        return <div key={it.id} data-item={p.name} ref={itemId === it.id ? reveal : undefined} className={'it' + (itemId === it.id ? ' on focus' : '') + (liveSlide?.itemId === it.id || liveAnn?.itemId === it.id ? ' live' : '') + cls(it.id)} {...dnd(it, i)} onClick={() => selectPres(p.id, it.id)} onContextMenu={(e) => { selectPres(p.id, it.id); openMenu(e, presMenu(p, { pl: pl!, it })) }}>
          <I.logo size={15} /><span className="n"><InlineEdit v={p.name} on={editing === it.id} done={ren(p)} /></span><span className="lib">{d.libraries.find((l) => l.id === p.libraryId)?.name}</span></div>
      })}
      {many && <div style={{ height: from * H }} />}{shown.slice(from, to).map((p) => <div key={p.id} data-item={p.name} className={'it' + (presId === p.id ? ' on focus' : '') + (liveSlide?.presId === p.id ? ' live' : '')} draggable={editing !== p.id} onDragStart={(e) => startDrag(e, { kind: 'pres', ids: [p.id] }, p.name)} onClick={() => selectPres(p.id)} onDoubleClick={() => { const f = flatten(p)[0]; if (f) trigger(p.id, f.slide.id) }} onContextMenu={(e) => { selectPres(p.id); openMenu(e, presMenu(p)) }}>
        <I.logo size={15} /><span className="n"><InlineEdit v={p.name} on={editing === p.id} done={ren(p)} /></span></div>)}
      {many && <div style={{ height: (shown.length - to) * H }} />}
      {!items.length && !shown.length && <div style={{ padding: '22px 14px', color: '#9a9a9a', textAlign: 'center', lineHeight: 1.6 }}>{q ? L('찾는 항목이 없습니다', 'No matches') : pl ? L('비어 있습니다.\n+ 버튼을 누르거나 라이브러리에서 끌어다 놓으세요.', 'Empty. Click + or drag from a library.') : L('프레젠테이션이 없습니다.\n+ 버튼으로 만들어 보세요.', 'No presentations yet.')}</div>}
    </div>
    <div className="sfoot"><label className="flt"><I.filter size={14} /><input placeholder={L('필터 (초성 가능)', 'Filter')} aria-label={L('항목 필터', 'Filter items')} value={q0} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur() } }} />{q && <button className="ib" style={{ width: 16, height: 16 }} onClick={() => setQ('')} aria-label={L('지우기', 'Clear')}><I.x size={10} /></button>}</label></div>
  </>
}
/** 고른 항목이 목록 밖에 있으면 보이게 스크롤한다 */
const reveal = (e: HTMLElement | null) => { e?.scrollIntoView({ block: 'nearest' }) }
export function Sidebar() {
  const w = useUI((s) => s.leftW), h = useUI((s) => s.libH)
  return <><div className="side" style={{ width: w }}>
    <div style={{ height: h, display: 'flex', flexDirection: 'column', flex: 'none' }}><Sources /></div>
    <Split dir="y" get={() => ui().libH} set={(v) => setUI({ libH: v })} min={90} max={() => innerHeight - 330} />
    <Items />
  </div><Split dir="x" get={() => ui().leftW} set={(v) => setUI({ leftW: v })} min={150} max={420} /></>
}
export { clonePresentation, live }
