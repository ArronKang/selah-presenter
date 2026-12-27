import http from 'node:http'
import os from 'node:os'
import { WebSocketServer, type WebSocket } from 'ws'
import { inside, isMedia, openFile } from './files'

export interface NetInfo { running: boolean; port: number; addresses: string[]; clients: number; error?: string }
const lan = () => Object.values(os.networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a!.address).sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')))

/** OBS·휴대폰 리모컨·네트워크 화면을 위한 로컬 서버 */
export class NetServer {
  private http: http.Server | null = null
  private wss: WebSocketServer | null = null
  private outs = new Set<WebSocket>()
  private rems = new Set<WebSocket>()
  private lastPacket = ''
  private lastRemote = ''
  private allowed = new Set<string>()
  private fails = new Map<string, { n: number; t: number }>()
  private port = 0
  private error?: string
  constructor(private dist: string, private onCommand: (c: unknown) => void, private onInfo: (i: NetInfo) => void) {}
  info(): NetInfo { return { running: !!this.http, port: this.port, addresses: lan(), clients: this.outs.size + this.rems.size, error: this.error } }

  async start(port: number, pin: string): Promise<NetInfo> {
    await this.stop()
    const srv = http.createServer((req, res) => { this.serve(req, res).catch(() => { if (!res.headersSent) res.writeHead(404); res.end() }) })
    const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 })
    srv.on('upgrade', (req, sock, head) => {
      // 다른 웹사이트가 이 서버로 몰래 접속하는 것을 막는다
      const o = req.headers.origin
      if (!req.url?.startsWith('/ws') || (o && o !== 'null' && new URL(o).host !== req.headers.host)) return sock.destroy()
      wss.handleUpgrade(req, sock, head, (ws) => this.join(ws, new URL(req.url!, 'http://x').searchParams, req.socket.remoteAddress ?? '', pin))
    })
    try {
      await new Promise<void>((ok, no) => { srv.once('error', no); srv.listen(port, '0.0.0.0', ok) })
    } catch (e: any) {
      this.error = e.code === 'EADDRINUSE' ? `포트 ${port}번을 다른 프로그램이 쓰고 있습니다. 설정에서 다른 번호로 바꿔 주세요.` : String(e.message ?? e)
      return { ...this.info(), port }
    }
    srv.on('error', (e) => console.error('net', e))
    this.http = srv; this.wss = wss; this.port = (srv.address() as { port: number }).port; this.error = undefined
    return this.info()
  }
  async stop(): Promise<NetInfo> {
    for (const w of [...this.outs, ...this.rems]) w.terminate()
    this.outs.clear(); this.rems.clear(); this.wss?.close(); this.wss = null
    const h = this.http; this.http = null; this.error = undefined
    if (h) await new Promise<void>((r) => { h.close(() => r()); h.closeAllConnections() })
    return this.info()
  }
  publish(packet: string, remote: string) {
    // 지금 화면에 쓰이는 파일만 네트워크로 내준다
    for (const m of packet.matchAll(/"file:(?:[^"\\]|\\.)*"/g)) this.allowed.add((JSON.parse(m[0]) as string).slice(5))
    if (packet !== this.lastPacket) { this.lastPacket = packet; const s = this.out(); for (const w of this.outs) if (w.readyState === 1) w.send(s) }
    this.lastRemote = remote; const r = this.rem(); for (const w of this.rems) if (w.readyState === 1) w.send(r)
  }
  private out() { return JSON.stringify({ type: 'packet', packet: this.lastPacket, now: Date.now() }) }
  private rem() { return JSON.stringify({ type: 'remote', state: this.lastRemote, now: Date.now() }) }
  private join(ws: WebSocket, q: URLSearchParams, ip: string, pin: string) {
    const remote = q.get('role') === 'remote'
    if (remote && pin) {
      const f = this.fails.get(ip), t = Date.now()
      if (f && f.n >= 10 && t - f.t < 60_000) return ws.close(4001, 'locked')
      if (q.get('pin') !== pin) { this.fails.set(ip, { n: f && t - f.t < 60_000 ? f.n + 1 : 1, t }); return ws.close(4001, 'pin') }
      this.fails.delete(ip)
    }
    const set = remote ? this.rems : this.outs
    set.add(ws); this.onInfo(this.info())
    if (remote ? this.lastRemote : this.lastPacket) ws.send(remote ? this.rem() : this.out())
    if (remote) ws.on('message', (m) => { try { this.onCommand(JSON.parse(m.toString())) } catch { /* 잘못된 메시지는 버린다 */ } })
    ws.on('close', () => { set.delete(ws); this.onInfo(this.info()) }); ws.on('error', () => ws.terminate())
  }
  private async serve(req: http.IncomingMessage, res: http.ServerResponse) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return void res.end() }
    const p = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
    if (p === '/') { res.writeHead(302, { Location: '/remote' }); return void res.end() }
    let file: string | null
    if (p.startsWith('/local/')) { const f = p.slice(7); file = this.allowed.has(f) && isMedia(f) ? f : null }
    else file = p === '/remote' ? inside(this.dist, 'remote.html') : p === '/output' ? inside(this.dist, 'output.html') : /^\/(assets|backgrounds|audio)\//.test(p) ? inside(this.dist, p.slice(1)) : null
    if (!file) { res.writeHead(404); return void res.end() }
    const r = await openFile(file, req.headers.range)
    res.writeHead(r.status, { ...r.headers, 'Cache-Control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' })
    if (req.method === 'HEAD' || !r.stream) { (r.stream as any)?.destroy?.(); return void res.end() }
    r.stream.on('error', () => res.destroy()); res.on('close', () => (r.stream as any).destroy?.()); r.stream.pipe(res)
  }
}
