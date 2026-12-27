import { useState } from 'react'
import { I } from '../ui/icons'
import { Btn, Num, Seg, Sel, Txt } from '../ui/base'
import { edit, flush, useDoc } from '../store/doc'
import { closeModal, openModal, useUI } from '../store/ui'
import { identifyScreens, useLive } from '../store/live'
import { assignDisplays } from '../store/assign'
import { COMMANDS, toggleOutput } from '../store/commands'
import { setUiMode, useGeneral } from '../store/mode'
import type { Settings } from '../model/types'
import { Scaled, SlideView } from '../render/SlideView'
import { BUILTIN } from '../lib/bible'
import { userBibles } from './BibleView'
import { L } from '../lib/i18n'

const put = (fn: (s: Settings) => void) => edit('', (d) => fn(d.settings), { undo: false })

/** 자막을 내보낼 모니터를 그림에서 고른다 (처음 설정·일반 모드 설정 공용) */
export function DisplayPick() {
  const screens = useDoc((s) => s.doc.screens), disp = useUI((s) => s.displays), on = useLive((s) => s.audienceOn)
  const main = screens.find((s) => s.kind === 'audience') ?? screens[0], cur = assignDisplays(screens, disp, { audience: true, stage: true }).find((a) => a.screenId === main.id)?.displayId
  const pick = (id: string) => { const m = disp.find((x) => x.id === id)!; edit('', (d) => { Object.assign(d.screens.find((x) => x.id === main.id)!, { target: id, w: Math.round(m.w * m.scale), h: Math.round(m.h * m.scale) }) }, { undo: false }) }
  const ext = disp.filter((m) => !m.primary)
  return <div data-displays><div className="dps">{disp.map((m, i) => <button key={m.id} disabled={m.primary} className={'dp' + (cur === m.id ? ' on' : '')} onClick={() => pick(m.id)}><span className="mon2">{m.primary ? <I.logo size={24} /> : cur === m.id ? <I.check size={26} /> : <I.monitor size={24} />}</span><b>{m.primary ? L('조작 화면 (지금 이 화면)', 'This screen (operator)') : cur === m.id ? L('자막이 나갈 화면', 'Output screen') : L('다른 화면', 'Other screen')}</b><small>{m.name || i + 1} · {Math.round(m.w * m.scale)}×{Math.round(m.h * m.scale)}</small></button>)}
    {!ext.length && <div className="dp none"><span className="mon2"><I.plus size={22} /></span><b>{L('두 번째 화면이 없습니다', 'No second screen')}</b><small>{L('프로젝터나 TV를 연결하면 자동으로 잡힙니다', 'Connect a projector or TV')}</small></div>}</div>
    <div style={{ display: 'flex', gap: 8, marginTop: 14 }}><Btn disabled={!disp.length} onClick={() => toggleOutput('audience')}>{on ? L('자막 화면 끄기', 'Turn Output Off') : L('자막 화면 켜 보기', 'Try the Output')}</Btn><Btn onClick={identifyScreens}>{L('화면 이름 표시', 'Identify')}</Btn></div>
    <p className="hint">{ext.length > 1 ? L('자막을 내보낼 화면을 누르세요.', 'Click the screen to use.') : L('프로젝터를 나중에 연결해도 저절로 그 화면으로 나갑니다.', 'You can connect the projector later; it is used automatically.')}</p></div>
}

/** 처음 실행했을 때 한 번 뜨는 설정 화면. 고르는 즉시 적용되고 언제든 건너뛸 수 있다 */
export function Setup() {
  const d = useDoc((s) => s.doc), s = d.settings, g = useGeneral(), [n, setN] = useState(0)
  const end = (then?: () => void) => { put((x) => { x.setup = true }); closeModal(); then?.() }
  const STEPS = [L('시작', 'Start'), L('사용 방식', 'Mode'), L('자막 화면', 'Screen'), L('글자와 성경', 'Text & Bible'), L('완료', 'Done')], last = STEPS.length - 1
  const card = (m: 'general' | 'expert', title: string, sub: string, list: string[]) => <button className={'mcard' + (s.uiMode === m ? ' on' : '')} data-setup-mode={m} aria-pressed={s.uiMode === m} onClick={() => setUiMode(m)}><span className="rad">{s.uiMode === m && <I.check size={12} />}</span><b>{title}</b><em>{sub}</em>{list.map((x) => <span key={x} className="li"><I.check size={11} />{x}</span>)}</button>
  return <div className="setup" role="dialog" aria-label={L('처음 설정', 'Setup')} data-setup={n}><form className="setup-b" onSubmit={(e) => { e.preventDefault(); if (n < last) setN(n + 1) }}>
    <header><span className="orb" style={{ width: 30, height: 30 }}><I.logo size={20} /></span><b>Selah Presenter</b><ol>{STEPS.map((x, i) => <li key={x} className={i === n ? 'on' : i < n ? 'ok' : ''}><button type="button" onClick={() => setN(i)}><i>{i < n ? <I.check size={10} /> : i + 1}</i>{x}</button></li>)}</ol></header>
    <main key={n}>
      {n === 0 && <><h1>{L('환영합니다', 'Welcome')}</h1><p>{L('몇 가지만 고르면 바로 쓸 수 있습니다. 나중에 설정에서 모두 바꿀 수 있습니다.', 'Choose a few things to get going. You can change them later.')}</p>
        <label className="fld"><span>{L('교회 이름', 'Church name')}</span><Txt v={s.churchName} set={(v) => put((x) => { x.churchName = v })} placeholder={L('예: 은혜교회 (비워 두어도 됩니다)', 'Optional')} autoFocus /></label>
        <div className="fld"><span>{L('화면 언어', 'Language')}</span><Seg v={s.lang} set={(v) => { if (v === s.lang) return; put((x) => { x.lang = v }); flush().then(() => location.reload()) }} opts={[{ v: 'ko', l: '한국어' }, { v: 'en', l: 'English' }]} /></div></>}
      {n === 1 && <><h1>{L('어떤 방식으로 쓰시겠어요?', 'How would you like to work?')}</h1><p>{L('화면 배치는 같고 보이는 기능의 수가 다릅니다. 위쪽 도구 막대에서 언제든 바꿀 수 있습니다.', 'Same layout, different number of features. Switch any time in the toolbar.')}</p>
        <div className="mcards">{card('general', L('일반 모드', 'General'), L('PPT를 써 봤다면 충분합니다', 'If you know slides, you are set'), [L('꼭 필요한 버튼만, 이름과 함께', 'Only the buttons you need'), L('F5로 시작, 더블클릭으로 글자 고치기', 'F5 to start, double-click to edit'), L('가사, 성경, 배경, 음악, 타이머', 'Lyrics, Bible, backgrounds, music')])}{card('expert', L('전문가 모드', 'Expert'), L('프로프리젠터를 능숙하게 쓰는 분께', 'For experienced operators'), [L('스테이지 화면과 룩', 'Stage screens and Looks'), L('매크로, 소품, 배열, 리플로우', 'Macros, props, arrangements, Reflow'), L('OBS 송출과 휴대폰 리모컨', 'OBS output and phone remote')])}</div></>}
      {n === 2 && <><h1>{L('자막을 어느 화면에 띄울까요?', 'Which screen shows the slides?')}</h1><p>{L('프로젝터나 TV에 연결된 화면을 고르세요.', 'Choose the projector or TV.')}</p><DisplayPick /></>}
      {n === 3 && <><h1>{L('기본 글자 모양과 성경', 'Default text style and Bible')}</h1><p>{L('새 곡을 만들 때 쓰는 모양입니다. 이미 있는 곡은 바뀌지 않습니다.', 'Used for new songs. Existing songs stay as they are.')}</p>
        <div className="thg">{d.themes.map((t) => t.slides[0] && <button type="button" key={t.id} className={'thc' + (s.defaultThemeId === t.id ? ' on' : '')} aria-pressed={s.defaultThemeId === t.id} onClick={() => put((x) => { x.defaultThemeId = t.id })}><div className="pic" style={{ background: '#1d3350' }}><Scaled w={166}><SlideView slide={t.slides[0]} /></Scaled></div><span>{t.name}</span></button>)}</div>
        <div className="fld" style={{ marginTop: 18 }}><span>{L('한 슬라이드에', 'Per slide')}</span><Num title={L('줄 수', 'Lines')} v={s.linesPerSlide} set={(v) => put((x) => { x.linesPerSlide = Math.round(v) })} min={1} max={12} unit={L('줄씩', 'lines')} w={80} /></div>
        <div className="fld"><span>{L('성경 역본', 'Bible')}</span><Sel title={L('성경 역본', 'Bible')} style={{ width: 240 }} v={s.bible.versions[0]} set={(v) => put((x) => { x.bible.versions = [v, ...x.bible.versions.slice(1).filter((y) => y !== v)] })} opts={[...BUILTIN, ...userBibles()].map((b) => ({ v: b.id, l: b.name }))} /></div></>}
      {n === 4 && <><h1>{L('준비가 끝났습니다', 'You are ready')}</h1><p>{L('이렇게 사용하세요.', 'Here is how it works.')}</p>
        <div className="how">{[[L('왼쪽에서 곡을 고릅니다', 'Pick a song on the left'), L('재생목록이 예배 순서입니다. 끌어서 순서를 바꿉니다.', 'The playlist is your service order.')], [L('가운데 슬라이드를 누릅니다', 'Click a slide'), L('누른 슬라이드가 자막 화면에 나갑니다. 더블클릭하면 글자를 고칩니다.', 'It goes to the output. Double-click to edit.')], [g ? L('쇼 시작(F5) 후 스페이스로 넘깁니다', 'F5 to start, Space to advance') : L('청중 화면을 켜고 스페이스로 넘깁니다', 'Turn on Audience, Space to advance'), L('F1을 누르면 화면을 모두 지웁니다.', 'F1 clears the screen.')]].map(([a, b], i) => <div key={a}><i>{i + 1}</i><span><b>{a}</b><small>{b}</small></span></div>)}</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 20 }}><Btn onClick={() => end(() => openModal('newPres'))}>{L('가사 붙여 넣어 첫 곡 만들기', 'Create a Song')}</Btn><Btn onClick={() => end(COMMANDS.import)}>{L('PPT·찬양 파일 가져오기', 'Import Files')}</Btn></div></>}
    </main>
    <footer>{n < last && <button type="button" className="skip" data-setup-skip onClick={() => end()}>{L('건너뛰기', 'Skip')}</button>}<span className="grow" />{n > 0 && <Btn onClick={() => setN(n - 1)}>{L('이전', 'Back')}</Btn>}{n < last ? <button key="next" type="submit" className="btn primary">{L('다음', 'Next')}</button> : <Btn key="end" primary onClick={() => end()}>{L('시작하기', 'Get Started')}</Btn>}</footer>
  </form></div>
}
