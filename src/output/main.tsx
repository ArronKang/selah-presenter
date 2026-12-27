import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../fonts'
import '../render/render.css'
import type { Packet } from '../model/types'
import { ScreenBox } from '../render/OutputView'
import { bumpFonts, setSkew } from '../render/ctx'
import { setRemoteMode } from '../lib/media'

const q = new URLSearchParams(location.search), id = q.get('screen') ?? 'sc-main', exporting = q.has('export'), net = location.protocol.startsWith('http')
function Output() {
  const [p, set] = useState<Packet | null>(null), [sz, setSz] = useState({ w: innerWidth, h: innerHeight })
  useEffect(() => { const f = () => setSz({ w: innerWidth, h: innerHeight }); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  useEffect(() => {
    if (exporting) { (window as any).show = (s: string) => set(JSON.parse(s)); return }
    if (!net) { const c = new BroadcastChannel('selah-out'); c.onmessage = (e) => { if (e.data?.type === 'packet') set(JSON.parse(e.data.packet)) }; c.postMessage({ type: 'hello' }); return () => c.close() }
    setRemoteMode(true)
    let ws: WebSocket, dead = false, wait = 500
    const open = () => {
      ws = new WebSocket(`ws://${location.host}/ws?role=output`)
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'packet') { const pk = JSON.parse(m.packet) as Packet; setSkew(m.now - Date.now()); set(pk); wait = 500 } }
      ws.onclose = () => { if (!dead) setTimeout(open, (wait = Math.min(5000, wait * 1.6))) }
    }
    open(); return () => { dead = true; ws.close() }
  }, [])
  const s = p?.screens.find((x) => x.id === id) ?? (exporting ? p?.screens[0] : undefined)
  useEffect(() => { document.body.classList.toggle('nocursor', !!p?.hideCursor && !net); document.documentElement.style.background = document.body.style.background = net && s?.bg === 'transparent' ? 'transparent' : '#000' }, [p?.hideCursor, s?.bg])
  if (!p || !s) return null
  // 네트워크 출력은 OBS에서 따로 켜고 끄므로 청중 화면 스위치와 무관하게 내보낸다
  return <ScreenBox packet={p} screen={s} w={sz.w} h={sz.h} black={net && s.target === 'network' ? false : undefined} />
}
createRoot(document.getElementById('root')!).render(<Output />)
document.fonts.load('700 40px "Pretendard Variable"', '가사').then(bumpFonts)
if (!net) addEventListener('contextmenu', (e) => e.preventDefault())
