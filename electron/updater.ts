import { promises as fs, readFileSync } from 'node:fs'

export const REPO = 'ArronKang/selah-presenter'
export type UpdateState = 'off' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'
export interface UpdateInfo { state: UpdateState; current: string; version: string; notes: string; percent: number; auto: boolean; at: number; error?: string }
export interface Release { version: string; notes: string; at: string }

/** electron-updater 중에서 쓰는 부분. 테스트에서는 가짜로 바꿔 넣는다. */
export interface Engine {
  autoDownload: boolean; autoInstallOnAppQuit: boolean; allowDowngrade: boolean; allowPrerelease: boolean
  on(ev: string, cb: (x: any) => void): unknown
  setFeedURL(o: any): void
  checkForUpdates(): Promise<unknown>
  downloadUpdate(): Promise<unknown>
  quitAndInstall(silent: boolean, runAfter: boolean): void
}
export interface Deps {
  current: string
  /** null이면 새 버전이 있다고 알리기만 한다(서명이 없는 macOS는 스스로 교체할 수 없다) */
  engine: Engine | null
  enabled: boolean
  file: string
  live: () => boolean
  json: (url: string) => Promise<any>
  send: (i: UpdateInfo) => void
}
export function newer(a: string, b: string) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0)
  return false
}
const HOUR = 3600_000
const plain = (s: unknown) => String(s ?? '').replace(/<li>/g, '· ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/^[-*] /gm, '· ').replace(/^#+ /gm, '').replace(/\n{3,}/g, '\n\n').trim()

/**
 * 새 버전을 뒤에서 받아 두고, 프로그램을 끌 때 바꾼다.
 * 송출 중에는 확인도 내려받기도 시작하지 않고, 다시 시작도 거절한다.
 */
export class Updater {
  info: UpdateInfo
  /** 이전 버전으로 되돌렸다면 되돌리기 직전 버전. 이보다 새것이 나올 때까지 자동 업데이트를 쉰다. */
  private hold = ''
  private back = false
  constructor(private d: Deps) {
    let s: any = {}
    try { s = JSON.parse(readFileSync(d.file, 'utf8')) } catch { /* 처음 실행 */ }
    this.hold = typeof s.hold === 'string' ? s.hold : ''
    this.info = { state: d.enabled ? 'idle' : 'off', current: d.current, version: '', notes: '', percent: 0, auto: s.auto !== false, at: 0 }
    const e = d.engine
    if (!e) return
    e.autoDownload = false; e.autoInstallOnAppQuit = true; e.allowPrerelease = false; e.allowDowngrade = false
    e.on('download-progress', (p) => { const percent = Math.round(p.percent); if (percent !== this.info.percent) this.set({ percent }) })
    e.on('update-downloaded', () => this.set({ state: 'ready', percent: 100 }))
    e.on('error', () => { /* 각 호출에서 처리한다 */ })
  }
  start() { if (!this.d.enabled) return; setTimeout(() => this.tick(), 15_000).unref?.(); setInterval(() => this.tick(), HOUR / 2).unref?.() }
  /** 네 시간마다 한 번. 송출 중이면 끝난 뒤로 미룬다. */
  tick(now = Date.now()) { if (this.info.auto && !this.d.live() && now - this.info.at > 4 * HOUR) return this.check(false) }
  async check(manual: boolean) {
    if (!this.d.enabled || ['checking', 'downloading', 'ready'].includes(this.info.state)) return this.info
    this.set({ state: 'checking', error: undefined, at: Date.now() })
    try {
      const r = await this.d.json(`https://api.github.com/repos/${REPO}/releases/latest`), version = String(r.tag_name ?? '').replace(/^v/, '')
      if (!newer(version, this.d.current) || (!manual && this.hold && !newer(version, this.hold))) return this.set({ state: 'none', version: '', notes: '' })
      this.set({ state: 'available', version, notes: plain(r.body) })
      if (this.d.engine) await this.fetch(version)
    } catch (e) { this.fail(e) }
    return this.info
  }
  async releases(): Promise<Release[]> {
    const l = await this.d.json(`https://api.github.com/repos/${REPO}/releases?per_page=20`)
    return (l as any[]).filter((r) => !r.draft && !r.prerelease && r.assets?.some((a: any) => a.name === 'latest.yml')).map((r) => ({ version: r.tag_name.replace(/^v/, ''), notes: plain(r.body), at: r.published_at })).filter((r) => newer(this.d.current, r.version))
  }
  /** 이전 버전을 받아 둔다. 다시 시작하면 그 버전으로 바뀐다. */
  async rollback(version: string) {
    if (!this.d.engine || !/^\d+\.\d+\.\d+$/.test(version) || !newer(this.d.current, version) || ['checking', 'downloading'].includes(this.info.state)) return this.info
    this.set({ state: 'available', version, notes: '', error: undefined, at: Date.now() })
    try { await this.fetch(version); this.back = true } catch (e) { this.fail(e) }
    return this.info
  }
  /** 다시 시작하기 직전에 부른다. 되돌리기라면 다시 새 버전으로 올라가지 않게 기록한다. */
  async commit() {
    this.hold = this.back ? this.d.current : ''
    await this.save()
  }
  install() { this.d.engine?.quitAndInstall(true, true) }
  canInstall() { return this.info.state === 'ready' && !!this.d.engine && !this.d.live() }
  async setAuto(auto: boolean) { this.set({ auto }); await this.save() }
  /** Windows가 꺼지는 중에는 파일을 바꾸지 않는다. 다음에 끌 때 바꾼다. */
  skipOnQuit() { if (this.d.engine) this.d.engine.autoInstallOnAppQuit = false }
  private async fetch(version: string) {
    const e = this.d.engine!
    e.allowDowngrade = newer(this.d.current, version)
    e.setFeedURL({ provider: 'generic', url: `https://github.com/${REPO}/releases/download/v${version}` })
    await e.checkForUpdates()
    this.set({ state: 'downloading', percent: 0 })
    await e.downloadUpdate()
    this.set({ state: 'ready', percent: 100 })
  }
  private fail(e: any) { console.warn('업데이트 실패', e?.message ?? e); this.set({ state: 'error', error: String(e?.message ?? e).split('\n')[0].slice(0, 200) }) }
  private save() { return fs.writeFile(this.d.file, JSON.stringify({ auto: this.info.auto, hold: this.hold })).catch(() => {}) }
  private set(p: Partial<UpdateInfo>) { this.info = { ...this.info, ...p }; this.d.send(this.info); return this.info }
}
