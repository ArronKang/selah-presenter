import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { I } from '../ui/icons'
import { Btn, Check, Color, IB, Modal, Num, Range, Row, Sel, Txt, keyLabel, menuFrom, openMenu } from '../ui/base'
import { edit, editPres, useDoc } from '../store/doc'
import { closeModal, openModal, setUI, toast, ui, useUI, layerName } from '../store/ui'
import { buildPacket, getPres, setLook, showMessage, useLive } from '../store/live'
import { addPresentations, addToPlaylist, curPlaylist, defaultLib, editSlides, lyricsToPres, openInLibrary, parseLyrics, presItem, selectPres, themeOf, uniqueName } from '../store/ops'
import { applyTheme, slide, slideText, textEl, uid } from '../model/make'
import { findSlide, flatten } from '../model/flow'
import { VISUAL_LAYERS, type Look, type Packet } from '../model/types'
import { L } from '../lib/i18n'
import { match } from '../lib/hangul'
import { cleanLyrics, inLyrics } from '../lib/songs'
import { BulkSongs, FolderImport } from './Songs'
import { Scaled, SlideView } from '../render/SlideView'
import { Thumb } from '../ui/Thumb'
import { TextControls } from './Editor'
import { Setup } from './Setup'
import { useGeneral } from '../store/mode'
import { SettingsModal, KEY_NAMES } from './Settings'
import { actionMenu, actionText } from './SlideGrid'
import { native } from '../lib/bridge'
import { ms } from '../lib/time'
import { setMedia } from './MediaBin'

function Confirm({ title, text, ok, run, only }: { title: string; text: string; ok: string; run: () => void; only?: boolean }) {
  return <Modal title={title} width={420} foot={<>{!only && <Btn onClick={closeModal}>{L('취소', 'Cancel')}</Btn>}<Btn primary data-focus autoFocus onClick={() => { closeModal(); run() }}>{ok}</Btn></>}><p style={{ margin: 0, lineHeight: 1.65 }}>{text}</p></Modal>
}
function Prompt({ title, value, run }: { title: string; value: string; run: (v: string) => void }) {
  const [v, setV] = useState(value), go = () => { if (v.trim()) { closeModal(); run(v.trim()) } }
  return <Modal title={title} width={380} foot={<><Btn onClick={closeModal}>{L('취소', 'Cancel')}</Btn><Btn primary disabled={!v.trim()} onClick={go}>{L('확인', 'OK')}</Btn></>}><input className="inp" data-focus autoFocus value={v} aria-label={title} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) go() }} /></Modal>
}

const findUrl = (t: string) => 'https://www.google.com/search?q=' + encodeURIComponent(t.trim() + ' 가사')
function NewPres({ title = '', search }: { title?: string; search?: boolean }) {
  const d = useDoc((s) => s.doc), pl = curPlaylist(), titleRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(title), [text, setText] = useState(''), [lines, setLines] = useState(d.settings.linesPerSlide), [theme, setTheme] = useState(d.settings.defaultThemeId ?? d.themes[0].id), [lib, setLib] = useState(defaultLib()), [bg, setBg] = useState(''), [toPl, setToPl] = useState(!!pl)
  const blocks = useMemo(() => parseLyrics(text, lines), [text, lines]), th = themeOf(theme)
  const prev = useMemo(() => blocks.flatMap((b, bi) => b.slides.map((t, i) => ({ s: applyTheme(slide([textEl(t)]), th), c: b.head[1], n: i ? '' : b.head[0], k: bi + '-' + i }))), [blocks, th])
  // 가사를 찾으러 다녀오면 복사한 글을 바로 붙인다. 저장은 '만들기'를 눌러야 된다.
  const away = useRef<string | null>(null), cur = useRef(text); cur.current = text
  const find = async () => { if (!name.trim()) return toast(L('제목을 먼저 적어 주세요', 'Enter a title first')); away.current = await navigator.clipboard.readText().catch(() => ''); if (native) native.openExternal(findUrl(name)); else window.open(findUrl(name)) }
  useEffect(() => {
    const f = async () => {
      if (away.current === null || cur.current.trim()) return
      const t = await navigator.clipboard.readText().catch(() => '')
      if (!t.trim() || t === away.current || !t.trim().includes('\n')) return
      away.current = null; setText(cleanLyrics(t)); toast(L('복사한 가사를 붙였습니다. 확인하고 만들기를 누르세요.', 'Pasted. Check it, then create.'), 'ok')
    }
    addEventListener('focus', f); return () => removeEventListener('focus', f)
  }, [])
  useEffect(() => { if (search) find() }, [])
  const go = (more: boolean) => {
    const nm = uniqueName(name.trim() || blocks[0]?.slides[0]?.split('\n')[0]?.slice(0, 30) || L('새 프레젠테이션', 'New presentation'))
    const bl = blocks.length ? blocks : [{ head: ['1절', '#0e7dbc', 'A'] as [string, string, string], slides: [L('새 슬라이드', 'New slide')] }]
    const p = lyricsToPres(nm, lib, bl, theme, bg || null)
    addPresentations([p], { toPlaylist: toPl }); if (more) { setName(''); setText(''); away.current = null; titleRef.current?.focus() } else closeModal(); toast(L(`"${nm}"을(를) 만들었습니다`, `Created "${nm}"`), 'ok')
  }
  return <Modal title={L('새 프레젠테이션', 'New Presentation')} width={920} height={620} foot={<>{pl && <Check on={toPl} set={setToPl}>{L(`"${pl.name}" 재생목록에도 넣기`, `Add to "${pl.name}"`)}</Check>}<span className="grow" /><Btn onClick={closeModal}>{L('취소', 'Cancel')}</Btn><Btn disabled={!blocks.length} onClick={() => go(true)}>{L('만들고 다음 곡', 'Create & Next')}</Btn><Btn primary onClick={() => go(false)}>{L('만들기', 'Create')}{prev.length ? ` (${prev.length}${L('장', '')})` : ''}</Btn></>}>
    <div className="tl2" style={{ height: '100%', gridTemplateColumns: '1fr 1.08fr' }}><div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}><div style={{ display: 'flex', gap: 8 }}><input ref={titleRef} className="inp" style={{ flex: 1 }} data-focus autoFocus placeholder={L('제목', 'Title')} aria-label={L('제목', 'Title')} value={name} onChange={(e) => setName(e.target.value)} /><Btn title={L('인터넷에서 제목을 검색합니다. 가사를 복사하고 돌아오면 저절로 붙습니다.', 'Search the web, copy the lyrics and come back')} onClick={find}><I.search size={13} /> {L('가사 찾기', 'Find Lyrics')}</Btn></div>
      <textarea className="ta" style={{ flex: 1, resize: 'none', fontSize: 14 }} aria-label={L('가사', 'Lyrics')} value={text} onChange={(e) => setText(e.target.value)} placeholder={L('가사를 붙여 넣으세요.\n\n[1절]\n첫째 줄\n둘째 줄\n\n[후렴]\n…\n\n빈 줄마다 새 묶음이 되고, [1절]·[후렴]·[브릿지] 표시를 쓰면 그룹 이름과 색이 자동으로 붙습니다.', 'Paste lyrics.\n\n[Verse 1]\n…\n\n[Chorus]\n…')} />
      <div className="line" style={{ margin: 0 }}><span className="lb">{L('한 장에', 'Lines')}</span><Num title={L('줄 수', 'Lines')} v={lines} set={(v) => setLines(Math.round(v))} min={1} max={12} w={60} unit={L('줄', '')} /><Sel title={L('테마', 'Theme')} v={theme} set={setTheme} style={{ flex: 1 }} opts={d.themes.map((t) => ({ v: t.id, l: t.name }))} /></div>
      <div className="line" style={{ margin: 0 }}><Sel title={L('라이브러리', 'Library')} v={lib} set={setLib} style={{ flex: 1 }} opts={d.libraries.map((t) => ({ v: t.id, l: t.name }))} /><Sel title={L('배경', 'Background')} v={bg} set={setBg} style={{ flex: 1 }} opts={[{ v: '', l: L('배경 없음', 'No background') }, ...d.mediaPlaylists.flatMap((p) => p.mediaIds.filter((i) => d.media[i]).map((i) => ({ v: i, l: d.media[i].name, g: p.name })))]} /></div></div>
      <div style={{ overflow: 'auto', background: '#1a1a1c', borderRadius: 7, padding: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 11, alignContent: 'start' }}>{prev.map((x) => <div key={x.k}><Thumb slide={x.s} w={205} /><div style={{ background: x.c, height: 18, fontSize: 11.5, padding: '1px 6px', fontWeight: 600 }}>{x.n}</div></div>)}{!prev.length && <p className="hint" style={{ gridColumn: '1/3', textAlign: 'center', paddingTop: 60 }}>{L('붙여 넣은 가사가 여기에 슬라이드로 보입니다.', 'Slides preview here.')}</p>}</div></div></Modal>
}

const names = new Intl.Collator('ko', { numeric: true })
function Search({ add }: { add?: boolean }) {
  const d = useDoc((s) => s.doc), [q0, setQ] = useState(''), q = useDeferredValue(q0), [i, setI] = useState(0), list = useRef<HTMLDivElement>(null), pl = curPlaylist()
  const r = useMemo(() => {
    const out: { p: (typeof d.presentations)[string]; hit: string; sid?: string; rank: number }[] = []
    for (const p of Object.values(d.presentations)) {
      if (match(p.name, q)) { out.push({ p, hit: flatten(p, null).map((f) => slideText(f.slide)).find(Boolean)?.replace(/\n/g, ' ') ?? '', rank: p.name.startsWith(q) ? 0 : 1 }); continue }
      const f = q.length > 1 && inLyrics(p, q) ? flatten(p, null).find((x) => match(slideText(x.slide), q)) : undefined
      if (f) out.push({ p, hit: slideText(f.slide).replace(/\n/g, ' '), sid: f.slide.id, rank: 2 }); else if (q && match([p.song?.number, p.song?.author].join(' '), q)) out.push({ p, hit: [p.song?.number, p.song?.author].filter(Boolean).join(' · '), rank: 3 })
    }
    return out.sort((a, b) => a.rank - b.rank || names.compare(a.p.name, b.p.name)).slice(0, 200)
  }, [q, d.presentations])
  const go = (x: (typeof r)[number] | undefined, toPl = !!add) => { if (!x) return; if (toPl && pl) { const it = presItem(x.p.id); addToPlaylist(pl.id, [it]); selectPres(x.p.id, it.id); toast(L(`"${x.p.name}"을(를) "${pl.name}"에 넣었습니다`, `Added to "${pl.name}"`), 'ok'); if (!add) closeModal() } else { closeModal(); openInLibrary(x.p.id); if (x.sid) setUI({ sel: [x.sid] }) } }
  useEffect(() => { setI(0) }, [q]); useEffect(() => { list.current?.children[i]?.scrollIntoView({ block: 'nearest' }) }, [i])
  return <Modal title={add ? L(`"${pl?.name}"에 추가`, `Add to "${pl?.name}"`) : L('빠른 검색', 'Quick Search')} width={620} height={500} bare><div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}><div style={{ padding: 11, borderBottom: '1px solid #1d1d1f' }}><input className="inp" data-focus autoFocus style={{ height: 32, fontSize: 15 }} value={q0} aria-label={L('검색어', 'Search')} placeholder={L('제목, 가사, 찬송가 번호, 초성(ㄴㄱㅇ)', 'Title, lyrics or number')} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(r.length - 1, i + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)) } if (e.key === 'Enter') go(r[i], !!add || e.shiftKey) }} /></div>
    <div className="grow" style={{ overflow: 'auto' }} ref={list}>{r.map((x, n) => <button key={x.p.id} className={'sr' + (n === i ? ' on' : '')} onMouseMove={() => setI(n)} onClick={() => go(x)}><span className="tile lib" style={{ width: 22, height: 22 }}><I.logo size={15} /></span><span className="x"><b>{x.p.name}</b><small>{x.hit}</small></span><small style={{ color: n === i ? '#d4e5ff' : '#999' }}>{d.libraries.find((l) => l.id === x.p.libraryId)?.name}</small></button>)}{!r.length && <p className="hint" style={{ textAlign: 'center', padding: 40 }}>{L('찾는 곡이 없습니다.', 'No results.')}{q.trim() && <><br /><br /><Btn primary onClick={() => openModal('newPres', { title: q.trim(), search: true })}><I.search size={13} /> {L(`"${q.trim()}" 가사 찾기`, `Find lyrics for "${q.trim()}"`)}</Btn></>}</p>}</div><div style={{ padding: '8px 13px', color: '#9d9d9d', fontSize: 12, background: '#303033' }}>{add ? L('Enter 추가 · 여러 곡을 이어서 넣을 수 있습니다', 'Enter to add') : L('Enter 열기 · Shift+Enter 재생목록에 추가', 'Enter to open · Shift+Enter to add to playlist')}</div></div></Modal>
}

function Themes() {
  const ts = useDoc((s) => s.doc.themes), [sel, setSel] = useState(ts[0]?.id), t = ts.find((x) => x.id === sel) ?? ts[0], def = useDoc((s) => s.doc.settings.defaultThemeId)
  const open = (sid: string) => { closeModal(); setUI({ mode: 'edit', target: { type: 'theme', themeId: t.id, slideId: sid } }) }
  const dup = (x: typeof t) => { const id = uid('th'); edit(L('테마 추가', 'Add theme'), (d) => { d.themes.push({ ...structuredClone(x), id, name: x.name + ' 2', slides: x.slides.map((s) => ({ ...structuredClone(s), id: uid('ts') })) }) }); setSel(id) }
  return <Modal title={L('테마', 'Themes')} width={820} height={560} bare><nav className="set-n">{ts.map((x) => <button key={x.id} className={x.id === t.id ? 'on' : ''} onClick={() => setSel(x.id)} onContextMenu={(e) => openMenu(e, [{ label: L('이름 변경…', 'Rename…'), run: () => openModal('prompt', { title: L('테마 이름', 'Theme name'), value: x.name, run: (v: string) => { edit(L('이름 변경', 'Rename'), (d) => { d.themes.find((y) => y.id === x.id)!.name = v }); openModal('themes') } }) }, { label: L('복제', 'Duplicate'), run: () => dup(x) }, { label: L('삭제', 'Delete'), danger: true, disabled: ts.length < 2, run: () => edit(L('테마 삭제', 'Delete theme'), (d) => { d.themes = d.themes.filter((y) => y.id !== x.id) }) }])}><I.theme size={14} /><span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</span>{def === x.id && <I.star size={11} />}</button>)}<div style={{ padding: '10px 2px' }}><Btn className="sm" style={{ width: '100%' }} onClick={() => dup(t)}><I.plus size={12} />{L('새 테마 (복제)', 'New Theme')}</Btn></div></nav>
    <div className="set-b"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className="grow">{t.name}</span><Btn className="sm" disabled={def === t.id} onClick={() => edit('', (d) => { d.settings.defaultThemeId = t.id }, { undo: false })}>{def === t.id ? L('기본 테마', 'Default') : L('기본 테마로', 'Make default')}</Btn></h3><div className="thg" style={{ gridTemplateColumns: '1fr 1fr' }}>{t.slides.map((s) => <button key={s.id} className="thc" onClick={() => open(s.id)}><div className={'pic' + (s.bg ? '' : ' ckb')}><Scaled w={268}><SlideView slide={s} /></Scaled></div><span>{s.name} — {L('눌러서 편집', 'click to edit')}</span></button>)}</div><p className="hint" style={{ marginTop: 16 }}>{L('테마를 고쳐도 이미 만든 슬라이드는 바뀌지 않습니다. 고친 뒤 툴바의 "테마"에서 다시 입히세요. 룩에서 고른 테마는 송출할 때 바로 적용됩니다.', 'Editing a theme does not change existing slides. Reapply from the toolbar. Themes chosen in Looks apply live.')}</p></div></Modal>
}

function Looks() {
  const d = useDoc((s) => s.doc), cur = useLive((s) => s.lookId), [sel, setSel] = useState(cur), l = d.looks.find((x) => x.id === sel) ?? d.looks[0], aud = d.screens.filter((s) => s.kind === 'audience')
  const set = (fn: (x: Look) => void) => edit('', (x) => fn(x.looks.find((y) => y.id === l.id)!), { undo: false })
  return <Modal title={L('룩', 'Looks')} width={860} height={500} bare foot={<><Btn onClick={closeModal}>{L('닫기', 'Close')}</Btn><Btn primary disabled={cur === l.id} onClick={() => setLook(l.id)}>{cur === l.id ? L('사용 중', 'Active') : L('이 룩으로 전환', 'Make Live')}</Btn></>}><nav className="set-n">{d.looks.map((x) => <button key={x.id} className={x.id === l.id ? 'on' : ''} onClick={() => setSel(x.id)}><I.look size={15} /><span className="grow">{x.name}</span>{cur === x.id && <span className="led on" style={{ width: 9, height: 9 }} />}</button>)}<div style={{ padding: '10px 2px', display: 'flex', gap: 6 }}><Btn className="sm" style={{ flex: 1 }} onClick={() => { const id = uid('lk'); edit('', (x) => { x.looks.push({ ...structuredClone(l), id, name: L('새 룩', 'New look') }) }, { undo: false }); setSel(id) }}>{L('추가', 'Add')}</Btn><Btn className="sm" style={{ flex: 1 }} disabled={d.looks.length < 2 || cur === l.id} onClick={() => { edit('', (x) => { x.looks = x.looks.filter((y) => y.id !== l.id) }, { undo: false }); setSel(d.looks.find((x) => x.id !== l.id)!.id) }}>{L('삭제', 'Delete')}</Btn></div></nav>
    <div className="set-b"><Row label={L('이름', 'Name')}><Txt v={l.name} commit={(v) => v.trim() && set((x) => { x.name = v.trim() })} /></Row><table className="tab" style={{ marginTop: 6 }}><thead><tr><th>{L('화면', 'Screen')}</th>{VISUAL_LAYERS.map((k) => <th key={k} className="c">{L(...layerName[k])}</th>)}<th>{L('자막 테마', 'Theme')}</th></tr></thead><tbody>{aud.map((s) => { const c = l.screens[s.id] ?? { layers: {}, themeId: null }; const up = (fn: (y: typeof c) => void) => set((x) => { const y = (x.screens[s.id] ??= { layers: {}, themeId: null }); fn(y) }); return <tr key={s.id}><td><b>{s.name}</b></td>{VISUAL_LAYERS.map((k) => <td key={k} className="c"><Check on={c.layers[k] !== false} set={(v) => up((y) => { y.layers[k] = v })} /></td>)}<td><Sel title={L('자막 테마', 'Theme')} v={c.themeId ?? ''} set={(v) => up((y) => { y.themeId = v || null })} opts={[{ v: '', l: L('슬라이드 그대로', 'As designed') }, ...d.themes.map((t) => ({ v: t.id, l: t.name }))]} /></td></tr> })}</tbody></table><p className="hint" style={{ marginTop: 14 }}>{L('같은 슬라이드를 화면마다 다르게 내보냅니다. 예를 들어 본당은 가운데 큰 글자, 방송은 배경 없이 하단 자막으로 보낼 수 있습니다.', 'Send the same slide differently to each screen, for example centered text in the room and lower thirds for broadcast.')}</p></div></Modal>
}

function MessageModal({ id }: { id: string }) {
  const m = useDoc((s) => s.doc.messages.find((x) => x.id === id)), ts = useDoc((s) => s.doc.timers); if (!m) return null
  const set = (fn: (x: NonNullable<typeof m>) => void, tag = 'msg') => edit(L('메시지 편집', 'Edit message'), (d) => fn(d.messages.find((x) => x.id === id)!), { tag: tag + id })
  const setText = (v: string) => set((x) => { x.text = v; const names = [...new Set([...v.matchAll(/\{([^}]+)\}/g)].map((r) => r[1]))]; x.tokens = names.map((n) => x.tokens.find((k) => k.name === n) ?? { name: n, type: 'text', value: '' }) }, 'mt')
  return <Modal title={L('메시지 편집', 'Edit Message')} width={840} foot={<><Btn onClick={() => { closeModal(); setUI({ mode: 'edit', target: { type: 'message', messageId: id } }) }}>{L('위치와 크기 편집…', 'Edit Position…')}</Btn><span className="grow" /><Btn onClick={() => showMessage(id)}>{L('화면에 띄워 보기', 'Show')}</Btn><Btn primary onClick={closeModal}>{L('완료', 'Done')}</Btn></>}>
    <div className="tl2"><div><Row label={L('이름', 'Name')}><Txt v={m.name} commit={(v) => v.trim() && set((x) => { x.name = v.trim() })} /></Row><Row label={L('문구', 'Text')} top hint={L('바뀌는 자리는 {차량번호}처럼 중괄호로 쓰세요.', 'Use {token} for changing parts.')}><textarea className="ta" rows={3} value={m.text} aria-label={L('문구', 'Text')} onChange={(e) => setText(e.target.value)} /></Row>
      {m.tokens.map((k, i) => <Row key={k.name} label={`{${k.name}}`}><Sel title={L('종류', 'Type')} v={k.type} set={(v) => set((x) => { x.tokens[i].type = v as any; if (v === 'timer') x.tokens[i].timerId ??= ts[0]?.id })} opts={[{ v: 'text', l: L('글자', 'Text') }, { v: 'timer', l: L('타이머', 'Timer') }, { v: 'clock', l: L('현재 시각', 'Clock') }]} />{k.type === 'text' ? <Txt v={k.value} style={{ flex: 1 }} aria-label={L('기본값', 'Default')} placeholder={L('기본값', 'Default')} set={(v) => set((x) => { x.tokens[i].value = v })} /> : k.type === 'timer' ? <Sel title={L('타이머', 'Timer')} v={k.timerId ?? ''} set={(v) => set((x) => { x.tokens[i].timerId = v })} opts={ts.map((t) => ({ v: t.id, l: t.name }))} /> : null}</Row>)}
      <Row label={L('자동 숨김', 'Auto hide')}><Num title={L('자동 숨김', 'Auto hide')} v={m.hideAfter} set={(v) => set((x) => { x.hideAfter = v })} min={0} max={3600} unit={L('초', 's')} w={78} /><span className="lb">{L('0이면 계속 표시', '0 = never')}</span></Row><Row label={L('흐르는 자막', 'Ticker')}><Check on={m.ticker} set={(v) => set((x) => { x.ticker = v })} />{m.ticker && <Range title={L('속도', 'Speed')} v={m.speed} set={(v) => set((x) => { x.speed = v })} min={60} max={500} step={10} />}</Row><Row label={L('바탕', 'Box')}><Check on={m.el.fill !== 'none'} set={(v) => set((x) => { x.el.fill = v ? 'solid' : 'none' })} />{m.el.fill !== 'none' && <Color v={m.el.color} set={(v) => set((x) => { x.el.color = v })} alpha />}</Row></div>
      <div><TextControls ts={m.el.ts!} set={(p) => set((x) => { Object.assign(x.el.ts!, p) }, 'mts')} /></div></div></Modal>
}
function MacroModal({ id }: { id: string }) {
  const d = useDoc((s) => s.doc), m = d.macros.find((x) => x.id === id); if (!m) return null
  const set = (fn: (x: NonNullable<typeof m>) => void) => edit(L('매크로 편집', 'Edit macro'), (x) => fn(x.macros.find((y) => y.id === id)!), { tag: 'mc' + id })
  return <Modal title={L('매크로 편집', 'Edit Macro')} width={480} foot={<Btn primary onClick={closeModal}>{L('완료', 'Done')}</Btn>}><Row label={L('이름', 'Name')}><Txt v={m.name} style={{ flex: 1 }} commit={(v) => v.trim() && set((x) => { x.name = v.trim() })} /><Color v={m.color} set={(v) => set((x) => { x.color = v })} /></Row><h4 style={{ margin: '16px 0 6px', display: 'flex', alignItems: 'center' }}><span className="grow">{L('실행할 동작 (위에서부터)', 'Actions')}</span><Btn className="sm" onClick={(e) => menuFrom(e, actionMenu(d, (a) => set((x) => { x.actions.push(a) })).filter((x) => x.label !== L('매크로', 'Macro')))}><I.plus size={12} />{L('추가', 'Add')}</Btn></h4><table className="tab"><tbody>{m.actions.map((a, i) => <tr key={a.id}><td>{actionText(a, d)}</td><td style={{ width: 84, textAlign: 'right' }}><IB title={L('위로', 'Up')} disabled={!i} onClick={() => set((x) => { x.actions.splice(i - 1, 0, ...x.actions.splice(i, 1)) })}><I.up size={12} /></IB><IB title={L('삭제', 'Delete')} onClick={() => set((x) => { x.actions.splice(i, 1) })}><I.x size={12} /></IB></td></tr>)}</tbody></table>{!m.actions.length && <p className="hint">{L('아직 동작이 없습니다.', 'No actions yet.')}</p>}</Modal>
}
function PresInfo({ id }: { id: string }) {
  const p = useDoc((s) => s.doc.presentations[id]); if (!p) return null
  const S = (k: 'author' | 'copyright' | 'number' | 'key', l: string, ph = '') => <Row label={l}><Txt v={p.song?.[k] ?? ''} placeholder={ph} commit={(v) => editPres(L('곡 정보', 'Song info'), id, (x) => { x.song = { ...x.song, [k]: v.trim() || undefined } })} /></Row>
  return <Modal title={L('곡 정보', 'Song Info')} width={500} foot={<Btn primary onClick={closeModal}>{L('완료', 'Done')}</Btn>}><Row label={L('제목', 'Title')}><Txt v={p.name} commit={(v) => v.trim() && editPres(L('이름 변경', 'Rename'), id, (x) => { x.name = v.trim() })} /></Row>{S('author', L('작사·작곡', 'Author'))}{S('number', L('번호', 'Number'), L('새찬송가 305장, CCLI 번호 등', 'CCLI number'))}{S('copyright', L('저작권', 'Copyright'))}{S('key', L('조', 'Key'), 'G')}<Row label={L('메모', 'Notes')} top><textarea className="ta" rows={4} defaultValue={p.notes ?? ''} aria-label={L('메모', 'Notes')} onBlur={(e) => { const v = e.target.value; if (v !== (p.notes ?? '')) editPres(L('메모', 'Notes'), id, (x) => { x.notes = v || undefined }) }} /></Row><p className="hint" style={{ textAlign: 'right' }}>{L('마지막 수정', 'Modified')} {new Date(p.updated).toLocaleString('ko-KR')}</p></Modal>
}
function Notes({ presId, slideId }: { presId: string; slideId: string }) {
  const s = getPres(presId) && findSlide(getPres(presId)!, slideId)?.s, [v, setV] = useState(s?.notes ?? '')
  const go = () => { editSlides(L('메모', 'Notes'), presId, [slideId], (x) => { x.notes = v.trim() || undefined }); closeModal() }
  return <Modal title={L('슬라이드 메모', 'Slide Notes')} width={460} foot={<><Btn onClick={closeModal}>{L('취소', 'Cancel')}</Btn><Btn primary onClick={go}>{L('저장', 'Save')}</Btn></>}><textarea className="ta" data-focus autoFocus rows={7} value={v} onChange={(e) => setV(e.target.value)} placeholder={L('스테이지 화면에만 보이는 메모입니다.', 'Shown only on stage screens.')} aria-label={L('메모', 'Notes')} /></Modal>
}
function MediaInfo({ id }: { id: string }) {
  const m = useDoc((s) => s.doc.media[id]); if (!m) return null
  const set = (p: Partial<typeof m>) => { setMedia(id, p, 'mi' + Object.keys(p)); const L0 = useLive.getState(); for (const k of ['media', 'annMedia', 'audio'] as const) if (L0[k]?.media.id === id) useLive.setState({ [k]: { ...L0[k]!, media: { ...L0[k]!.media, ...p } } } as any) }
  return <Modal title={m.name} width={460} foot={<Btn primary onClick={closeModal}>{L('완료', 'Done')}</Btn>}>{(m.kind === 'video' || m.kind === 'audio') && <><Row label={L('음량', 'Volume')}><Range title={L('음량', 'Volume')} v={m.volume} set={(v) => set({ volume: v })} /><span style={{ width: 38 }}>{Math.round(m.volume * 100)}%</span></Row><Row label={L('반복 재생', 'Loop')}><Check on={m.loop} set={(v) => set({ loop: v })} /></Row></>}{(m.kind === 'video' || m.kind === 'image') && <><Row label={L('화면 맞춤', 'Scaling')}><Sel title={L('화면 맞춤', 'Scaling')} v={m.fit} set={(v) => set({ fit: v as any })} opts={[{ v: 'cover', l: L('꽉 채우기', 'Fill') }, { v: 'contain', l: L('전체 보이기', 'Fit') }, { v: 'fill', l: L('늘이기', 'Stretch') }]} /></Row><Row label={L('어둡게', 'Darken')} hint={L('배경이 밝아 글자가 안 보일 때 쓰세요.', 'Helps text stand out.')}><Range title={L('어둡게', 'Darken')} v={m.dim ?? 0} set={(v) => set({ dim: v })} max={0.9} /></Row><Row label={L('흐리게', 'Blur')}><Range title={L('흐리게', 'Blur')} v={m.blur ?? 0} set={(v) => set({ blur: v })} min={0} max={60} step={1} /></Row></>}<Row label={L('정보', 'Info')}><span className="lb">{[m.w && `${m.w}×${m.h}`, m.duration && ms(m.duration)].filter(Boolean).join(' · ') || '–'}</span></Row><Row label={L('파일', 'File')}><span className="lb" style={{ overflowWrap: 'anywhere', whiteSpace: 'normal', flex: 1 }}>{m.src.startsWith('file:') ? m.src.slice(5) : m.src.startsWith('builtin:') ? L('기본 제공', 'Built in') : m.src.startsWith('#') ? m.src : L('이 브라우저에 저장됨', 'Stored in browser')}</span></Row></Modal>
}
function Export({ kind, ids }: { kind: 'bundle' | 'images'; ids?: string[] }) {
  const d = useDoc((s) => s.doc), [sel, setSel] = useState<string[]>(ids ?? (ui().presId && d.presentations[ui().presId!] ? [ui().presId!] : [])), [busy, setBusy] = useState(''), [q, setQ] = useState('')
  const go = async () => {
    const l = sel.map((i) => d.presentations[i]).filter(Boolean); if (!l.length || !native) return
    try {
      if (kind === 'bundle') { setBusy(L('묶는 중…', 'Bundling…')); const { makeBundle } = await import('../lib/import'); const b = await makeBundle(sel); const p = await native.saveFile({ name: (l.length === 1 ? l[0].name : L('Selah 묶음', 'Selah bundle')).replace(/[\\/:*?"<>|]/g, '_') + '.selah', filters: [{ name: 'Selah', extensions: ['selah'] }] }, b.slice().buffer as ArrayBuffer); if (p) { closeModal(); toast(L('내보냈습니다', 'Exported'), 'ok') } }
      else {
        const dir = await native.pickFolder(L('이미지를 저장할 폴더', 'Folder for images')); if (!dir) return
        const base = buildPacket(d, { ...useLive.getState(), slide: null, ann: null, media: null, annMedia: null, props: [], messages: [], input: null, audienceOn: true })
        let n = 0; const total = l.reduce((a, p) => a + flatten(p).length, 0)
        for (const p of l) for (const f of flatten(p)) {
          setBusy(`${++n} / ${total}`); const a = f.slide.actions.find((x) => x.type === 'media'), m = a?.type === 'media' ? d.media[a.mediaId] : undefined
          const pk: Packet = { ...base, slide: { key: n, slide: f.slide, transition: { type: 'cut', ms: 0 }, name: p.name, group: '', color: '', pos: 0, total: 1 }, media: m && m.kind !== 'audio' ? { key: n, media: m, playing: false, anchor: 0, pos: 1 } : null, look: null, themes: [], mediaTransition: { type: 'cut', ms: 0 }, screens: [{ id: 'export', name: '', kind: 'audience', target: '', w: 1920, h: 1080, bg: '#000000' }] }
          const [png] = await native.renderSlides([JSON.stringify(pk)], 1920, 1080); await native.writeInFolder(dir, `${p.name.replace(/[\\/:*?"<>|]/g, '_')} ${String(f.pos + 1).padStart(3, '0')}.png`, png)
        }
        closeModal(); toast(L(`이미지 ${n}장을 저장했습니다`, `Saved ${n} images`), 'ok')
      }
    } catch (e: any) { toast(e.message ?? String(e), 'error') } finally { setBusy('') }
  }
  return <Modal title={kind === 'bundle' ? L('묶음 파일로 내보내기', 'Export as Bundle') : L('이미지로 내보내기', 'Export as Images')} width={480} height={480} foot={<><span className="grow lb">{busy || L(`${sel.length}개 선택`, `${sel.length} selected`)}</span><Btn onClick={closeModal}>{L('취소', 'Cancel')}</Btn><Btn primary disabled={!sel.length || !!busy} onClick={go}>{L('내보내기…', 'Export…')}</Btn></>}><input className="inp" placeholder={L('필터', 'Filter')} aria-label={L('필터', 'Filter')} value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />{Object.values(d.presentations).filter((p) => match(p.name, q)).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map((p) => <div key={p.id} style={{ padding: '4px 2px' }}><Check on={sel.includes(p.id)} set={(v) => setSel(v ? [...sel, p.id] : sel.filter((x) => x !== p.id))}>{p.name}</Check></div>)}</Modal>
}
function KeysHelp() {
  const k = useDoc((s) => s.doc.settings.keys), g = useGeneral()
  if (g) return <Modal title={L('단축키', 'Keyboard Shortcuts')} width={560} foot={<Btn primary onClick={closeModal}>{L('닫기', 'Close')}</Btn>}><div className="kbd-t">{([['F5', '쇼: 처음부터', 'Start from beginning'], ['Shift+F5', '쇼: 현재 슬라이드부터', 'Start from current'], ['Escape', '쇼 끝내기', 'End show'], ['Space', '다음 슬라이드', 'Next slide'], ['ArrowLeft', '이전 슬라이드', 'Previous slide'], ['.', '화면 검게 / 되돌리기', 'Black screen'], ['F1', '화면 모두 지우기', 'Clear all'], ['Mod+N', '새로 만들기', 'New'], ['Mod+B', '성경', 'Bible'], ['Mod+F', '찾기', 'Find'], ['Mod+Z', '실행 취소', 'Undo'], ['Mod+D', '복제', 'Duplicate'], ['Mod+S', '저장', 'Save']] as const).map(([x, a, b]) => <div key={x}><span>{L(a, b)}</span><kbd>{x === 'Escape' ? 'Esc' : keyLabel(x)}</kbd></div>)}</div></Modal>
  return <Modal title={L('단축키', 'Keyboard Shortcuts')} width={640} foot={<><Btn onClick={() => openModal('settings', { tab: 'keys' })}>{L('바꾸기…', 'Customize…')}</Btn><Btn primary onClick={closeModal}>{L('닫기', 'Close')}</Btn></>}><div className="kbd-t">{KEY_NAMES.filter(([x]) => k[x]).map(([x, a, b]) => <div key={x}><span>{L(a, b)}</span><kbd>{keyLabel(k[x])}</kbd></div>)}<div><span>{L('그룹으로 이동', 'Jump to group')}</span><kbd>A · S · C · B …</kbd></div><div><span>{L('여러 장 선택', 'Multi-select')}</span><kbd>{keyLabel('Mod')}+{L('클릭', 'click')}</kbd></div></div></Modal>
}
export function Modals() {
  const m = useUI((s) => s.modal); if (!m) return null
  const p = m.props ?? {}
  switch (m.type) {
    case 'setup': return <Setup />
    case 'confirm': return <Confirm {...p} />; case 'prompt': return <Prompt {...p} />; case 'newPres': return <NewPres {...p} />; case 'bulk': return <BulkSongs />; case 'folder': return <FolderImport {...p} />; case 'search': return <Search key={String(p.add)} {...p} />; case 'themes': return <Themes />; case 'looks': return <Looks />
    case 'message': return <MessageModal {...p} />; case 'macro': return <MacroModal {...p} />; case 'presInfo': return <PresInfo {...p} />; case 'notes': return <Notes {...p} />; case 'mediaInfo': return <MediaInfo {...p} />; case 'export': return <Export {...p} />; case 'keys': return <KeysHelp />; case 'settings': return <SettingsModal key={p.tab} {...p} />
  }
  return null
}
