import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Updater, newer, type Engine } from '../../electron/updater'

const make = (o: { latest?: string; current?: string; live?: boolean; engine?: boolean; file?: string; fail?: string; json?: any } = {}) => {
  const log: string[] = [], on: Record<string, (x: any) => void> = {}, st = { live: !!o.live, latest: o.latest ?? '1.2.0' }
  const e: Engine = { autoDownload: true, autoInstallOnAppQuit: false, allowDowngrade: false, allowPrerelease: true, on: (k, cb) => { on[k] = cb }, setFeedURL: (f) => { log.push(f.url.split('/').pop()) }, checkForUpdates: async () => { if (o.fail) throw new Error(o.fail) }, downloadUpdate: async () => { log.push('받기' + (e.allowDowngrade ? '(되돌리기)' : '')); on['download-progress']({ percent: 51.4 }); on['update-downloaded']({}) }, quitAndInstall: () => { log.push('설치') } }
  const file = o.file ?? path.join(mkdtempSync(path.join(os.tmpdir(), 'selah-u-')), 'update.json')
  const u = new Updater({ current: o.current ?? '1.1.0', engine: o.engine === false ? null : e, enabled: true, file, live: () => st.live, send: () => {}, json: async () => { log.push('확인'); return o.json ?? { tag_name: 'v' + st.latest, body: '<ul><li>고침 &amp; 추가</li></ul>' } } })
  return { u, e, log, st, file }
}
describe('자동 업데이트', () => {
  it('버전을 숫자로 견준다', () => { expect(newer('1.10.0', '1.9.9')).toBe(true); expect(newer('1.1.0', '1.1.0')).toBe(false); expect(newer('', '1.0.0')).toBe(false) })
  it('새 버전을 받아 두고, 스스로 다시 시작하지는 않는다', async () => { const { u, log, e } = make(); await u.tick(); expect(u.info).toMatchObject({ state: 'ready', version: '1.2.0', notes: '· 고침 & 추가' }); expect(log).toEqual(['확인', 'v1.2.0', '받기']); expect(e.autoDownload).toBe(false); expect(e.autoInstallOnAppQuit).toBe(true) })
  it('최신이면 받지 않는다', async () => { const { u, log } = make({ latest: '1.1.0' }); await u.tick(); expect(u.info.state).toBe('none'); expect(log).toEqual(['확인']) })
  it('송출 중에는 확인하지 않고 설치도 거절한다', async () => { const { u, log, st } = make({ live: true }); await u.tick(); expect(log).toEqual([]); st.live = false; await u.tick(); expect(u.canInstall()).toBe(true); st.live = true; expect(u.canInstall()).toBe(false) })
  it('자동을 끄면 확인하지 않고, 그 설정을 기억한다', async () => { const { u, log, file } = make(); await u.setAuto(false); await u.tick(); expect(log).toEqual([]); expect(make({ file }).u.info.auto).toBe(false) })
  it('네 시간 안에는 다시 확인하지 않는다', async () => { const { u, log } = make({ latest: '1.1.0' }); await u.tick(); await u.tick(); expect(log.length).toBe(1); await u.tick(Date.now() + 5 * 3600_000); expect(log.length).toBe(2) })
  it('실패하면 알리고 다시 시도할 수 있다', async () => { const { u } = make({ fail: '연결 끊김' }); await u.check(true); expect(u.info).toMatchObject({ state: 'error', error: '연결 끊김' }); expect(u.canInstall()).toBe(false) })
  it('되돌린 뒤에는 더 새로운 버전이 나올 때까지 자동으로 올라가지 않는다', async () => {
    const a = make({ current: '1.2.0' }); await a.u.rollback('1.1.0'); expect(a.log).toEqual(['v1.1.0', '받기(되돌리기)']); await a.u.commit(); expect(JSON.parse(readFileSync(a.file, 'utf8')).hold).toBe('1.2.0')
    const b = make({ file: a.file }); await b.u.tick(); expect(b.u.info.state).toBe('none')
    const c = make({ file: a.file, latest: '1.2.1' }); await c.u.tick(); expect(c.u.info.state).toBe('ready')
    const d = make({ file: a.file }); await d.u.check(true); expect(d.u.info.state).toBe('ready')
  })
  it('되돌리기는 더 낮은 버전만 받는다', async () => { const { u, log } = make(); await u.rollback('9.9.9'); await u.rollback('../x'); expect(log).toEqual([]) })
  it('macOS에서는 알리기만 한다', async () => { const { u, log } = make({ engine: false }); await u.tick(); expect(u.info.state).toBe('available'); expect(log).toEqual(['확인']) })
})
