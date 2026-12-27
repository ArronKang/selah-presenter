import { useEffect, useMemo, useRef, useState } from 'react'
import { I } from '../ui/icons'
import { Btn, Check, Empty, IB, Num, Seg, Sel, menuFrom, useSize } from '../ui/base'
import { edit, useDoc } from '../store/doc'
import { setUI, toast, useUI } from '../store/ui'
import { BOOKS, BUILTIN, biblePresentation, bibleSlides, forgetBible, loadBible, parseBibleFile, parseRefs, refLabel, searchBible, verseText, versesOf, type Bible, type Verse } from '../lib/bible'
import { addPresentations, curPlaylist, themeOf, uniqueName } from '../store/ops'
import { chooseFiles, setMode } from '../store/commands'
import { setAdhoc, trigger, useLive } from '../store/live'
import { useGeneral } from '../store/mode'
import { L } from '../lib/i18n'
import { Thumb } from '../ui/Thumb'
import { native } from '../lib/bridge'
import { idbPutMany } from '../lib/idb'
import { decodeText } from '../lib/import'
import type { Settings } from '../model/types'

export const userBibles = (): { id: string; name: string; lang: string }[] => { try { return JSON.parse(localStorage.getItem('selah-bibles') ?? '[]') } catch { return [] } }
export async function importBible(): Promise<string | null> {
  const [f] = await chooseFiles('.json,.txt,.csv', false)
  if (!f) return null
  try {
    const b = parseBibleFile(f.name.normalize('NFC'), decodeText(new Uint8Array(await f.arrayBuffer())))
    const e = { ['bible_' + b.id]: JSON.stringify(b) }
    native ? await native.storage.put(e) : await idbPutMany(e)
    localStorage.setItem('selah-bibles', JSON.stringify([...userBibles(), { id: b.id, name: b.name, lang: b.lang }]))
    toast(L(`역본 "${b.name}"을(를) 추가했습니다`, `Added "${b.name}"`), 'ok'); return b.id
  } catch (e: any) { toast(e.message ?? String(e), 'error'); return null }
}
export async function removeBible(id: string) {
  localStorage.setItem('selah-bibles', JSON.stringify(userBibles().filter((b) => b.id !== id)))
  const e = { ['bible_' + id]: null }; native ? await native.storage.put(e) : await idbPutMany(e); forgetBible(id)
  edit('', (d) => { d.settings.bible.versions = d.settings.bible.versions.filter((v) => v !== id); if (!d.settings.bible.versions.length) d.settings.bible.versions = ['krv'] }, { undo: false })
}

export function BibleView() {
  const o = useDoc((s) => s.doc.settings.bible), d = useDoc((s) => s.doc), last = useUI((s) => s.lastBible), liveId = useLive((s) => s.slide?.slideId)
  const [q, setQ] = useState(last || '요한복음 3:16-18'), [bibles, setB] = useState<Bible[]>([]), [mode, setM] = useState<'ref' | 'text'>('ref'), [nav, setNav] = useState<{ b: number; c: number; v1: number; v2: number }>({ b: 42, c: 3, v1: 16, v2: 18 }), [verses, setV] = useState<Verse[]>([]), [err, setErr] = useState('')
  const [ref, sz] = useSize<HTMLDivElement>(), input = useRef<HTMLInputElement>(null), [ver, setVer] = useState(0), drag = useRef<number | null>(null)
  const set = (p: Partial<Settings['bible']>) => edit('', (x) => { Object.assign(x.settings.bible, p) }, { undo: false })
  const vs = o.versions.join()
  useEffect(() => { let ok = true; Promise.all(o.versions.map((v) => loadBible(v).catch(() => null))).then((l) => { if (ok) setB(l.filter((x): x is Bible => !!x)) }); return () => { ok = false } }, [vs, ver])
  useEffect(() => { input.current?.focus(); input.current?.select() }, [])
  const main = bibles[0]
  const hits = useMemo(() => (mode === 'text' && main && q.trim().length > 1 ? searchBible(main, q) : []), [mode, main, q])
  const lookup = (s: string) => {
    if (!main) return
    const r = parseRefs(s, main)
    if (!r.length) { if (s.trim() && /[가-힣a-z]/i.test(s)) setErr(L('장절을 찾지 못했습니다. "요 3:16"처럼 쓰거나 본문 검색으로 바꿔 보세요.', 'Reference not found.')); return }
    setErr(''); const v = versesOf(main, r).slice(0, 400); setV(v); setNav({ b: r[0].book, c: r[0].c1, v1: r[0].v1, v2: r[0].c1 === r[0].c2 ? r[0].v2 : 999 }); setUI({ lastBible: s })
  }
  // 본문을 읽는 동안 친 글자를 옛 구절이 덮어쓰지 않도록, 입력란의 지금 값으로 찾는다
  const typed = useRef(q)
  useEffect(() => { if (main && mode === 'ref') lookup(typed.current) }, [main])
  const pickNav = (b: number, c: number, v1: number, v2: number) => { const s = `${BOOKS[b][0]} ${c}:${v1}${v2 > v1 ? '-' + v2 : ''}`; setNav({ b, c, v1, v2 }); setM('ref'); typed.current = s; setQ(s); if (main) { setV(versesOf(main, [{ book: b, c1: c, v1, c2: c, v2 }])); setErr(''); setUI({ lastBible: s }) } }
  const theme = themeOf(o.themeId)
  const made = useMemo(() => (main && verses.length ? bibleSlides(verses, bibles, o, theme) : { slides: [], verses: [] }), [verses, bibles, o, theme])
  const adhoc = useMemo(() => { if (!made.slides.length) return null; const p = biblePresentation(refLabel(verses), 'adhoc', made.slides, made.verses, o.mediaId); p.id = 'adhoc-bible'; return p }, [made])
  const g = useGeneral()
  const go = (i: number) => { if (!adhoc) return;  setAdhoc(adhoc); trigger(adhoc.id, made.slides[i].id, { itemId: null, arrangementId: null, pos: i }) }
  const save = (toPl: boolean) => {
    if (!made.slides.length) return
    const lib = o.libraryId && d.libraries.some((l) => l.id === o.libraryId) ? o.libraryId : (d.libraries.find((l) => l.name === '성경') ?? d.libraries[0]).id
    const f = bibleSlides(verses, bibles, o, theme), p = biblePresentation(uniqueName(refLabel(verses)), lib, f.slides, f.verses, o.mediaId)
    addPresentations([p], { toPlaylist: toPl }); setMode('show'); toast(L(`"${p.name}"을(를) 만들었습니다`, `Created "${p.name}"`), 'ok')
  }
  const all = [...BUILTIN, ...userBibles()], n = Math.max(1, Math.round((sz.w - 30) / 224)), w = Math.max(120, Math.floor((sz.w - 44 - 14 * (n - 1)) / n)), pl = curPlaylist()
  const ch = main?.books[nav.b] ?? [], vn = ch[nav.c - 1]?.length ?? 0
  return <div className="bi" data-bible><div className="bi-l">
    <div className="fgp"><span className="lb">{L('역본', 'Translation')}</span><Sel title={L('역본', 'Translation')} style={{ width: '100%' }} v={o.versions[0]} set={(v) => set({ versions: [v, ...o.versions.slice(1).filter((x) => x !== v)] })} opts={all.map((b) => ({ v: b.id, l: b.name }))} /></div>
    <div className="fgp"><span className="lb">{L('함께 보일 역본', 'Second translation')}</span><Sel title={L('함께 보일 역본', 'Second translation')} style={{ width: '100%' }} v={o.versions[1] ?? ''} set={(v) => set({ versions: v ? [o.versions[0], v] : [o.versions[0]] })} opts={[{ v: '', l: L('없음', 'None') }, ...all.filter((b) => b.id !== o.versions[0]).map((b) => ({ v: b.id, l: b.name }))]} /></div>
    <Btn className="sm" style={{ width: '100%', marginBottom: 14 }} onClick={async () => { const id = await importBible(); if (id) { set({ versions: [id, ...o.versions.slice(0, 1)] }); setVer(ver + 1) } }}>{L('다른 역본 가져오기…', 'Import Translation…')}</Btn>
    <div className="fgp"><span className="lb">{L('슬라이드마다', 'Verses per slide')}</span><Num title={L('슬라이드당 절 수', 'Verses per slide')} v={o.perSlide} set={(v) => set({ perSlide: Math.round(v) })} min={1} max={20} unit={L('절', '')} w={78} /></div>
    {!g && <><div className="fgp"><span className="lb">{L('긴 절 나누기 (글자 수, 0은 안 나눔)', 'Split long verses (chars, 0 = off)')}</span><Num title={L('긴 절 나누기', 'Split long verses')} v={o.maxChars} set={(v) => set({ maxChars: Math.round(v) })} min={0} max={500} step={10} w={78} /></div>
    <div className="fgp"><Check on={o.showNumbers} set={(v) => set({ showNumbers: v })}>{L('절 번호 표시', 'Show verse numbers')}</Check></div><div className="fgp"><Check on={o.showVersion} set={(v) => set({ showVersion: v })}>{L('역본 이름 표시', 'Show translation name')}</Check></div>
    <div className="fgp"><span className="lb">{L('구절 표시', 'Reference')}</span><Seg v={o.refMode} set={(v) => set({ refMode: v })} opts={[{ v: 'each', l: L('모든 장', 'Each') }, { v: 'last', l: L('마지막만', 'Last') }, { v: 'none', l: L('안 함', 'None') }]} /></div></>}
    <div className="fgp"><span className="lb">{L('테마', 'Theme')}</span><Sel title={L('테마', 'Theme')} style={{ width: '100%' }} v={o.themeId ?? ''} set={(v) => set({ themeId: v })} opts={d.themes.map((t) => ({ v: t.id, l: t.name }))} /></div>
    <div className="fgp"><span className="lb">{L('배경 미디어', 'Background')}</span><Sel title={L('배경 미디어', 'Background')} style={{ width: '100%' }} v={o.mediaId ?? ''} set={(v) => set({ mediaId: v || null })} opts={[{ v: '', l: L('지금 배경 유지', 'Keep current') }, ...d.mediaPlaylists.flatMap((p) => p.mediaIds.filter((i) => d.media[i]).map((i) => ({ v: i, l: d.media[i].name, g: p.name })))]} /></div></div>
    <div className="bi-c"><div className="bi-q"><Seg v={mode} set={(v) => { setM(v); setErr(''); input.current?.focus() }} opts={[{ v: 'ref', l: L('장절', 'Reference') }, { v: 'text', l: L('본문 검색', 'Text') }]} /><label className="big"><I.search size={16} /><input ref={input} value={q} aria-label={L('성경 검색', 'Bible search')} placeholder={mode === 'ref' ? L('요 3:16-18, 시 23, 롬 8:1,28', 'John 3:16-18') : L('찾을 말 (예: 사랑 은혜)', 'Words to find')} onChange={(e) => { typed.current = e.target.value; setQ(e.target.value); if (mode === 'ref') { setErr(''); if (main) { const r = parseRefs(e.target.value, main); if (r.length) { const v = versesOf(main, r).slice(0, 400); setV(v); setNav({ b: r[0].book, c: r[0].c1, v1: r[0].v1, v2: r[0].c1 === r[0].c2 ? r[0].v2 : 999 }); setUI({ lastBible: e.target.value }) } } } }}
      onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') { if (mode === 'ref') { lookup(q); if (e.shiftKey || e.metaKey || e.ctrlKey) go(0) } else if (hits[0]) { const h = hits[0]; pickNav(h.b, h.c, h.v, h.v) } } }} /></label>
      <Btn primary disabled={!made.slides.length} onClick={() => go(0)} title="Ctrl/⌘+Enter">{L('바로 송출', 'Go Live')}</Btn><Btn disabled={!made.slides.length} onClick={(e) => (pl ? menuFrom(e, [{ label: L(`"${pl.name}"에 넣기`, `Add to "${pl.name}"`), run: () => save(true) }, { label: L('라이브러리에만 저장', 'Save to Library only'), run: () => save(false) }]) : save(false))}>{g ? L('슬라이드로 만들기', 'Make Slides') : L('저장', 'Save')}{pl && ' ▾'}</Btn><IB title={L('성경 닫기', 'Close')} onClick={() => setMode('show')}><I.x size={14} /></IB></div>
      {mode === 'ref' ? <><div className="bi-nav"><div className="books">{BOOKS.map((b, i) => <button key={i} title={b[0]} className={(i > 38 ? 'nt' : '') + (nav.b === i ? ' on' : '')} onClick={() => pickNav(i, 1, 1, main?.books[i]?.[0]?.length ?? 1)}>{main?.lang === 'en' ? b[3].split(' ')[0] : b[1]}</button>)}</div>
        <div className="nums" aria-label={L('장', 'Chapter')}>{ch.map((x, i) => <button key={i} className={nav.c === i + 1 ? 'on' : ''} onClick={() => pickNav(nav.b, i + 1, 1, x.length)}>{i + 1}</button>)}</div>
        <div className="nums" aria-label={L('절', 'Verse')} onPointerLeave={() => { drag.current = null }} onPointerUp={() => { drag.current = null }}>{Array.from({ length: vn }, (_, i) => i + 1).map((v) => <button key={v} className={v >= nav.v1 && v <= nav.v2 ? 'on' : ''} onPointerDown={(e) => { if (e.shiftKey) return pickNav(nav.b, nav.c, Math.min(nav.v1, v), Math.max(nav.v1, v)); drag.current = v; pickNav(nav.b, nav.c, v, v) }} onPointerEnter={() => { if (drag.current) pickNav(nav.b, nav.c, Math.min(drag.current, v), Math.max(drag.current, v)) }}>{v}</button>)}</div></div>
        <div className="bi-r" ref={ref}>{err ? <Empty title={err} /> : !main ? <Empty title={L('성경을 불러오는 중입니다…', 'Loading…')} /> : <div className="gr" style={{ gridTemplateColumns: `repeat(auto-fill, ${w}px)` }}>{made.slides.map((s, i) => <div key={s.id} data-verse={refLabel(made.verses[i])} role="button" className={'sl' + (liveId === s.id ? ' live' : '')} style={{ width: w + 8, contentVisibility: 'auto', containIntrinsicSize: `auto ${w * 0.5625 + 25}px` } as any} onClick={() => go(i)}><div className="pic"><Thumb bg={g ? null : undefined} slide={s} w={w} /></div><div className="lbl" style={{ background: '#2d6a4f' }}><b>{i + 1}</b><span className="g">{refLabel(made.verses[i], main.lang === 'en')}</span></div></div>)}</div>}</div></>
        : <div className="bi-r"><div style={{ padding: '8px 14px', color: '#aaa', fontSize: 12 }}>{q.trim().length > 1 ? L(`${hits.length}${hits.length >= 300 ? '개 이상' : '개'} 구절`, `${hits.length} verses`) : L('두 글자 이상 입력하세요. 여러 낱말은 띄어 쓰면 모두 들어간 구절을 찾습니다.', 'Type two or more characters.')}</div>{main && hits.map((h) => <button key={`${h.b}-${h.c}-${h.v}`} className="hit-r" onClick={() => pickNav(h.b, h.c, h.v, h.v)}><b>{refLabel([h], main.lang === 'en', true)}</b><span><Mark t={verseText(main, h)} q={q} /></span></button>)}</div>}
    </div></div>
}
function Mark({ t, q }: { t: string; q: string }) {
  const ws = q.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); if (!ws.length) return <>{t}</>
  return <>{t.split(new RegExp(`(${ws.join('|')})`, 'gi')).map((x, i) => (i % 2 ? <mark key={i}>{x}</mark> : x))}</>
}
