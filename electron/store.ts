import { promises as fs, existsSync } from 'node:fs'
import path from 'node:path'

/** 작업 내용을 파일로 저장한다. 쓰는 도중 꺼져도 깨지지 않게 임시 파일에 쓴 뒤 바꿔치기한다. */
export class Store {
  private chain: Promise<unknown> = Promise.resolve()
  constructor(readonly root: string) {}
  get media() { return path.join(this.root, 'media') }
  /** 빨리 켜기 위한 사본. 지워도 되고, 원본과 다르면 쓰지 않는다. */
  get pack() { return path.join(this.root, 'songs.cache') }
  packDelay = 12_000
  private async readPack(): Promise<Pack> { try { const o = JSON.parse(await fs.readFile(this.pack, 'utf8')); return o && typeof o === 'object' ? o : {} } catch { return {} } }
  /** 저장 폴더의 내용을 그대로 묶어 백업한다. 조작 화면을 멈추지 않는다. */
  async autoBackup(name: string) {
    await this.chain
    const w = await read(this.file('workspace')), dir = path.join(this.root, 'presentations'), parts: string[] = []
    if (!isObject(w)) return
    for (const f of (await fs.readdir(dir)).filter((x) => x.endsWith('.json'))) { const s = (await read(path.join(dir, f)).catch(() => '')).trim(); if (s.startsWith('{') && s.endsWith('}')) parts.push(JSON.stringify(f.slice(0, -5)) + ':' + s) }
    await this.backup(name, '{"presentations":{' + parts.join(',') + '},' + w.trim().slice(1))
  }
  get backups() { return path.join(this.root, 'backups') }
  async init() { for (const d of [this.root, this.media, this.backups, path.join(this.root, 'presentations'), path.join(this.root, 'bibles')]) await fs.mkdir(d, { recursive: true }) }
  private file(key: string) {
    if (key === 'workspace') return path.join(this.root, 'workspace.json')
    const m = /^(p|bible)_([\w-]{1,80})$/.exec(key)
    if (!m) throw new Error('잘못된 저장 이름: ' + key)
    return path.join(this.root, m[1] === 'p' ? 'presentations' : 'bibles', m[2] + '.json')
  }
  /**
   * 저장된 자료를 읽는다. 특별한 이름 두 개로 문제를 알린다.
   *  _recovered: 목록 파일이 깨져 되살린 경우 'bak' | 'backup' | 'none'
   *  _unread: 읽지 못한 프레젠테이션 파일 이름(JSON 배열). 파일은 그대로 둔다.
   * 목록 파일이 잠겨 읽을 수 없으면 오류를 던진다. 화면 쪽은 이때 아무것도 저장하지 않는다.
   */
  async load(): Promise<Record<string, string>> {
    const out: Record<string, string> = {}, w = this.file('workspace'), dir = path.join(this.root, 'presentations')
    let broken = false
    for (const f of [w, w + '.bak']) {
      if (!existsSync(f)) continue
      const s = await read(f)
      if (isObject(s)) { out.workspace = s; if (f !== w) out._recovered = 'bak'; break }
      broken = true; await fs.rename(f, `${f}.손상-${Date.now()}`).catch(() => {})
    }
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json')), unread: string[] = []
    // 하드디스크에서 작은 파일 수천 개를 여는 일은 느리다. 크기와 고친 시각이 그대로면 묶음 파일의 내용을 쓴다.
    const pack = await this.readPack(), now: Pack = {}
    let miss = 0
    await Promise.all(files.map(async (f) => {
      const p = path.join(dir, f), st = await fs.stat(p).catch(() => null), hit = st && pack[f]
      if (hit && hit[0] === st.mtimeMs && hit[1] === st.size) { out['p_' + f.slice(0, -5)] = hit[2]; now[f] = hit; return }
      const s = await read(p).catch(() => '')
      if (isObject(s)) { out['p_' + f.slice(0, -5)] = s; miss++; if (st) now[f] = [st.mtimeMs, st.size, s] } else unread.push(f)
    }))
    if (files.length > 200 && miss > 40) setTimeout(() => { atomic(this.pack, JSON.stringify(now)).catch(() => {}) }, this.packDelay).unref?.()
    if (!out.workspace && (broken || files.length)) {
      // 목록 파일이 모두 못 쓰게 됐다. 가장 최근 백업의 목록을 쓰고, 곡은 저장 폴더의 것을 쓴다.
      out._recovered = 'none'
      for (const b of (await fs.readdir(this.backups)).filter((f) => f.endsWith('.json')).sort().reverse()) {
        const s = await read(path.join(this.backups, b)).catch(() => '')
        if (!isObject(s)) continue
        const { presentations: _p, ...rest } = JSON.parse(s)
        out.workspace = JSON.stringify(rest); out._recovered = 'backup'; break
      }
    }
    if (unread.length) out._unread = JSON.stringify(unread.sort())
    return out
  }
  async get(key: string) { return fs.readFile(this.file(key), 'utf8').catch(() => null) }
  put(entries: Record<string, string | null>) {
    // 순서를 지킨다: 프레젠테이션을 먼저, 목록(workspace)을 마지막에 쓴다
    const run = async () => {
      const l = Object.entries(entries).sort(([a], [b]) => Number(a === 'workspace') - Number(b === 'workspace'))
      // 곡을 한꺼번에 많이 넣을 때는 여러 개를 함께 쓴다. 목록은 곡을 모두 쓴 다음에 쓴다.
      const songs = l.filter(([k, v]) => v !== null && k !== 'workspace') as [string, string][]
      let n = 0
      await Promise.all(Array.from({ length: Math.min(8, songs.length) }, async () => { while (n < songs.length) { const [k, v] = songs[n++]; await atomic(this.file(k), v) } }))
      if (entries.workspace) await atomic(this.file('workspace'), entries.workspace, true)
      for (const [k, v] of l) if (v === null) await fs.rm(this.file(k), { force: true })
    }
    const p = this.chain.then(run, run)
    this.chain = p.catch(() => {})
    return p
  }
  async backup(name: string, json: string) {
    const safe = name.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 40) || 'backup', t = new Date(), z = (n: number) => String(n).padStart(2, '0')
    await atomic(path.join(this.backups, `${t.getFullYear()}${z(t.getMonth() + 1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}${z(t.getSeconds())} ${safe}.json`), json)
    const l = (await fs.readdir(this.backups)).filter((f) => f.endsWith('.json')).sort()
    for (const f of l.slice(0, Math.max(0, l.length - 30))) await fs.rm(path.join(this.backups, f), { force: true })
  }
  async listBackups() {
    const l = (await fs.readdir(this.backups)).filter((f) => f.endsWith('.json')).sort().reverse()
    return Promise.all(l.map(async (file) => { const s = await fs.stat(path.join(this.backups, file)); return { file, name: file.replace(/^\S+ |\.json$/g, ''), at: s.mtimeMs, size: s.size } }))
  }
  readBackup(file: string) { return fs.readFile(path.join(this.backups, path.basename(file)), 'utf8') }
  /** 원본을 옮기거나 지워도 안전하도록 미디어를 저장 폴더로 복사한다 */
  async importMedia(src: string) {
    if (path.dirname(path.resolve(src)) === path.resolve(this.media)) return src
    const st = await fs.stat(src), dst = await this.freeName(path.basename(src), st.size)
    if (dst.exists) return dst.file
    await fs.copyFile(src, dst.file + '.part'); await rename(dst.file + '.part', dst.file)
    return dst.file
  }
  async saveMedia(name: string, data: Buffer) {
    const dst = await this.freeName(name, -1)
    await atomic(dst.file, data)
    return dst.file
  }
  private async freeName(name: string, size: number): Promise<{ file: string; exists: boolean }> {
    const clean = path.basename(name).normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(-120) || 'media', ext = path.extname(clean), stem = clean.slice(0, clean.length - ext.length)
    for (let i = 0; ; i++) {
      const f = path.join(this.media, i ? `${stem} (${i})${ext}` : clean), s = await fs.stat(f).catch(() => null)
      if (!s) return { file: f, exists: false }
      if (s.size === size) return { file: f, exists: true }
    }
  }
}
/** 백신·클라우드 동기화가 잠깐 잡고 있을 수 있어 몇 번 다시 읽는다 */
async function read(f: string) {
  for (let i = 0; ; i++) try { return await fs.readFile(f, 'utf8') } catch (e: any) { if (i > 4 || e.code === 'ENOENT') throw e; await new Promise((r) => setTimeout(r, 60 * (i + 1))) }
}
type Pack = Record<string, [number, number, string]>
const isObject = (s: string) => { try { const o = JSON.parse(s); return !!o && typeof o === 'object' && !Array.isArray(o) } catch { return false } }
async function rename(a: string, b: string) {
  // Windows에서는 백신이 잠깐 파일을 잡고 있을 수 있다
  for (let i = 0; ; i++) try { return await fs.rename(a, b) } catch (e: any) { if (i > 7 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; await new Promise((r) => setTimeout(r, 40 * (i + 1))) }
}
async function atomic(file: string, data: string | Buffer, bak = false) {
  const tmp = file + '.tmp', h = await fs.open(tmp, 'w')
  try { await h.writeFile(data); await h.sync() } finally { await h.close() }
  if (bak && existsSync(file)) await fs.copyFile(file, file + '.bak').catch(() => {})
  await rename(tmp, file)
}
