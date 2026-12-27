import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './remote.css'
import { hms, timerText, timerValue } from '../lib/time'
import { layerName } from '../store/names'

let ws: WebSocket | null = null
const send = (o: any) => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); navigator.vibrate?.(8) }
function Remote() {
  const [s, set] = useState<any>(null), [st, setSt] = useState<'wait' | 'ok' | 'off' | 'pin'>('wait'), [tab, setTab] = useState<'slides' | 'list' | 'tools'>('slides'), [pin, setPin] = useState(new URLSearchParams(location.search).get('pin') ?? ''), [now, setNow] = useState(Date.now()), skew = useRef(0), cur = useRef<HTMLButtonElement>(null), [msg, setMsg] = useState('')
  useEffect(() => { const i = setInterval(() => setNow(Date.now() + skew.current), 250); return () => clearInterval(i) }, [])
  const open = (p: string) => { ws = new WebSocket(`ws://${location.host}/ws?role=remote&pin=${encodeURIComponent(p)}`); ws.onopen = () => setSt('ok'); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'remote') { const d = JSON.parse(m.state); skew.current = m.now - Date.now(); set(d) } }; ws.onclose = (e) => { if (e.code === 4001) return setSt('pin'); setSt('off'); setTimeout(() => open(p), 1500) } }
  useEffect(() => { open(pin) }, [])
  useEffect(() => { cur.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [s?.pos, s?.pres?.id, tab])
  if (st === 'pin') return <form className="pin" onSubmit={(e) => { e.preventDefault(); setSt('wait'); open(pin) }}><h1>비밀번호를 입력하세요</h1><input value={pin} onChange={(e) => setPin(e.target.value)} autoFocus inputMode="numeric" aria-label="비밀번호" /><button>연결</button></form>
  if (!s) return <div className="pin"><h1>{st === 'off' ? '프로그램에 다시 연결하는 중입니다' : '연결하는 중입니다'}</h1></div>
  const next = s.pres?.slides[s.pos + 1]
  return <div className="r"><header><b>{s.pres?.name ?? s.church ?? 'Selah'}</b><span className={st === 'ok' && s.audienceOn ? 'on' : 'off'}>{st === 'ok' ? (s.audienceOn ? '송출 중' : '화면 꺼짐') : '연결 끊김'}</span></header>
    <nav>{([['slides', '슬라이드'], ['list', '순서'], ['tools', '도구']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</nav>
    <main>{tab === 'slides' ? s.pres?.slides.map((x: any) => <button key={x.pos} ref={x.pos === s.pos ? cur : undefined} className={'sl' + (x.pos === s.pos ? ' live' : '')} style={{ borderLeftColor: x.c }} onClick={() => send({ cmd: 'slide', presId: s.pres.id, slideId: x.id, pos: x.pos })}><i>{x.pos + 1}</i><span>{x.g && <em style={{ background: x.c }}>{x.g}</em>}{x.t || '(글자 없음)'}</span></button>) ?? <p>프로그램에서 프레젠테이션을 선택하세요.</p>
      : tab === 'list' ? s.playlist?.items.map((x: any) => (x.header ? <h2 key={x.id} style={{ background: x.color }}>{x.header}</h2> : <button key={x.id} className={'it' + (x.id === s.itemId ? ' live' : '')} onClick={() => { send({ cmd: 'item', id: x.id }); setTab('slides') }}>{x.name}</button>)) ?? <p>재생목록이 없습니다.</p>
        : <><h3>지우기</h3><div className="g"><button className="red" onClick={() => send({ cmd: 'clear', layer: 'all' })}>모두</button>{Object.entries(s.layers).map(([k, v]) => <button key={k} className={v ? 'act' : ''} onClick={() => send({ cmd: 'clear', layer: k })}>{(layerName as any)[k][0]}</button>)}</div><h3>타이머</h3>{s.timers.map((t: any) => <div key={t.id} className="tm"><span>{t.name}</span><b className={timerValue(t, t.run, now) < 0 ? 'over' : ''}>{t.type === 'elapsed' ? hms(timerValue(t, t.run, now)) : timerText(t, t.run, now)}</b>{t.type !== 'target' && <><button onClick={() => send({ cmd: 'timer', id: t.id, op: t.run.running ? 'stop' : 'start' })}>{t.run.running ? '정지' : '시작'}</button><button onClick={() => send({ cmd: 'timer', id: t.id, op: 'reset' })}>처음</button></>}</div>)}<h3>매크로</h3><div className="g">{s.macros.map((m: any) => <button key={m.id} style={{ background: m.color }} onClick={() => send({ cmd: 'macro', id: m.id })}>{m.name}</button>)}</div><h3>스테이지 메시지</h3><form className="ms" onSubmit={(e) => { e.preventDefault(); send({ cmd: 'stageMessage', text: msg }) }}><input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="찬양팀 화면에 보낼 말" aria-label="스테이지 메시지" /><button>보내기</button>{s.stageMessage && <button type="button" onClick={() => { setMsg(''); send({ cmd: 'stageMessage', text: '' }) }}>숨기기</button>}</form></>}</main>
    <footer><button onClick={() => send({ cmd: 'prev' })} aria-label="이전">◀</button><button className="nx" onClick={() => send({ cmd: 'next' })}><small>다음</small>{next?.t?.split('\n')[0] || '▶'}</button><button className="red" onClick={() => send({ cmd: 'clear', layer: 'slide' })}>자막<br />지우기</button></footer></div>
}
createRoot(document.getElementById('root')!).render(<Remote />)
