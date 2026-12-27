import { useEffect, useRef, useState } from 'react'
import { useUI } from './store/ui'
import { useDoc } from './store/doc'
import { useLive, setAudience, setStage, usePacketStore } from './store/live'
import { onKey } from './store/commands'
import { TitleBar, Toolbar } from './views/Toolbar'
import { Sidebar } from './views/Sidebar'
import { SlideGrid } from './views/SlideGrid'
import { MediaBin } from './views/MediaBin'
import { Right } from './views/Right'
import { Editor } from './views/Editor'
import { Reflow } from './views/Reflow'
import { BibleView } from './views/BibleView'
import { Popovers } from './views/Popovers'
import { Modals } from './views/Modals'
import { Guard, MenuHost, Toasts } from './ui/base'
import { useGeneral, useLite } from './store/mode'
import { ScreenBox } from './render/OutputView'
import { I } from './ui/icons'
import { L } from './lib/i18n'
import { isElectron, isMac } from './lib/bridge'

/** 웹 체험판: 두 번째 모니터를 대신하는 떠 있는 창 */
function FloatOutput({ kind }: { kind: 'audience' | 'stage' }) {
  const on = useLive((s) => (kind === 'audience' ? s.audienceOn : s.stageOn)), packet = usePacketStore((s) => s.packet), scr = useDoc((s) => s.doc.screens.find((x) => x.kind === kind))
  const [r, setR] = useState(() => ({ x: kind === 'audience' ? 250 : 290, y: kind === 'audience' ? 120 : 330, w: 520 })), box = useRef<HTMLDivElement>(null), [full, setFull] = useState<{ w: number; h: number } | null>(null)
  useEffect(() => { const f = () => setFull(document.fullscreenElement === box.current ? { w: innerWidth, h: innerHeight } : null); document.addEventListener('fullscreenchange', f); addEventListener('resize', f); return () => { document.removeEventListener('fullscreenchange', f); removeEventListener('resize', f) } }, [])
  if (!on || !packet || !scr) return null
  const drag = (e: React.PointerEvent, size: boolean) => { if ((e.target as HTMLElement).closest('button')) return; e.preventDefault(); const s = { x: e.clientX, y: e.clientY, r }; const mv = (m: PointerEvent) => setR(size ? { ...s.r, w: Math.max(240, s.r.w + m.clientX - s.x) } : { ...s.r, x: Math.max(0, Math.min(innerWidth - 80, s.r.x + m.clientX - s.x)), y: Math.max(0, Math.min(innerHeight - 40, s.r.y + m.clientY - s.y)) }), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up) }; addEventListener('pointermove', mv); addEventListener('pointerup', up) }
  return <div className="float" data-float={kind} style={{ left: r.x, top: r.y, width: r.w }}><header onPointerDown={(e) => drag(e, false)}><I.monitor size={14} /><span>{kind === 'audience' ? L('2번 모니터 — ', 'Display 2 — ') : L('3번 모니터 — ', 'Display 3 — ')}{scr.name}</span><button className="ib" title={L('전체 화면', 'Full screen')} aria-label={L('전체 화면', 'Full screen')} onClick={() => box.current?.requestFullscreen?.().catch(() => {})}><I.media size={13} /></button><button className="ib" title={L('끄기', 'Turn off')} aria-label={L('끄기', 'Turn off')} onClick={() => (kind === 'audience' ? setAudience(false) : setStage(false))}><I.x size={12} /></button></header><div ref={box} style={{ background: '#000' }}><ScreenBox packet={packet} screen={scr} w={full?.w ?? r.w - 2} h={full?.h ?? Math.round((r.w - 2) * 0.5625)} /></div><i className="rs" onPointerDown={(e) => drag(e, true)} /></div>
}

export function App() {
  const g = useGeneral(), lite = useLite()
  const mode = useUI((s) => s.mode), media = useUI((s) => s.mediaOpen), modal = useUI((s) => s.modal?.type), lang = useDoc((s) => s.doc.settings.lang)
  useEffect(() => { addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey) }, [])
  useEffect(() => { const f = (e: Event) => e.preventDefault(); addEventListener('dragover', f); addEventListener('drop', f); const c = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('input,textarea,[contenteditable]')) e.preventDefault() }; addEventListener('contextmenu', c); return () => { removeEventListener('dragover', f); removeEventListener('drop', f); removeEventListener('contextmenu', c) } }, [])
  return <div className={'app' + (isMac && isElectron ? ' mac' : '') + (g ? ' gen' : '') + (lite ? ' lite' : '')} key={lang}><TitleBar /><Toolbar />
    {mode === 'edit' ? <div className="body"><Guard id={mode}><Editor /></Guard></div> : <div className="body"><div className="lc"><Guard id={mode}>{mode === 'bible' ? <BibleView /> : <div className="lct"><Sidebar />{mode === 'reflow' ? <Reflow /> : <SlideGrid />}</div>}</Guard>{media && mode !== 'bible' && <MediaBin />}</div><Right /></div>}
    {!isElectron && <><FloatOutput kind="audience" /><FloatOutput kind="stage" /></>}<Guard><Popovers /></Guard><Guard key={'m' + modal}><Modals /></Guard><MenuHost /><Toasts /></div>
}
