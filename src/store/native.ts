import { native } from '../lib/bridge'
import { assignDisplays } from './assign'
import { doc, isLocked, edit, useDoc } from './doc'
import { useLive } from './live'
import { setUI, toast, ui, useUI } from './ui'
import { startUpdate } from './update'
import { L } from '../lib/i18n'

let last = ''
function syncOutputs() {
  if (!native) return
  const L0 = useLive.getState(), list = assignDisplays(doc().screens, ui().displays, { audience: L0.audienceOn, stage: L0.stageOn })
  const k = JSON.stringify([list, ui().displays, doc().screens.map((s) => [s.id, s.name, s.w, s.h])])
  if (k === last) return
  last = k
  native.setOutputs(list)
}
export async function startNet() {
  const n = doc().settings.network, i = await native!.net.start(n.port, n.pin)
  setUI({ net: i }); edit('', (d) => { d.settings.network.on = i.running }, { undo: false })
  if (i.error) toast(i.error, 'error')
}
export async function stopNet() { setUI({ net: await native!.net.stop() }); edit('', (d) => { d.settings.network.on = false }, { undo: false }) }

export async function startNative() {
  if (!native) return
  setUI({ displays: await native.displays() })
  native.onDisplays((d) => {
    const a = ui().displays.length; setUI({ displays: d })
    if (d.length !== a) toast(d.length > a ? L('모니터가 연결되었습니다', 'Display connected') : L('모니터 연결이 끊어졌습니다', 'Display disconnected'), d.length > a ? 'ok' : 'error')
  })
  native.onOutputClosed((id) => { const s = doc().screens.find((x) => x.id === id); last = ''; useLive.setState(s?.kind === 'stage' ? { stageOn: false } : { audienceOn: false }) })
  native.net.onInfo((i) => setUI({ net: i }))
  useLive.subscribe((a, b) => { if (a.audienceOn !== b.audienceOn || a.stageOn !== b.stageOn) { syncOutputs(); if (doc().settings.keepAwake) native!.keepAwake(a.audienceOn || a.stageOn) } })
  useDoc.subscribe((a, b) => { if (a.doc.screens !== b.doc.screens) syncOutputs() })
  useUI.subscribe((a, b) => { if (a.displays !== b.displays) syncOutputs() })
  if (doc().settings.network.on) startNet()
  startUpdate()
  // 하루 한 번 자동 백업
  const day = new Date().toLocaleDateString('sv')
  if (!isLocked() && localStorage.getItem('selah-backup') !== day) setTimeout(() => { native!.storage.autoBackup('자동').then(() => localStorage.setItem('selah-backup', day)).catch(() => {}) }, 20_000)
}
