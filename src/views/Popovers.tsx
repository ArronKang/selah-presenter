import { useEffect, useState } from 'react'
import { I } from '../ui/icons'
import { Btn, Check, Num, PopFrame, Range, Sel } from '../ui/base'
import { doc, edit, editPres, flush, useDoc } from '../store/doc'
import { openModal, setUI, toast, ui, useUI } from '../store/ui'
import { addMedia, applyThemeTo } from '../store/ops'
import { L } from '../lib/i18n'
import { TextControls } from './Editor'
import { Scaled, SlideView } from '../render/SlideView'
import { applyUpdate } from '../store/update'
import { useGeneral } from '../store/mode'
import { mediaUrlThumb, setBackground } from '../store/bg'
import { chooseFiles } from '../store/commands'
import { importFiles } from '../lib/media'
import { native } from '../lib/bridge'
import type { TextStyle } from '../model/types'
import { flatten } from '../model/flow'
import { useLive } from '../store/live'
import { startNet, stopNet } from '../store/native'

const targetIds = () => { const u = ui(), p = doc().presentations[u.presId ?? '']; return p ? { p, ids: u.sel.length ? u.sel : flatten(p, null).map((f) => f.slide.id), all: !u.sel.length } : null }

function TextPop() {
  useDoc((s) => s.doc); useUI((s) => s.sel)
  const t = targetIds()
  const first = t && flatten(t.p, null).find((f) => t.ids.includes(f.slide.id) && f.slide.els.some((e) => e.ts))?.slide.els.find((e) => e.ts)
  if (!t || !first?.ts) return <p className="hint" style={{ margin: 0 }}>{L('글자를 바꿀 슬라이드나 프레젠테이션을 먼저 선택하세요.', 'Select slides or a presentation first.')}</p>
  const set = (p: Partial<TextStyle>) => editPres(L('글자 서식', 'Text style'), t.p.id, (x) => x.groups.forEach((g) => g.slides.forEach((s) => { if (t.ids.includes(s.id)) s.els.forEach((e) => { if (e.ts && (e.role ?? 'main') === (first.role ?? 'main')) Object.assign(e.ts, p) }) })), { tag: 'qt' + Object.keys(p).join() })
  return <><h4>{t.all ? L(`"${t.p.name}" 전체에 적용`, `Apply to all of "${t.p.name}"`) : L(`선택한 슬라이드 ${t.ids.length}장에 적용`, `Apply to ${t.ids.length} slide(s)`)}</h4><TextControls ts={first.ts} set={set} compact /></>
}
function ThemePop() {
  const d = useDoc((s) => s.doc); useUI((s) => s.sel)
  const t = targetIds()
  return <><h4>{!t ? L('테마', 'Themes') : t.all ? L(`"${t.p.name}" 전체에 입히기`, `Apply to all of "${t.p.name}"`) : L(`선택한 슬라이드 ${t.ids.length}장에 입히기`, `Apply to ${t.ids.length} slide(s)`)}</h4>
    {d.themes.map((h) => <div key={h.id}><div className="lb" style={{ margin: '9px 0 5px' }}>{h.name}</div><div className="thg" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 9 }}>{h.slides.map((s) => <button key={s.id} className="thc" data-theme={h.id} disabled={!t} onClick={() => { applyThemeTo(t!.p.id, t!.all ? null : t!.ids, h.id, h.slides.length > 1 && !t!.all ? s.id : undefined); toast(L('테마를 입혔습니다', 'Theme applied'), 'ok') }}><div className={'pic' + (s.bg ? '' : ' ckb')}><Scaled w={117}><SlideView slide={s} /></Scaled></div><span>{s.name}</span></button>)}</div></div>)}
    <hr /><Btn style={{ width: '100%' }} onClick={() => openModal('themes')}>{L('테마 관리…', 'Manage Themes…')}</Btn></>
}
/** 일반 모드의 배경 고르기 */
function BgPop() {
  const d = useDoc((s) => s.doc), u = useUI(), pid = u.target?.type === 'slide' ? u.target.presId : u.presId, one = u.target?.type === 'slide' ? [u.target.slideId] : u.sel, [all, setAll] = useState(true)
  if (!pid || !d.presentations[pid]) return <p className="hint" style={{ margin: 0 }}>{L('곡을 먼저 골라 주세요.', 'Pick a song first.')}</p>
  const put = (id: string) => setBackground(pid, all || !one.length ? null : one, id)
  const own = async () => { const r = await importFiles(await chooseFiles('image/*,video/*', false)); if (!r[0]) return; addMedia(r); put(r[0].id) }
  const ids = [...new Set(d.mediaPlaylists.flatMap((p) => p.mediaIds))].filter((i) => d.media[i] && d.media[i].kind !== 'audio' && i !== 'color-000000')
  return <><h4 style={{ display: 'flex', alignItems: 'center' }}><span className="grow">{L(`"${d.presentations[pid].name}" 배경`, 'Background')}</span><Check on={all || !one.length} set={setAll}>{L('이 곡 모든 슬라이드에', 'All slides in this song')}</Check></h4>
    <div className="thg" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 9 }}><button className="thc" data-bg="black" onClick={() => put('color-000000')}><div className="pic" style={{ aspectRatio: '16/9', background: '#000' }} /><span>{L('검정 (배경 없음)', 'Black (none)')}</span></button>{ids.map((i) => <button key={i} className="thc" data-bg={i} onClick={() => put(i)}><div className="pic" style={{ aspectRatio: '16/9', background: mediaUrlThumb(d.media[i]) }} /><span>{d.media[i].name}</span></button>)}</div>
    <hr /><Btn style={{ width: '100%' }} onClick={own}>{L('내 사진·영상에서 고르기…', 'Choose a File…')}</Btn></>
}
export function Url({ name, url, note }: { name: string; url: string; note?: string }) {
  const copy = () => navigator.clipboard.writeText(url).then(() => toast(L('주소를 복사했습니다', 'Copied'), 'ok')).catch(() => toast(L('복사하지 못했습니다', 'Copy failed'), 'error'))
  return <div className="url" title={note}><b>{name}</b><code>{url}</code><Btn className="sm" onClick={copy}>{L('복사', 'Copy')}</Btn></div>
}
export function NetLinks({ qr = true }: { qr?: boolean }) {
  const net = useUI((s) => s.net), screens = useDoc((s) => s.doc.screens), pin = useDoc((s) => s.doc.settings.network.pin), [img, setImg] = useState('')
  const host = net.addresses[0] ?? 'localhost', base = `http://${host}:${net.port}`, rem = `${base}/remote${pin ? '?pin=' + encodeURIComponent(pin) : ''}`
  useEffect(() => { if (net.running && qr) import('qrcode').then((q) => q.toDataURL(rem, { margin: 1, width: 240 })).then(setImg) }, [rem, net.running])
  if (!net.running) return null
  return <><Url name={L('리모컨', 'Remote')} url={rem} />{screens.map((s) => <Url key={s.id} name={s.name} url={`${base}/output?screen=${s.id}`} />)}{qr && img && <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 10 }}><img src={img} width={104} height={104} style={{ borderRadius: 6 }} alt="QR" /><p className="hint" style={{ margin: 0 }}>{L('같은 와이파이에 있는 휴대폰으로 찍으면 리모컨이 열립니다. OBS에서는 "브라우저" 소스에 화면 주소를 넣고 크기를 1920×1080으로 맞추세요.', 'Scan with a phone on the same Wi-Fi. In OBS add a Browser source with a screen URL at 1920×1080.')}</p></div>}</>
}
function LivePop() {
  const net = useUI((s) => s.net)
  if (!native) return <><h4>{L('라이브 송출', 'Live')}</h4><p className="hint" style={{ margin: 0 }}>{L('OBS 브라우저 소스, 휴대폰 리모컨, 네트워크 스테이지 화면은 설치형 앱에서 사용할 수 있습니다.', 'OBS browser source, phone remote and network stage need the desktop app.')}</p></>
  return <><h4 style={{ display: 'flex', justifyContent: 'space-between' }}>{L('네트워크 송출', 'Network Output')}<Check on={net.running} set={(v) => (v ? startNet() : stopNet())}>{net.running ? L('켜짐', 'On') : L('꺼짐', 'Off')}</Check></h4>{net.error && <p style={{ color: '#ff8a80', margin: '0 0 8px' }}>{net.error}</p>}{net.running ? <><NetLinks /><p className="hint">{L(`지금 연결된 기기 ${net.clients}대`, `${net.clients} device(s) connected`)}</p></> : <p className="hint" style={{ margin: 0 }}>{L('켜면 OBS·vMix에 투명 배경 자막을 보내고, 휴대폰을 리모컨으로 쓸 수 있습니다.', 'Send transparent captions to OBS and use a phone as a remote.')}</p>}</>
}
function StatusPop() {
  const d = useDoc((s) => s.doc), saved = useDoc((s) => s.saved), at = useDoc((s) => s.savedAt), up = useUI((s) => s.update), disp = useUI((s) => s.displays), net = useUI((s) => s.net), S = useLive(), g = useGeneral()
  return <><div style={{ display: 'flex', gap: 11, alignItems: 'center' }}><span className="orb" style={{ width: 36, height: 36 }}><I.logo size={24} /></span><div><b>{d.settings.churchName || 'Selah Presenter'}</b><div className="lb">{L('버전', 'Version')} {native?.version }</div></div></div><hr />{up?.state === 'ready' && <div style={{ marginBottom: 12 }} data-update><Btn primary style={{ width: '100%' }} onClick={applyUpdate}>{L(`다시 시작해서 ${up.version} 버전으로 바꾸기`, `Restart to use ${up.version}`)}</Btn><p className="hint" style={{ margin: '6px 0 0' }}>{L('프로그램을 끄면 저절로 바뀝니다. 곡과 재생목록은 그대로입니다.', 'It also installs when you quit. Your library is kept.')}</p></div>}
    <div className="st-k"><span>{L('자동 저장', 'Autosave')}</span><span className={saved === 'error' ? 'bad' : 'ok'}>{saved === 'error' ? L('저장 실패', 'Failed') : saved === 'saving' ? L('저장 중…', 'Saving…') : `${L('저장됨', 'Saved')} ${new Date(at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`}</span></div>
    <div className="st-k"><span>{L('연결된 모니터', 'Displays')}</span><span>{native ? L(`${disp.length}대`, `${disp.length}`) : '–'}</span></div><div className="st-k"><span>{L('청중 화면', 'Audience')}</span><span className={S.audienceOn ? 'ok' : 'bad'}>{S.audienceOn ? L('켜짐', 'On') : L('꺼짐', 'Off')}</span></div>{(!g || S.stageOn) && <div className="st-k"><span>{L('스테이지', 'Stage')}</span><span className={S.stageOn ? 'ok' : 'bad'}>{S.stageOn ? L('켜짐', 'On') : L('꺼짐', 'Off')}</span></div>}
    {(!g || net.running) && <div className="st-k"><span>{L('네트워크 송출', 'Network')}</span><span className={net.running ? 'ok' : ''}>{net.running ? L(`켜짐 (${net.clients}대 접속)`, `On (${net.clients})`) : L('꺼짐', 'Off')}</span></div>}
    <div style={{ display: 'flex', gap: 8, marginTop: 13 }}><Btn style={{ flex: 1 }} onClick={() => flush().then(() => toast(L('저장했습니다', 'Saved'), 'ok'))}>{L('지금 저장', 'Save Now')}</Btn><Btn style={{ flex: 1 }} onClick={() => openModal('settings', { tab: 'data' })}>{L('백업…', 'Backup…')}</Btn></div></>
}
function AutoPop({ id }: { id: string }) {
  const p = useDoc((s) => s.doc.presentations[id]); if (!p) return null
  const set = (a: Partial<typeof p.auto>) => editPres(L('자동 넘김', 'Auto advance'), id, (x) => { Object.assign(x.auto, a) }, { tag: 'auto' })
  return <><h4>{L('자동 넘김', 'Auto Advance')}</h4><div className="line"><Check on={p.auto.on} set={(v) => set({ on: v })}>{L('자동으로 다음 슬라이드', 'Advance automatically')}</Check></div><div className="line"><Range title={L('간격', 'Interval')} v={p.auto.sec} set={(v) => set({ sec: v })} min={1} max={60} step={0.5} /><Num title={L('간격(초)', 'Seconds')} v={p.auto.sec} set={(v) => set({ sec: v })} min={0.5} max={3600} step={0.5} unit={L('초', 's')} /></div><div className="line"><Check on={p.auto.loop} set={(v) => set({ loop: v })}>{L('끝나면 처음부터 반복', 'Loop')}</Check></div></>
}
function ViewPop() {
  const s = useDoc((x) => x.doc.settings)
  return <><h4>{L('보기와 진행', 'View & Flow')}</h4><Check on={s.nextItemOnEnd} set={(v) => edit('', (d) => { d.settings.nextItemOnEnd = v }, { undo: false })}>{L('마지막 슬라이드 다음에 다음 항목으로 넘어가기', 'Continue to next playlist item')}</Check><div className="line" style={{ marginTop: 12 }}><span className="lb">{L('새 슬라이드 테마', 'New slide theme')}</span><Sel title={L('새 슬라이드 테마', 'New slide theme')} style={{ flex: 1 }} v={s.defaultThemeId ?? ''} set={(v) => edit('', (d) => { d.settings.defaultThemeId = v }, { undo: false })} opts={doc().themes.map((t) => ({ v: t.id, l: t.name }))} /></div></>
}
export function Popovers() {
  const p = useUI((s) => s.popover)
  useEffect(() => { if (!p) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setUI({ popover: null }) } }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true) }, [p])
  if (!p) return null
  const W: Record<string, number> = { text: 316, theme: 408, bg: 420, live: 460, status: 290, auto: 268, view: 330 }
  return <PopFrame at={p.at} width={W[p.type]} align={p.type === 'text' || p.type === 'theme' || p.type === 'bg' ? 'left' : 'center'}>{p.type === 'text' ? <TextPop /> : p.type === 'theme' ? <ThemePop /> : p.type === 'bg' ? <BgPop /> : p.type === 'live' ? <LivePop /> : p.type === 'status' ? <StatusPop /> : p.type === 'auto' ? <AutoPop id={p.props.id} /> : <ViewPop />}</PopFrame>
}
