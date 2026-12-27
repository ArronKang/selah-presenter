import { createRoot } from 'react-dom/client'
import './ui/app.css'
import './render/render.css'
import { App } from './App'
import { boot, doc } from './store/doc'
import { startEngine } from './store/live'
import { startAudio } from './store/audio'
import { startNative } from './store/native'
import { bumpFonts } from './render/ctx'
import { openModal, setUI, ui } from './store/ui'
import { L } from './lib/i18n'

async function main() {
  await import('./fonts')
  const notice = await boot()
  // 저장된 선택이 지금 문서에 없으면 첫 재생목록을 연다
  const d = doc(), s = ui().source
  if (!(s.type === 'playlist' ? d.playlists : d.libraries).some((x) => x.id === s.id)) setUI({ source: d.playlists[0] ? { type: 'playlist', id: d.playlists[0].id } : { type: 'library', id: d.libraries[0].id } })
  if (!d.screens.some((x) => x.id === ui().previewScreen)) setUI({ previewScreen: d.screens[0].id })
  startEngine(); startAudio(); await startNative()
  createRoot(document.getElementById('root')!).render(<App />)
  if (notice) openModal('confirm', { ...notice, ok: L('확인', 'OK'), only: true, run: () => {} })
  else if (!d.settings.setup) openModal('setup')
  document.fonts.ready.then(bumpFonts)
  if (!(window as any).__noFontWarm) Promise.all(['Pretendard Variable'].map((f) => document.fonts.load(`700 40px "${f}"`, '가사'))).then(bumpFonts)
}
main().catch((e) => { console.error(e); document.getElementById('root')!.innerHTML = '<div style="padding:40px;line-height:1.7"><b>프로그램을 시작하지 못했습니다.</b><pre style="white-space:pre-wrap;user-select:text"></pre></div>'; document.querySelector('pre')!.textContent = String(e?.stack ?? e) })
