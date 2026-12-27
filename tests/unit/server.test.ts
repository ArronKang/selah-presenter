import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import WebSocket from 'ws'
import { NetServer } from '../../electron/server'
import { Store } from '../../electron/store'
import { inside, parseRange } from '../../electron/files'

const dir = mkdtempSync(path.join(os.tmpdir(), 'selah-')), dist = path.join(dir, 'dist'), media = path.join(dir, '예배 영상.mp4'), secret = path.join(dir, 'secret.png')
mkdirSync(path.join(dist, 'assets'), { recursive: true }); writeFileSync(path.join(dist, 'remote.html'), 'REMOTE'); writeFileSync(path.join(dist, 'index.html'), 'APP'); writeFileSync(path.join(dist, 'assets', 'a.js'), 'x'); writeFileSync(media, '0123456789'); writeFileSync(secret, 'secret')
const got: any[] = [], srv = new NetServer(dist, (c) => got.push(c), () => {})
let port = 0
const get = (p: string, headers = {}) => new Promise<{ s: number; b: string; h: http.IncomingHttpHeaders }>((r, j) => http.get({ port, path: p, headers }, (x) => { let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => r({ s: x.statusCode!, b, h: x.headers })) }).on('error', j))
const ws = (q: string, o = {}) => new Promise<{ code?: number; msg?: any; w: WebSocket }>((r) => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws?${q}`, o); w.on('message', (m) => r({ msg: JSON.parse(m.toString()), w })); w.on('close', (code) => r({ code, w })); w.on('error', () => r({ code: -1, w })) })
beforeAll(async () => { const i = await srv.start(0, '0316'); expect(i.running).toBe(true); port = i.port; srv.publish(JSON.stringify({ media: { src: 'file:' + media } }), '{"pos":1}') })
afterAll(async () => { await srv.stop() })

describe('네트워크 서버', () => {
  it('공개된 파일만 내준다', async () => { expect((await get('/remote')).b).toBe('REMOTE'); expect((await get('/assets/a.js')).s).toBe(200); expect((await get('/index.html')).s).toBe(404); expect((await get('/assets/..%2f..%2fsecret.png')).s).toBe(404) })
  it('화면에 쓰는 미디어만 내준다', async () => { expect((await get('/local/' + encodeURIComponent(media))).b).toBe('0123456789'); expect((await get('/local/' + encodeURIComponent(secret))).s).toBe(404) })
  it('영상 탐색(Range)', async () => { const r = await get('/local/' + encodeURIComponent(media), { Range: 'bytes=2-4' }); expect([r.s, r.b, r.h['content-range']]).toEqual([206, '234', 'bytes 2-4/10']) })
  it('출력 화면은 바로 패킷을 받는다', async () => { const r = await ws('role=output'); expect(r.msg.type).toBe('packet'); r.w.close() })
  it('리모컨은 비밀번호가 맞아야 한다', async () => { expect((await ws('role=remote&pin=1')).code).toBe(4001); const r = await ws('role=remote&pin=0316'); expect(r.msg.type).toBe('remote'); r.w.send('{"cmd":"next"}'); await new Promise((x) => setTimeout(x, 80)); expect(got).toEqual([{ cmd: 'next' }]); r.w.close() })
  it('출력 화면은 명령을 보낼 수 없다', async () => { const n = got.length, r = await ws('role=output'); r.w.send('{"cmd":"next"}'); await new Promise((x) => setTimeout(x, 80)); expect(got.length).toBe(n); r.w.close() })
  it('다른 웹사이트의 접속을 막는다', async () => { expect((await ws('role=remote&pin=0316', { origin: 'https://evil.example' })).code).not.toBe(undefined) })
  it('비밀번호를 여러 번 틀리면 잠근다', async () => { for (let i = 0; i < 11; i++) await ws('role=remote&pin=x' + i); expect((await ws('role=remote&pin=0316')).code).toBe(4001) })
  it('포트가 겹치면 알려 준다', async () => { const b = new NetServer(dist, () => {}, () => {}), i = await b.start(port, ''); expect(i.running).toBe(false); expect(i.error).toContain('다른 프로그램') })
})
describe('파일 저장소', () => {
  it('저장하고 다시 연다', async () => {
    const s = new Store(path.join(dir, 'lib')); await s.init()
    await s.put({ workspace: '{"a":1}', p_p1: '{"id":"p1"}', p_p2: '{"id":"p2"}' }); await s.put({ workspace: '{"a":2}', p_p2: null })
    expect(await s.load()).toEqual({ workspace: '{"a":2}', p_p1: '{"id":"p1"}' })
    writeFileSync(path.join(dir, 'lib', 'workspace.json'), '{깨진'); expect((await s.load()).workspace).toBe('{"a":1}')
    await expect(s.put({ '../x': 'a' })).rejects.toThrow()
  })
  it('같은 미디어는 한 번만 복사한다', async () => { const s = new Store(path.join(dir, 'lib2')); await s.init(); const a = await s.importMedia(media), b = await s.importMedia(media); expect(a).toBe(b); writeFileSync(media, 'other-content'); const c = await s.importMedia(media); expect(c).not.toBe(a); expect(readFileSync(a, 'utf8')).toBe('0123456789') })
  it('백업은 30개까지', async () => { const s = new Store(path.join(dir, 'lib3')); await s.init(); for (let i = 0; i < 33; i++) writeFileSync(path.join(s.backups, `20200101-0000${String(i).padStart(2, '0')} 자동.json`), '{}'); await s.backup('수동', '{}'); expect(readdirSync(s.backups).length).toBe(30); expect((await s.listBackups())[0].name).toBe('수동') })
  it('경로', () => { expect(inside(path.resolve('/a/b'), '../c')).toBeNull(); expect(inside(path.resolve('/a/b'), 'c/d')).toBe(path.resolve('/a/b/c/d')); expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 }); expect(parseRange('bytes=20-', 10)).toBe('bad') })
})
