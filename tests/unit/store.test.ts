import { describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Store } from '../../electron/store'

const make = async () => { const d = mkdtempSync(path.join(os.tmpdir(), 'selah-store-')), s = new Store(d); await s.init(); return { d, s, w: path.join(d, 'workspace.json') } }
const P = (id: string) => JSON.stringify({ id, name: id })
describe('저장 폴더 읽기', () => {
  it('처음에는 비어 있다', async () => { const { s } = await make(); expect(await s.load()).toEqual({}) })
  it('목록이 깨지면 바로 전 저장본으로 연다', async () => {
    const { s, w, d } = await make(); await s.put({ workspace: '{"a":1}' }); await s.put({ workspace: '{"a":2}' }); writeFileSync(w, '{"a":')
    const r = await s.load(); expect(r.workspace).toBe('{"a":1}'); expect(r._recovered).toBe('bak'); expect(readdirSync(d).some((f) => f.includes('손상'))).toBe(true)
  })
  it('둘 다 깨지면 최근 백업의 목록과 저장된 곡으로 연다', async () => {
    const { s, w } = await make(); await s.put({ p_x: P('x'), workspace: '{"a":1}' }); await s.backup('자동', '{"a":7,"presentations":{"old":{}}}')
    writeFileSync(w, ''); writeFileSync(w + '.bak', '\0\0\0')
    const r = await s.load(); expect(JSON.parse(r.workspace)).toEqual({ a: 7 }); expect(r._recovered).toBe('backup'); expect(r.p_x).toBe(P('x')); expect(r.p_old).toBeUndefined()
  })
  it('백업도 없으면 곡만 돌려준다', async () => { const { s, w } = await make(); await s.put({ p_x: P('x'), workspace: '{"a":1}' }); rmSync(w); rmSync(w + '.bak', { force: true }); const r = await s.load(); expect(r.workspace).toBeUndefined(); expect(r._recovered).toBe('none'); expect(r.p_x).toBe(P('x')) })
  it('곡 하나를 못 읽어도 나머지와 목록은 그대로다', async () => {
    const { s, d } = await make(); await s.put({ p_a: P('a'), p_b: P('b'), workspace: '{"a":1}' }); const f = path.join(d, 'presentations', 'b.json'); writeFileSync(f, '{깨짐'); mkdirSync(path.join(d, 'presentations', 'c.json'))
    const r = await s.load(); expect(r.workspace).toBe('{"a":1}'); expect(r.p_a).toBe(P('a')); expect(r.p_b).toBeUndefined(); expect(JSON.parse(r._unread)).toEqual(['b.json', 'c.json']); expect(readFileSync(f, 'utf8')).toBe('{깨짐')
  })
  it('목록 파일이 잠겨 있으면 오류를 내고 파일을 건드리지 않는다', async () => { const { s, w } = await make(); mkdirSync(w); await expect(s.load()).rejects.toThrow(); expect(existsSync(w)).toBe(true) })
  it('곡이 많으면 묶음 사본으로 빨리 열고, 바뀐 곡은 원본을 읽는다', async () => {
    const { s, d } = await make(); s.packDelay = 0; const all: Record<string, string> = { workspace: '{"a":1}' }; for (let i = 0; i < 250; i++) all['p_s' + i] = P('s' + i)
    await s.put(all); await s.load(); for (let i = 0; i < 100 && !existsSync(s.pack); i++) await new Promise((r) => setTimeout(r, 20)); await new Promise((r) => setTimeout(r, 50))
    await s.put({ p_s3: '{"id":"s3","name":"고침"}', p_s4: null }); const r = await s.load(); expect(Object.keys(r).filter((k) => k.startsWith('p_')).length).toBe(249); expect(r.p_s3).toContain('고침'); expect(r.p_s5).toBe(P('s5'))
    writeFileSync(s.pack, '{깨짐'); expect((await s.load()).p_s5).toBe(P('s5')); expect(existsSync(path.join(d, 'presentations', 's5.json'))).toBe(true)
  })
  it('자동 백업은 저장 폴더의 내용과 같다', async () => {
    const { s } = await make(); await s.put({ p_a: P('a'), p_b: P('b'), workspace: '{"libraries":[1]}' }); await s.autoBackup('자동')
    const [b] = await s.listBackups(); expect(JSON.parse(await s.readBackup(b.file))).toEqual({ libraries: [1], presentations: { a: JSON.parse(P('a')), b: JSON.parse(P('b')) } })
  })
})
