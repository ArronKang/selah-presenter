import { useEffect, useState } from 'react'
import { I, PlIcon } from '../ui/icons'
import { Empty, IB, InlineEdit, Range, Split, curDrag, half, menuFrom, openMenu, startDrag, type MenuItem } from '../ui/base'
import { doc, edit, useDoc } from '../store/doc'
import { openModal, setUI, toast, ui, useUI } from '../store/ui'
import { setInput, triggerMedia, useLive } from '../store/live'
import { chooseFiles, imagesToPres, MEDIA_ACCEPT } from '../store/commands'
import { addAction, addMedia, addPresentations } from '../store/ops'
import { importFiles } from '../lib/media'
import { uid } from '../model/make'
import type { MediaItem } from '../model/types'
import { useGeneral } from '../store/mode'
import { L } from '../lib/i18n'
import { ms } from '../lib/time'
import { match } from '../lib/hangul'
import { native } from '../lib/bridge'
import { thumbUrl } from '../ui/Thumb'
import { TransBar } from './SlideGrid'

export const setMedia = (id: string, p: Partial<MediaItem>, tag?: string) => edit(L('미디어 설정', 'Media settings'), (d) => { Object.assign(d.media[id], p) }, { tag })
export function mediaMenu(m: MediaItem, plId: string, kind: 'mediaPlaylists' | 'audioPlaylists'): MenuItem[] {
  const d = doc(), u = ui(), v = m.kind === 'video' || m.kind === 'audio'
  const refs = Object.values(d.presentations).filter((p) => p.groups.some((g) => g.slides.some((s) => s.actions.some((a) => (a.type === 'media' || a.type === 'audio') && a.mediaId === m.id)))).length
  return [
    { label: L('송출', 'Trigger'), run: () => triggerMedia(m.id) }, ...(m.kind !== 'audio' ? [{ label: L('공지 레이어로 송출', 'Trigger to Announcements'), run: () => triggerMedia(m.id, true) }] : []),
    { label: L('선택한 슬라이드에 넣기', 'Add to Selected Slides'), disabled: !u.sel.length || !d.presentations[u.presId ?? ''], run: () => addAction(u.presId!, u.sel, m.kind === 'audio' ? { id: '', type: 'audio', mediaId: m.id } : { id: '', type: 'media', mediaId: m.id }) },
    ...(m.kind === 'image' ? [{ label: L('이미지 슬라이드로 만들기', 'Make Image Slide'), run: () => addPresentations([imagesToPres(m.name, [m])]) }] : []), { sep: true },
    ...(v ? [{ label: L('반복 재생', 'Loop'), checked: m.loop, run: () => setMedia(m.id, { loop: !m.loop }) }, { label: L('끝나면', 'When Finished'), disabled: m.loop, sub: ([['hold', L('마지막 화면 유지', 'Hold')], ['clear', L('지우기', 'Clear')], ['next', m.kind === 'audio' ? L('다음 곡', 'Next track') : L('다음 슬라이드', 'Next slide')]] as const).map(([k, l]) => ({ label: l, checked: m.end === k, run: () => setMedia(m.id, { end: k }) })) }] : []),
    ...(m.kind === 'image' || m.kind === 'video' ? [{ label: L('화면 맞춤', 'Scaling'), sub: ([['cover', L('꽉 채우기', 'Fill')], ['contain', L('전체 보이기', 'Fit')], ['fill', L('늘이기', 'Stretch')]] as const).map(([k, l]) => ({ label: l, checked: m.fit === k, run: () => setMedia(m.id, { fit: k }) })) }] : []),
    { label: L('상세 설정…', 'Inspector…'), run: () => openModal('mediaInfo', { id: m.id }) }, { sep: true }, { label: L('이름 변경', 'Rename'), run: () => setUI({ editing: m.id }) },
    ...(native && m.src.startsWith('file:') ? [{ label: L('파일 위치 열기', 'Show in Folder'), run: () => { native!.reveal(m.src.slice(5)) } }] : []),
    { label: L('목록에서 빼기', 'Remove'), danger: true, run: () => { const go = () => edit(L('미디어 제거', 'Remove media'), (x) => { const p = (x[kind]).find((q) => q.id === plId); if (p) p.mediaIds = p.mediaIds.filter((i) => i !== m.id) }); refs ? openModal('confirm', { title: L('미디어 제거', 'Remove Media'), text: L(`"${m.name}"은(는) 프레젠테이션 ${refs}개에서 쓰고 있습니다. 목록에서만 빠지고 슬라이드에서는 계속 재생됩니다.`, `"${m.name}" is used in ${refs} presentation(s). It is removed from this list only.`), ok: L('목록에서 빼기', 'Remove'), run: go }) : go() } },
  ]
}

/** 미디어·오디오 재생목록 트리 (공용) */
export function BinTree({ kind }: { kind: 'mediaPlaylists' | 'audioPlaylists' }) {
  const list = useDoc((s) => s.doc[kind]), cur = useUI((s) => (kind === 'mediaPlaylists' ? s.mediaPl : s.audioPl)), editing = useUI((s) => s.editing), [drop, setDrop] = useState('')
  const pick = (id: string) => setUI(kind === 'mediaPlaylists' ? { mediaPl: id } : { audioPl: id })
  const row = (p: (typeof list)[number], inner = false) => <div key={p.id}><div className={'si' + (cur === p.id ? ' on' : '') + (drop === p.id ? ' drop' : '') + (inner ? ' in' : '')} onClick={() => !p.isFolder && pick(p.id)} onDoubleClick={() => setUI({ editing: p.id })}
    onDragOver={(e) => { if (curDrag()?.kind === 'media' && !p.isFolder) { e.preventDefault(); setDrop(p.id) } }} onDragLeave={() => setDrop('')} onDrop={(e) => { e.preventDefault(); setDrop(''); const k = curDrag(); if (k?.kind === 'media') edit(L('미디어 이동', 'Move media'), (d) => { d[kind].forEach((q) => { q.mediaIds = q.mediaIds.filter((i) => !k.ids.includes(i)) }); d[kind].find((q) => q.id === p.id)!.mediaIds.push(...k.ids) }) }}
    onContextMenu={(e) => openMenu(e, [{ label: L('이름 변경', 'Rename'), run: () => setUI({ editing: p.id }) }, ...(!p.isFolder && list.some((f) => f.isFolder) ? [{ label: L('폴더로 이동', 'Move to Folder'), sub: [{ label: L('폴더 없음', 'None'), checked: !p.folder, run: () => edit('', (d) => { d[kind].find((q) => q.id === p.id)!.folder = null }) }, ...list.filter((f) => f.isFolder).map((f) => ({ label: f.name, checked: p.folder === f.id, run: () => edit('', (d) => { d[kind].find((q) => q.id === p.id)!.folder = f.id }) }))] }] : []), { label: L('삭제', 'Delete'), danger: true, run: () => edit(L('목록 삭제', 'Delete playlist'), (d) => { d[kind] = d[kind].filter((q) => q.id !== p.id); d[kind].forEach((q) => { if (q.folder === p.id) q.folder = null }) }) }])}>
    <PlIcon kind={p.isFolder ? 'folder' : kind === 'mediaPlaylists' ? 'media' : 'audio'} /><span className="n"><InlineEdit v={p.name} on={editing === p.id} done={(v) => { if (v) edit(L('이름 변경', 'Rename'), (d) => { d[kind].find((q) => q.id === p.id)!.name = v }); setUI({ editing: null }) }} /></span></div>
    {p.isFolder && list.filter((q) => q.folder === p.id).map((q) => row(q, true))}</div>
  return <>{list.filter((p) => !p.folder).map((p) => row(p))}</>
}
export function binMenu(kind: 'mediaPlaylists' | 'audioPlaylists', accept: string): MenuItem[] {
  const mk = (folder: boolean) => () => { const id = uid('mp'); edit(L('새 목록', 'New playlist'), (d) => { d[kind].push({ id, name: folder ? L('새 폴더', 'New folder') : L('새 목록', 'New playlist'), mediaIds: [], isFolder: folder || undefined }) }); setUI({ editing: id, ...(folder ? {} : kind === 'mediaPlaylists' ? { mediaPl: id } : { audioPl: id }) }) }
  return [{ label: L('파일 가져오기…', 'Import Files…'), run: async () => { const f = await chooseFiles(accept); if (f.length) { toast(L('가져오는 중입니다…', 'Importing…')); addMedia(await importFiles(f), kind === 'mediaPlaylists' ? ui().mediaPl : ui().audioPl, kind === 'audioPlaylists') } } }, { sep: true }, { label: L('새 목록', 'New Playlist'), run: mk(false) }, { label: L('새 폴더', 'New Folder'), run: mk(true) }]
}

function Inputs() {
  const [list, setList] = useState<MediaDeviceInfo[] | null>(null), [err, setErr] = useState('')
  const live = useLive((s) => s.input)
  const scan = async () => {
    setErr('')
    try {
      if (!navigator.mediaDevices?.enumerateDevices) throw 0
      let l = (await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === 'videoinput')
      if (l.length && l.every((x) => !x.label)) { const s = await navigator.mediaDevices.getUserMedia({ video: true }); s.getTracks().forEach((t) => t.stop()); l = (await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === 'videoinput') }
      setList(l)
    } catch { setList([]); setErr(L('카메라 권한이 없거나 사용할 수 없습니다', 'Camera is unavailable')) }
  }
  useEffect(() => { scan(); navigator.mediaDevices?.addEventListener?.('devicechange', scan); return () => navigator.mediaDevices?.removeEventListener?.('devicechange', scan) }, [])
  if (!list) return null
  if (!list.length) return <Empty icon={<I.cam size={40} />} title={L('연결된 비디오 입력이 없습니다', 'No video inputs')}><span>{err || L('웹캠이나 HDMI 캡처 장치를 연결하면 여기에 나타납니다.', 'Connect a webcam or capture device.')}</span><button className="btn" onClick={scan}>{L('다시 찾기', 'Rescan')}</button></Empty>
  return <div className="mgrid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>{list.map((d, i) => <button key={d.deviceId} className={'mi' + (live?.deviceId === d.deviceId ? ' live' : '')} onClick={() => setInput(d.deviceId, d.label)}><div className="pic" style={{ display: 'grid', placeItems: 'center' }}><I.cam size={36} /></div><div className="cap"><span>{d.label || L(`입력 ${i + 1}`, `Input ${i + 1}`)}</span></div></button>)}</div>
}

export function MediaBin() {
  const g = useGeneral()
  const h = useUI((s) => s.mediaH), lw = useUI((s) => s.leftW), cur = useUI((s) => s.mediaPl), size = useUI((s) => s.mediaThumb), editing = useUI((s) => s.editing)
  const d = useDoc((s) => s.doc), live = useLive((s) => s.media?.media.id), annLive = useLive((s) => s.annMedia?.media.id)
  const [q, setQ] = useState(''), [view, setView] = useState<'grid' | 'list'>('grid'), [side, setSide] = useState(true), [sel, setSel] = useState<string[]>([]), [over, setOver] = useState(false)
  const pl = d.mediaPlaylists.find((p) => p.id === cur) ?? (cur === 'inputs' ? undefined : d.mediaPlaylists.find((p) => !p.isFolder))
  const items = (pl?.mediaIds ?? []).map((i) => d.media[i]).filter(Boolean).filter((m) => match(m.name, q))
  const folder = d.mediaPlaylists.find((f) => f.id === pl?.folder)
  const click = (e: React.MouseEvent, m: MediaItem) => { if (e.metaKey || e.ctrlKey) return setSel(sel.includes(m.id) ? sel.filter((x) => x !== m.id) : [...sel, m.id]); if (e.shiftKey && sel.length) { const a = items.findIndex((x) => x.id === sel[0]), b = items.indexOf(m); return setSel(items.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.id)) } setSel([m.id]); triggerMedia(m.id) }
  const ctx = (e: React.MouseEvent, m: MediaItem) => { const many = sel.includes(m.id) && sel.length > 1; if (!many) setSel([m.id]); openMenu(e, many ? [{ label: L(`이미지 ${sel.filter((i) => d.media[i]?.kind === 'image').length}장으로 슬라이드 만들기`, 'Make Slides from Images'), disabled: !sel.some((i) => d.media[i]?.kind === 'image'), run: () => addPresentations([imagesToPres(L('이미지 슬라이드', 'Image slides'), items.filter((x) => sel.includes(x.id) && x.kind === 'image'))]) }, { label: L('목록에서 빼기', 'Remove'), danger: true, run: () => edit(L('미디어 제거', 'Remove media'), (x) => { const p = x.mediaPlaylists.find((y) => y.id === pl!.id)!; p.mediaIds = p.mediaIds.filter((i) => !sel.includes(i)) }) }] : mediaMenu(m, pl!.id, 'mediaPlaylists')) }
  const dnd = (m: MediaItem) => ({ draggable: editing !== m.id, onDragStart: (e: React.DragEvent) => startDrag(e, { kind: 'media', ids: sel.includes(m.id) ? sel : [m.id] }, m.name), onDragOver: (e: React.DragEvent) => { if (curDrag()?.kind === 'media') e.preventDefault() }, onDrop: (e: React.DragEvent) => { const k = curDrag(); if (k?.kind !== 'media') return; e.preventDefault(); e.stopPropagation(); if (k.ids.includes(m.id)) return; const side = half(e, 'x'); edit(L('미디어 순서', 'Reorder media'), (x) => { const p = x.mediaPlaylists.find((y) => y.id === pl!.id)!; const rest = p.mediaIds.filter((i) => !k.ids.includes(i)); rest.splice(rest.indexOf(m.id) + side, 0, ...k.ids); p.mediaIds = rest }) } })
  const ren = (m: MediaItem) => <InlineEdit v={m.name} on={editing === m.id} done={(v) => { if (v) setMedia(m.id, { name: v }); setUI({ editing: null }) }} />
  return <><Split dir="y" get={() => ui().mediaH} set={(v) => setUI({ mediaH: v })} min={130} max={() => innerHeight - 300} invert />
    <div className="mb" style={{ height: h }}>
      {side && <div className="side" style={{ width: lw }}><div className="sh"><span>{L('미디어', 'MEDIA')}</span><button className="ib" title={L('미디어 추가', 'Add media')} onClick={(e) => menuFrom(e, binMenu('mediaPlaylists', MEDIA_ACCEPT))}><I.plus size={15} /></button></div>
        <div className="src"><BinTree kind="mediaPlaylists" /></div><div className={'si' + (cur === 'inputs' ? ' on' : '')} style={{ margin: '4px 2px 5px' }} onClick={() => setUI({ mediaPl: 'inputs' })}><span className="tile media" style={{ width: 16, height: 16 }}><I.cam size={11} /></span><span className="n">{L('비디오 입력', 'Video Input')}</span></div></div>}
      <div className="mg" style={{ position: 'relative' }} onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={(e) => { if (!e.relatedTarget || !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(false) }} onDrop={async (e) => { setOver(false); if (e.dataTransfer.files.length) { e.preventDefault(); const f = [...e.dataTransfer.files]; const r = await importFiles(f); addMedia(r, pl?.id); toast(r.length ? L(`${r.length}개를 가져왔습니다`, `Imported ${r.length}`) : L('가져올 수 있는 미디어 파일이 아닙니다', 'Not a supported media file'), r.length ? 'ok' : 'error') } }}>
        <div className="bc"><IB on={side} title={L('목록 보이기/숨기기', 'Toggle sidebar')} onClick={() => setSide(!side)}><I.sidebar size={16} /></IB>{cur === 'inputs' ? <><I.cam size={15} />{L('비디오 입력', 'Video Input')}</> : <>{folder && <><PlIcon kind="folder" />{folder.name}<span style={{ color: '#888' }}>›</span></>}<PlIcon kind="media" />{pl?.name ?? ''}<span style={{ color: '#888' }}>{items.length || ''}</span></>}</div>
        {cur === 'inputs' ? <Inputs /> : !items.length ? <Empty icon={<I.import size={40} />} title={q ? L('찾는 미디어가 없습니다', 'No matches') : L('미디어가 없습니다', 'No media')}><span>{L('사진이나 영상을 여기에 끌어다 놓으세요.', 'Drop images or videos here.')}</span></Empty> :
          view === 'grid' ? <div className="mgrid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))` }}>{items.map((m, i) => <div key={m.id} role="button" aria-label={m.name} data-media={m.id} className={'mi' + (live === m.id || annLive === m.id ? ' live' : sel.includes(m.id) ? ' sel' : '')} onClick={(e) => click(e, m)} onContextMenu={(e) => ctx(e, m)} {...dnd(m)}><div className="pic" style={m.kind === 'color' ? { background: m.src } : undefined}>{thumbUrl(m) && <img src={thumbUrl(m)} loading="lazy" draggable={false} alt="" />}</div><div className="cap"><span>{i + 1} {ren(m)}</span>{m.kind === 'video' && m.loop && <I.loop size={12} />}</div></div>)}</div>
            : <div className="grow" style={{ overflow: 'auto' }}>{items.map((m) => <div key={m.id} data-media={m.id} className={'mrow' + (live === m.id ? ' live' : sel.includes(m.id) ? ' sel' : '')} onClick={(e) => click(e, m)} onContextMenu={(e) => ctx(e, m)} {...dnd(m)}>{m.kind === 'video' ? <I.cam size={14} /> : <I.media size={14} />}<span className="n">{ren(m)}</span><span className="d">{m.w ? `${m.w}×${m.h}` : ''}</span><span className="d" style={{ width: 44, textAlign: 'right' }}>{m.duration ? ms(m.duration) : ''}</span></div>)}</div>}
        {over && <div className="dropv">{L('놓으면 미디어로 가져옵니다', 'Drop to import media')}</div>}
        <div className="bb"><IB title={L('미디어 추가', 'Add media')} onClick={(e) => menuFrom(e, binMenu('mediaPlaylists', MEDIA_ACCEPT))}><I.plus size={16} /></IB><i className="vs" />{!g && <TransBar kind="mediaTransition" />}<span className="grow" /><label className="flt" style={{ maxWidth: 240 }}><I.filter size={14} /><input placeholder={L('필터', 'Filter')} aria-label={L('미디어 필터', 'Filter media')} value={q} onChange={(e) => setQ(e.target.value)} /></label><span className="grow" />
          <IB on={view === 'grid'} title={L('격자', 'Grid')} onClick={() => setView('grid')}><I.grid size={16} /></IB><IB on={view === 'list'} title={L('목록', 'List')} onClick={() => setView('list')}><I.rows size={16} /></IB><Range title={L('크기', 'Size')} v={size} set={(v) => setUI({ mediaThumb: v })} min={90} max={320} step={2} w={82} /></div>
      </div>
    </div></>
}
