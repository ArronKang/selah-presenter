import { StillCtx } from '../render/ctx'
import { useLite } from '../store/mode'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { I, PlIcon, type IconName } from '../ui/icons'
import { Btn, Check, Color, Empty, IB, InlineEdit, Num, Range, Sel, Split, Txt, menuFrom, openMenu, startDrag, useSize } from '../ui/base'
import { doc, edit, useDoc } from '../store/doc'
import { openModal, setUI, ui, useUI, layerName, type Panel } from '../store/ui'
import { clear, clearAll, hideMessage, layerActive, live, nextAudio, playPause, runMacro, seek, setLayout, setLoop, setStageMessage, showMessage, skip, timerOp, toEnd, toggleProp, triggerMedia, useLive, usePacketStore, type Deck } from '../store/live'
import { levels } from '../store/audio'
import { ScreenBox } from '../render/OutputView'
import { messageText } from '../render/OutputView'
import { Scaled, SlideView } from '../render/SlideView'
import { PacketCtx, useNow } from '../render/ctx'
import { hms, ms, parseDur, playPos, tc, timerText, timerValue } from '../lib/time'
import { LAYERS, type LayerKey, type Timer, type Message } from '../model/types'
import { L } from '../lib/i18n'
import { flatten, mediaBefore } from '../model/flow'
import { blackout, useGeneral } from '../store/mode'
import { COMMANDS } from '../store/commands'
import { Thumb } from '../ui/Thumb'
import { uid, el, textEl } from '../model/make'
import { BinTree, binMenu, mediaMenu } from './MediaBin'
import { actionMenu, actionText } from './SlideGrid'

const LI: Record<LayerKey, IconName> = { audio: 'note', messages: 'plane', props: 'layers', announcements: 'horn', slide: 'slide', media: 'media', input: 'cam' }

function Meter() {
  const r = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0, idle = false; const pk = [0, 0]
    const f = () => { const v = levels(), z = !v[0] && !v[1] && pk[0] <= 0 && pk[1] <= 0; if (z && idle) return; idle = z; r.current?.childNodes.forEach((n, i) => { pk[i] = Math.max(v[i], pk[i] - 0.06); (n as HTMLElement).style.setProperty('--h', `${(1 - pk[i]) * 100}%`) }) }
    id = window.setInterval(f, 50)
    return () => clearInterval(id)
  }, [])
  return <div className="vu" ref={r}><i /><i /></div>
}
function Preview({ w }: { w: number }) {
  const lite = useLite()
  const packet = usePacketStore((s) => s.packet), sid = useUI((s) => s.previewScreen), L0 = useLive()
  const screens = useDoc((s) => s.doc.screens), scr = screens.find((s) => s.id === sid) ?? screens[0]
  const pw = w - 26 - 40, ratio = scr ? scr.h / scr.w : 0.5625, side = scr?.rotate === 90 || scr?.rotate === 270
  const ph = Math.round(pw * 0.5625) + 22
  let vw = pw, vh = pw * (side ? 1 / ratio : ratio)
  if (vh > ph) { vw = (vw * ph) / vh; vh = ph }
  const any = LAYERS.some((l) => layerActive(L0, l))
  const off = scr?.kind === 'stage' ? !L0.stageOn : !L0.audienceOn
  return <>
    <div className="pv" style={{ height: ph }}>
      <div className={'scr' + (scr?.bg === 'transparent' ? ' ckb' : '')} style={{ width: pw, height: ph }} data-preview>{packet && scr && <StillCtx.Provider value={lite}><ScreenBox packet={packet} screen={scr} w={vw} h={vh} black={false} /></StillCtx.Provider>}<Meter /></div>
      <button className={'clr-all' + (any ? ' on' : '')} title={L('모두 지우기 (F1)', 'Clear All (F1)')} aria-label={L('모두 지우기', 'Clear All')} onClick={clearAll}><span><I.x size={11} /></span></button>
      <div className="lys">{LAYERS.map((l) => { const Ic = I[LI[l]]; return <button key={l} className={layerActive(L0, l) ? 'on' : ''} data-layer={l} title={L(layerName[l][0] + ' 지우기', 'Clear ' + layerName[l][1])} aria-label={L(layerName[l][0] + ' 지우기', 'Clear ' + layerName[l][1])} onClick={() => clear(l)}><Ic size={17} /></button> })}</div>
    </div>
    <div className="pvn"><button onClick={(e) => menuFrom(e, [...screens.map((s) => ({ label: s.name, checked: s.id === scr?.id, icon: s.kind === 'stage' ? <I.stage size={13} /> : <I.monitor size={13} />, run: () => setUI({ previewScreen: s.id }) })), { sep: true }, { label: L('화면 구성…', 'Configure Screens…'), run: () => openModal('settings', { tab: 'screens' }) }])}>{scr?.name} <I.down size={9} /></button>{off && <span className="off">{L('화면 꺼짐', 'Output off')}</span>}</div>
  </>
}

/** 일반 모드: 같은 자리의 미리보기에 이름표와 넘기기 버튼, 다음 슬라이드를 더했다 */
function Presenter({ w }: { w: number }) {
  const lite = useLite()
  const packet = usePacketStore((s) => s.packet), S = useLive(), d = useDoc((s) => s.doc), scr = d.screens.find((s) => s.kind === 'audience') ?? d.screens[0]
  const pw = w - 54, ph = Math.round(pw * 0.5625); let vw = pw, vh = scr ? (pw * scr.h) / scr.w : ph
  if (scr?.rotate === 90 || scr?.rotate === 270) vh = pw * (scr.w / scr.h)
  if (vh > ph) { vw = (vw * ph) / vh; vh = ph }
  const p = S.slide && (d.presentations[S.slide.presId] ?? S.adhoc[S.slide.presId]), flat = p ? flatten(p, S.slide!.arrangementId) : [], cur = flat[S.slide?.pos ?? -1], nx = flat.slice((S.slide?.pos ?? 0) + 1).find((f) => !f.slide.disabled)
  const any = LAYERS.some((l) => layerActive(S, l)), main: [LayerKey, string, string][] = [['slide', '글자', 'Text'], ['media', '배경', 'BG'], ['audio', '소리', 'Audio']]
  const more = LAYERS.filter((l) => !main.some((m) => m[0] === l) && layerActive(S, l)).map((l): [LayerKey, string, string] => [l, layerName[l][0], layerName[l][1]])
  return <div className="prs">
    <div className="pv" style={{ height: ph }}>
      <div className={'scr' + (scr?.bg === 'transparent' ? ' ckb' : '')} style={{ width: pw, height: ph }} data-preview>{packet && scr && <StillCtx.Provider value={lite}><ScreenBox packet={packet} screen={scr} w={vw} h={vh} black={false} /></StillCtx.Provider>}</div>
      <div className="lys big"><button className={any ? 'on' : ''} title={L('모두 지우기 (F1)', 'Clear All (F1)')} onClick={clearAll}><I.x size={13} /><span>{L('모두', 'All')}</span></button>{[...main, ...more].map(([l, a, b]) => { const Ic = I[LI[l]]; return <button key={l} className={layerActive(S, l) ? 'on' : ''} data-layer={l} title={L(a + ' 지우기', 'Clear ' + b)} onClick={() => clear(l)}><Ic size={15} /><span>{L(a, b)}</span></button> })}</div>
    </div>
    <div className="pvn"><span>{p ? `${p.name} · ${(S.slide?.pos ?? 0) + 1}/${flat.length}` : L('슬라이드를 누르면 여기에 나타납니다', 'Click a slide to show it here')}</span>{!S.audienceOn && <span className="off">{L('청중 화면 꺼짐', 'Output off')}</span>}</div>
    <div className="nav"><Btn data-nav="prev" onClick={() => COMMANDS.prev()}><I.right size={12} style={{ transform: 'scaleX(-1)' }} />{L('이전', 'Previous')}</Btn><Btn data-nav="next" primary onClick={() => COMMANDS.next()}>{L('다음', 'Next')}<I.right size={12} /></Btn><Btn title={L('화면을 검게, 다시 누르면 되돌리기 ( . )', 'Black screen ( . )')} onClick={blackout}>{L('검은 화면', 'Black')}</Btn></div>
    <div className="nxt"><div><div className="cap"><b>{L('다음 슬라이드', 'Next')}</b></div>{nx ? <Thumb slide={nx.slide} w={Math.round(pw * 0.44)} bg={mediaBefore(flat, nx.pos)} /> : <div className="none" style={{ width: Math.round(pw * 0.44) }}>{p ? L('마지막 슬라이드입니다', 'Last slide') : ''}</div>}</div><div className="memo"><div className="cap"><b>{L('메모', 'Notes')}</b></div><p>{cur?.slide.notes || <span>{L('편집 화면에서 메모를 적을 수 있습니다.', 'Add notes in the editor.')}</span>}</p></div></div>
  </div>
}
function Transport() {
  const tab = useUI((s) => s.transportTab), S = useLive()
  const g = useGeneral()
  const deck: Deck = g ? (S.audio ? 'audio' : 'media') : tab === 'slide' ? 'media' : tab === 'announcements' ? 'annMedia' : 'audio'
  const p = S[deck], t = useNow(p?.playing ? 66 : 400)
  const d = p?.media.duration ?? 0, pos = p ? playPos(p, t) : 0, has = !!d
  const bar = useRef<HTMLDivElement>(null)
  const drag = (e: React.PointerEvent) => { if (!has) return; const r = bar.current!.getBoundingClientRect(); const f = (x: number) => seek(deck, Math.max(0, Math.min(1, (x - r.left) / r.width)) * d); f(e.clientX); const mv = (m: PointerEvent) => f(m.clientX), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up) }; addEventListener('pointermove', mv); addEventListener('pointerup', up) }
  if (g && (!p || (deck === 'media' && (p.media.loop || !has)))) return null
  return <>
    {!g && <div className="tt">{([['slide', 'slide', '슬라이드 미디어', 'Presentation'], ['announcements', 'horn', '공지 미디어', 'Announcements'], ['audio', 'note', '오디오', 'Audio']] as const).map(([k, ic, ko, en]) => { const Ic = I[ic]; return <IB key={k} on={tab === k} title={L(ko, en)} onClick={() => setUI({ transportTab: k })}><Ic size={17} /></IB> })}</div>}
    <div className="tp"><div className="nm">{p?.media.name ?? ''}</div><div className="bar" ref={bar} onPointerDown={drag}>{has && <><i style={{ width: `${(pos / d) * 100}%` }} /><b style={{ left: `${(pos / d) * 100}%` }} /></>}</div>
      <div className="tm"><span>{has ? tc(pos) : ''}</span><span>{has ? '-' + tc(d - pos) : ''}</span></div>
      <div className="ct"><IB disabled={!has} title={L('15초 뒤로', 'Back 15s')} onClick={() => skip(deck, -15)}><I.back15 size={24} /></IB><IB disabled={!has} title={L('재생/일시정지', 'Play/Pause')} onClick={() => playPause(deck)}>{p?.playing ? <I.pause size={22} /> : <I.play size={20} />}</IB><IB disabled={!has} title={L('15초 앞으로', 'Forward 15s')} onClick={() => skip(deck, 15)}><I.fwd15 size={24} /></IB><IB disabled={!has} title={L('끝나기 10초 전으로', 'Last 10s')} onClick={() => toEnd(deck, 10)}><I.toEnd size={26} /></IB><IB disabled={!has} on={!!p?.media.loop} title={L('반복', 'Loop')} onClick={() => setLoop(deck, !p!.media.loop)}><I.loop size={18} /></IB></div></div>
  </>
}

/* ───── 오디오 ───── */
function AudioPanel() {
  const d = useDoc((s) => s.doc), cur = useUI((s) => s.audioPl), liveId = useLive((s) => s.audio?.media.id), [shuf, setShuf] = useState(false), editing = useUI((s) => s.editing)
  const pl = d.audioPlaylists.find((p) => p.id === cur) ?? d.audioPlaylists.find((p) => !p.isFolder)
  const items = (pl?.mediaIds ?? []).map((i) => d.media[i]).filter(Boolean), total = items.reduce((a, m) => a + (m.duration ?? 0), 0)
  const ACC = 'audio/*'
  return <><div className="sh"><span>{L('오디오', 'AUDIO')}</span><button className="ib" title={L('오디오 추가', 'Add audio')} onClick={(e) => menuFrom(e, binMenu('audioPlaylists', ACC))}><I.plus size={15} /></button></div>
    <div style={{ maxHeight: '32%', overflow: 'auto', flex: 'none', paddingBottom: 8 }}><BinTree kind="audioPlaylists" /></div>
    <div className="ih"><span>{L(`${items.length}곡`, `${items.length} ITEMS`)}{total > 59 ? ` · ${Math.round(total / 60)}${L('분', ' MIN')}` : ''}</span></div>
    <div className="items">{items.map((m) => <div key={m.id} data-media={m.id} className={'it' + (liveId === m.id ? ' live' : '')} draggable onDragStart={(e) => startDrag(e, { kind: 'media', ids: [m.id] }, m.name)} onClick={() => { const ids = items.map((x) => x.id); triggerMedia(m.id, false, shuf ? [m.id, ...ids.filter((x) => x !== m.id).sort(() => Math.random() - 0.5)] : ids); setUI({ transportTab: 'audio' }) }} onContextMenu={(e) => openMenu(e, mediaMenu(m, pl!.id, 'audioPlaylists'))}><I.note size={14} /><span className="n"><InlineEdit v={m.name} on={editing === m.id} done={(v) => { if (v) edit(L('이름 변경', 'Rename'), (x) => { x.media[m.id].name = v }); setUI({ editing: null }) }} /></span>{m.loop && <I.loop size={12} />}<span className="lib">{m.duration ? ms(m.duration) : ''}</span></div>)}
      {!items.length && <Empty icon={<I.import size={36} />} title={L('오디오 가져오기', 'Import Audio')}><button className="btn" onClick={() => binMenu('audioPlaylists', ACC)[0].run!()}>{L('파일 선택', 'Choose files')}</button></Empty>}</div>
    <div className="bb"><IB on={shuf} title={L('순서 섞기', 'Shuffle')} onClick={() => setShuf(!shuf)}><I.shuffle size={16} /></IB><IB title={L('이전 곡', 'Previous')} onClick={() => nextAudio(-1)}><I.rewind size={14} /></IB><IB title={L('다음 곡', 'Next')} onClick={() => nextAudio(1)}><I.rewind size={14} style={{ transform: 'scaleX(-1)' }} /></IB><span className="grow" /><I.vol size={15} /><Range title={L('전체 음량', 'Volume')} v={d.settings.masterVolume} set={(v) => edit('', (x) => { x.settings.masterVolume = v }, { undo: false })} w={90} /></div></>
}
/* ───── 스테이지 ───── */
function StagePanel() {
  const d = useDoc((s) => s.doc), S = useLive(), packet = usePacketStore((s) => s.packet), [t, setT] = useState(S.stageMessage), [ref, sz] = useSize<HTMLDivElement>()
  const w = Math.max(100, (sz.w - 36) / 2)
  return <><div className="sh"><span>{L('스테이지', 'STAGE')}</span><button className="ib" title={L('새 레이아웃', 'New layout')} onClick={() => { const id = uid('st'); edit(L('새 레이아웃', 'New layout'), (x) => { x.stageLayouts.push({ id, name: L('새 레이아웃', 'New layout'), bg: '#000000', els: structuredClone(x.stageLayouts[0]?.els ?? []) }) }); setUI({ mode: 'edit', target: { type: 'stage', layoutId: id } }) }}><I.plus size={15} /></button></div>
    <div className="pbody" ref={ref}><div className="card"><div className="h"><I.plane size={14} /><b>{L('스테이지 메시지', 'Stage Message')}</b></div><div className="f"><input className="inp" value={t} placeholder={L('예: 마지막 후렴 한 번 더', 'Message to the stage')} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) setStageMessage(t) }} /></div><div className="f" style={{ justifyContent: 'flex-end' }}>{S.stageMessage && <Btn className="sm" onClick={() => { setStageMessage(''); setT('') }}>{L('숨기기', 'Hide')}</Btn>}<Btn className="sm" primary disabled={!t.trim()} onClick={() => setStageMessage(t)}>{L('보내기', 'Show')}</Btn></div></div>
      {d.screens.filter((s) => s.kind === 'stage').map((s) => { const cur = S.layouts[s.id] ?? s.layoutId; return <div key={s.id}><div className="ih">{<span>{s.name}</span>}</div><div className="pgrid" style={{ gridTemplateColumns: '1fr 1fr' }}>{d.stageLayouts.map((l) => <button key={l.id} className={'pi' + (cur === l.id ? ' on' : '')} onClick={() => setLayout(s.id, l.id)} onContextMenu={(e) => openMenu(e, [{ label: L('편집', 'Edit'), run: () => setUI({ mode: 'edit', target: { type: 'stage', layoutId: l.id } }) }, { label: L('이름 변경…', 'Rename…'), run: () => openModal('prompt', { title: L('레이아웃 이름', 'Layout name'), value: l.name, run: (v: string) => edit(L('이름 변경', 'Rename'), (x) => { x.stageLayouts.find((q) => q.id === l.id)!.name = v }) }) }, { label: L('복제', 'Duplicate'), run: () => edit(L('복제', 'Duplicate'), (x) => { x.stageLayouts.push({ ...structuredClone(l), id: uid('st'), name: l.name + ' 2' }) }) }, { label: L('삭제', 'Delete'), danger: true, disabled: d.stageLayouts.length < 2, run: () => edit(L('레이아웃 삭제', 'Delete layout'), (x) => { x.stageLayouts = x.stageLayouts.filter((q) => q.id !== l.id) }) }])}><div className="pic">{packet && <PacketCtx.Provider value={packet}><Scaled w={w}><SlideView slide={{ els: l.els, bg: l.bg }} /></Scaled></PacketCtx.Provider>}</div><span>{l.name}</span></button>)}</div></div> })}</div></>
}
/* ───── 타이머 ───── */
function TimerRow({ t }: { t: Timer }) {
  const run = useLive((s) => s.timers[t.id]), now = useNow(200, !!run?.running || t.type === 'target'), [open, setOpen] = useState(t.id === 'tm-sermon'), editing = useUI((s) => s.editing === t.id)
  const v = timerValue(t, run, now), g = useGeneral()
  const put = (p: Partial<Timer>, tag?: string) => edit(L('타이머 설정', 'Timer settings'), (d) => { Object.assign(d.timers.find((x) => x.id === t.id)!, p) }, { tag })
  return <div className="tmr" data-timer={t.id} onContextMenu={(e) => openMenu(e, [{ label: L('이름 변경', 'Rename'), run: () => setUI({ editing: t.id }) }, { label: L('복제', 'Duplicate'), run: () => edit(L('복제', 'Duplicate'), (d) => { d.timers.push({ ...t, id: uid('tm'), name: t.name + ' 2' }) }) }, { label: L('삭제', 'Delete'), danger: true, run: () => edit(L('타이머 삭제', 'Delete timer'), (d) => { d.timers = d.timers.filter((x) => x.id !== t.id) }) }])}>
    <div className="top"><button className="ib" style={{ width: 16 }} aria-label={L('자세히', 'Details')} aria-expanded={open} onClick={() => setOpen(!open)}><I.right size={11} style={{ transform: open ? 'rotate(90deg)' : '' }} /></button><div className="grow"><div className="nm" onDoubleClick={() => setUI({ editing: t.id })}><InlineEdit v={t.name} on={editing} done={(n) => { if (n) put({ name: n }); setUI({ editing: null }) }} /></div>
      <div className={'v' + (v < 0 ? ' over' : run?.running ? ' run' : '')}>{t.type === 'target' ? <I.clock size={14} /> : <I.timer size={14} />}{t.type === 'target' ? <span style={{ fontSize: 13, fontWeight: 500 }}>{t.target}{L('까지 ', ' in ')}{timerText(t, run, now)}</span> : hms(t.type === 'elapsed' ? v : Math.ceil(v - 0.001))}</div></div>
      {t.type !== 'target' && <><button className="ib" title={L('처음으로', 'Reset')} onClick={() => timerOp(t.id, 'reset')}><I.rewind size={14} /></button><button className="ib" title={run?.running ? L('정지', 'Stop') : L('시작', 'Start')} onClick={() => timerOp(t.id, run?.running ? 'stop' : 'start')}>{run?.running ? <I.stop size={16} /> : <I.play size={15} />}</button></>}</div>
    {open && <div className="more"><div className="line" style={{ margin: 0 }}><span className="lb" style={{ width: 56, textAlign: 'right' }}>{L('종류', 'Type')}</span><Sel v={t.type} set={(x) => put({ type: x as Timer['type'] })} opts={[{ v: 'countdown', l: L('카운트다운', 'Countdown Timer') }, { v: 'target', l: L('정해진 시각까지', 'Countdown to Time') }, { v: 'elapsed', l: L('경과 시간', 'Elapsed Time') }]} /></div>
      {t.type === 'target' ? <div className="line" style={{ margin: 0 }}><span className="lb" style={{ width: 56, textAlign: 'right' }}>{L('시각', 'Time')}</span><input type="time" className="inp" style={{ width: 118 }} value={t.target} onChange={(e) => e.target.value && put({ target: e.target.value })} /></div> : t.type === 'countdown' && <div className="line" style={{ margin: 0 }}><span className="lb" style={{ width: 56, textAlign: 'right' }}>{L('길이', 'Duration')}</span><Txt v={hms(t.duration)} style={{ width: 88 }} aria-label={L('타이머 길이', 'Timer duration')} commit={(x) => { const s = /^\d+$/.test(x.trim()) ? Number(x) * 60 : parseDur(x); if (s !== null && isFinite(s)) put({ duration: s }) }} /><span className="lb">{L('숫자만 쓰면 분', 'plain number = min')}</span></div>}
      {!g && t.type !== 'elapsed' && <div className="line" style={{ margin: '0 0 0 64px' }}><Check on={t.overrun} set={(x) => put({ overrun: x })}>{L('시간 초과 허용', 'Allows Overrun')}</Check></div>}
      {!g && t.type === 'countdown' && <div className="line" style={{ margin: 0 }}><span className="lb" style={{ width: 56, textAlign: 'right' }}>{L('경고색', 'Warn at')}</span><Num v={(t.warnAt ?? 0) / 60} set={(x) => put({ warnAt: x * 60 })} min={0} max={600} step={0.5} unit={L('분 전', 'min')} w={92} /></div>}</div>}
  </div>
}
function TimersPanel() {
  const ts = useDoc((s) => s.doc.timers)
  return <><div className="sh"><span>{L('타이머', 'TIMERS')}</span><button className="ib" title={L('타이머 추가', 'Add timer')} onClick={() => edit(L('타이머 추가', 'Add timer'), (d) => { d.timers.push({ id: uid('tm'), name: L('새 타이머', 'New timer'), type: 'countdown', duration: 300, target: '11:00', overrun: false }) })}><I.plus size={15} /></button></div><div className="pbody">{ts.map((t) => <TimerRow key={t.id} t={t} />)}</div></>
}
/* ───── 메시지 ───── */
function MsgCard({ m }: { m: Message }) {
  const on = useLive((s) => s.messages.some((x) => x.id === m.id)), [v, setV] = useState<Record<string, string>>({}), t = useNow(1000, m.tokens.some((x) => x.type !== 'text')), packet = usePacketStore((s) => s.packet)
  const vals = Object.fromEntries(m.tokens.map((k) => [k.name, v[k.name] ?? k.value]))
  return <div className={'card' + (on ? ' on' : '')} data-message={m.id} onContextMenu={(e) => openMenu(e, [{ label: L('문구와 모양 편집…', 'Edit…'), run: () => openModal('message', { id: m.id }) }, { label: L('복제', 'Duplicate'), run: () => edit(L('복제', 'Duplicate'), (d) => { d.messages.push({ ...structuredClone(m), id: uid('ms'), name: m.name + ' 2' }) }) }, { label: L('삭제', 'Delete'), danger: true, run: () => edit(L('메시지 삭제', 'Delete message'), (d) => { d.messages = d.messages.filter((x) => x.id !== m.id) }) }])}>
    <div className="h"><b>{m.name}</b>{m.ticker && <span className="lb">{L('흐름', 'Ticker')}</span>}<IB title={L('편집', 'Edit')} onClick={() => openModal('message', { id: m.id })}><I.edit size={14} /></IB></div><div className="pvw">{messageText(m, vals, packet, t)}</div>
    {m.tokens.filter((k) => k.type === 'text').map((k) => <div className="f" key={k.name}><label>{k.name}</label><input className="inp" value={vals[k.name]} aria-label={k.name} onChange={(e) => setV({ ...v, [k.name]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) showMessage(m.id, vals) }} /></div>)}
    <div className="f" style={{ justifyContent: 'flex-end' }}>{m.hideAfter > 0 && <span className="lb" style={{ marginRight: 'auto' }}>{L(`${m.hideAfter}초 뒤 숨김`, `Hides after ${m.hideAfter}s`)}</span>}{on && <Btn className="sm" onClick={() => hideMessage(m.id)}>{L('숨기기', 'Hide')}</Btn>}<Btn className="sm" primary onClick={() => showMessage(m.id, vals)}>{on ? L('다시 보내기', 'Update') : L('보이기', 'Show')}</Btn></div></div>
}
function MessagesPanel() {
  const l = useDoc((s) => s.doc.messages)
  const add = () => { const id = uid('ms'); edit(L('새 메시지', 'New message'), (d) => { d.messages.push({ id, name: L('새 메시지', 'New message'), text: L('메시지를 입력하세요', 'Type a message'), tokens: [], ticker: false, speed: 160, hideAfter: 0, el: textEl('', { size: 44, shadow: { on: false, color: '#000000', opacity: 0, blur: 0, x: 0, y: 0 } }, { x: 0, y: 984, w: 1920, h: 96, fill: 'solid', color: 'rgba(0,0,0,.78)', role: null, name: L('메시지', 'Message') }) }) }); openModal('message', { id }) }
  return <><div className="sh"><span>{L('메시지', 'MESSAGES')}</span><button className="ib" title={L('메시지 추가', 'Add message')} onClick={add}><I.plus size={15} /></button></div><div className="pbody">{l.map((m) => <MsgCard key={m.id} m={m} />)}</div></>
}
/* ───── 소품 ───── */
function PropsPanel() {
  const l = useDoc((s) => s.doc.props), on = useLive((s) => s.props), [ref, sz] = useSize<HTMLDivElement>(), packet = usePacketStore((s) => s.packet), w = Math.max(90, (sz.w - 40) / 2)
  const go = (id: string) => setUI({ mode: 'edit', target: { type: 'prop', propId: id } })
  return <><div className="sh"><span>{L('소품', 'PROPS')}</span><button className="ib" title={L('소품 추가', 'Add prop')} onClick={() => { const id = uid('pr'); edit(L('새 소품', 'New prop'), (d) => { d.props.push({ id, name: L('새 소품', 'New prop'), transition: { type: 'dissolve', ms: 400 }, els: [el({ type: 'shape', x: 1500, y: 60, w: 340, h: 110, radius: 14 }), textEl(L('소품', 'Prop'), { size: 56 }, { x: 1500, y: 60, w: 340, h: 110, role: null })] }) }); go(id) }}><I.plus size={15} /></button></div>
    <div className="pbody" ref={ref}><div className="pgrid" style={{ gridTemplateColumns: '1fr 1fr' }}>{l.map((p) => <button key={p.id} data-prop={p.id} className={'pi' + (on.some((x) => x.id === p.id) ? ' on' : '')} onClick={() => toggleProp(p.id)} onContextMenu={(e) => openMenu(e, [{ label: L('편집', 'Edit'), run: () => go(p.id) }, { label: L('이름 변경…', 'Rename…'), run: () => openModal('prompt', { title: L('소품 이름', 'Prop name'), value: p.name, run: (v: string) => edit(L('이름 변경', 'Rename'), (d) => { d.props.find((x) => x.id === p.id)!.name = v }) }) }, { label: L('복제', 'Duplicate'), run: () => edit(L('복제', 'Duplicate'), (d) => { d.props.push({ ...structuredClone(p), id: uid('pr'), name: p.name + ' 2' }) }) }, { label: L('삭제', 'Delete'), danger: true, run: () => { toggleProp(p.id, false); edit(L('소품 삭제', 'Delete prop'), (d) => { d.props = d.props.filter((x) => x.id !== p.id) }) } }])}><div className="pic ckb"><PacketCtx.Provider value={packet}><Scaled w={w}><SlideView slide={{ els: p.els, bg: null }} /></Scaled></PacketCtx.Provider></div><span>{p.name}</span></button>)}</div>{!l.length && <Empty icon={<I.layers size={36} />} title={L('소품이 없습니다', 'No props')}><span>{L('로고나 LIVE 표시처럼 계속 떠 있는 요소를 만들어 보세요.', 'Create a logo or a LIVE badge.')}</span></Empty>}</div></>
}
/* ───── 매크로 ───── */
function MacrosPanel() {
  const l = useDoc((s) => s.doc.macros)
  return <><div className="sh"><span>{L('매크로', 'MACROS')}</span><button className="ib" title={L('매크로 추가', 'Add macro')} onClick={() => { const id = uid('mc'); edit(L('새 매크로', 'New macro'), (d) => { d.macros.push({ id, name: L('새 매크로', 'New macro'), color: '#4f46e5', actions: [] }) }); openModal('macro', { id }) }}><I.plus size={15} /></button></div>
    <div className="pbody"><div className="mc">{l.map((m) => <button key={m.id} data-macro={m.id} style={{ background: m.color }} title={m.actions.map((a) => actionText(a, doc())).join('\n')} onClick={() => runMacro(m.id)} onContextMenu={(e) => openMenu(e, [{ label: L('편집…', 'Edit…'), run: () => openModal('macro', { id: m.id }) }, { label: L('복제', 'Duplicate'), run: () => edit(L('복제', 'Duplicate'), (d) => { d.macros.push({ ...structuredClone(m), id: uid('mc'), name: m.name + ' 2' }) }) }, { label: L('삭제', 'Delete'), danger: true, run: () => edit(L('매크로 삭제', 'Delete macro'), (d) => { d.macros = d.macros.filter((x) => x.id !== m.id) }) }])}>{m.name}</button>)}</div><p className="hint" style={{ padding: '0 13px' }}>{L('한 번 눌러 여러 동작을 함께 실행합니다. 우클릭하면 편집할 수 있습니다.', 'Runs several actions at once. Right-click to edit.')}</p></div></>
}

const PANELS: [Panel, IconName, string, string][] = [['audio', 'note', '오디오', 'Audio'], ['stage', 'stage', '스테이지', 'Stage'], ['timers', 'timer', '타이머', 'Timers'], ['messages', 'plane', '메시지', 'Messages'], ['props', 'layers', '소품', 'Props'], ['macros', 'macro', '매크로', 'Macros']]
const EASY: Panel[] = ['audio', 'timers', 'messages']
export function Right() {
  const saved = useUI((s) => s.rightW), vw = useSyncExternalStore((f) => { addEventListener('resize', f); return () => removeEventListener('resize', f) }, () => innerWidth), w = Math.min(saved, Math.max(330, Math.round(vw * 0.36))), p0 = useUI((s) => s.panel), g = useGeneral(), panel = g && !EASY.includes(p0) ? 'audio' : p0
  return <><Split dir="x" get={() => w} set={(v) => setUI({ rightW: v })} min={330} max={() => Math.min(760, innerWidth * 0.36)} invert />
    <div className="right" style={{ width: w }}>{g ? <Presenter w={w} /> : <Preview w={w} />}<Transport />
      <div className="ptabs" role="tablist">{PANELS.filter(([k]) => !g || EASY.includes(k)).map(([k, ic, ko, en]) => { const Ic = I[ic]; return <button key={k} role="tab" aria-selected={panel === k} aria-label={L(ko, en)} title={L(ko, en)} data-panel={k} className={panel === k ? 'on' : ''} onClick={() => setUI({ panel: k })}><Ic size={17} />{g && <span>{L(ko, en)}</span>}</button> })}</div>
      <div className="panel">{panel === 'audio' ? <AudioPanel /> : panel === 'stage' ? <StagePanel /> : panel === 'timers' ? <TimersPanel /> : panel === 'messages' ? <MessagesPanel /> : panel === 'props' ? <PropsPanel /> : <MacrosPanel />}</div></div></>
}
export { PlIcon, Color, live, actionMenu }
