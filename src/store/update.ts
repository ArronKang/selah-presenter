import { native, type UpdateInfo } from '../lib/bridge'
import { L } from '../lib/i18n'
import { flush, fullJson, isLocked } from './doc'
import { useLive } from './live'
import { openModal, setUI, toast, ui } from './ui'

const live = () => { const l = useLive.getState(); return l.audienceOn || l.stageOn }
let told = ''
/** 받아 둔 업데이트가 있으면 한 번만 알린다. 송출 중에는 화면을 모두 끈 뒤에 알린다. */
function tell() {
  const u = ui().update
  if (!u || live() || (u.state !== 'ready' && !(u.state === 'available' && native?.platform === 'darwin')) || told === u.version) return
  told = u.version
  toast(L(`새 버전(${u.version})이 준비됐습니다. 상태 버튼에서 업데이트하세요.`, `Version ${u.version} is ready. Open Status to update.`), 'ok')
}
export async function startUpdate() {
  if (!native) return
  const got = (i: UpdateInfo) => { setUI({ update: i }); tell() }
  native.update.onInfo(got); got(await native.update.info())
  useLive.subscribe((a, b) => { if (a.audienceOn !== b.audienceOn || a.stageOn !== b.stageOn) tell() })
  const v = native.version, was = localStorage.getItem('selah-version')
  if (was && was !== v) toast(L(`버전 ${v}(으)로 바뀌었습니다`, `Now running version ${v}`), 'ok')
  localStorage.setItem('selah-version', v)
}
export const checkUpdate = () => { openModal('settings', { tab: 'update' }); native?.update.check() }
export async function applyUpdate() {
  if (live()) return toast(L('송출 중에는 업데이트할 수 없습니다. 화면을 끈 뒤 다시 눌러 주세요.', 'Turn off the outputs before updating.'), 'error')
  await flush()
  if (!isLocked()) await native!.storage.backup('업데이트 전', fullJson()).catch(() => {})
  if (!(await native!.update.install())) toast(L('지금은 업데이트할 수 없습니다', 'Cannot update right now'), 'error')
}
