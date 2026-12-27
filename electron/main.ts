import { app, BrowserWindow, Menu, dialog, ipcMain, net as http, powerSaveBlocker, protocol, screen, session, shell, systemPreferences, type Display, type MenuItemConstructorOptions } from 'electron'
import { promises as fs, existsSync } from 'node:fs'
import path from 'node:path'
import { autoUpdater } from 'electron-updater'
import { Updater, type Engine } from './updater'
import { Readable } from 'node:stream'
import { Store } from './store'
import { NetServer } from './server'
import { inside, isMedia, openFile } from './files'

const DIST = path.join(__dirname, '..', 'dist'), PRELOAD = path.join(__dirname, 'preload.cjs'), ORIGIN = 'app://selah', mac = process.platform === 'darwin', linux = process.platform === 'linux', win32 = process.platform === 'win32'
const profile = process.env.SELAH_DATA
app.setName('Selah Presenter')
app.setPath('userData', profile || path.join(app.getPath('appData'), 'Selah Presenter'))
if (win32) app.setAppUserModelId('com.selahpresenter.app')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
// 가려진 창에서도 송출이 느려지지 않게 한다
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }])

let up: Updater
let win: BrowserWindow | null = null, quitting = false, installing = false, store: Store, net: NetServer, awake = -1
const outs = new Map<string, { w: BrowserWindow; displayId: string | null; mode: 'full' | 'window' }>()
const toUI = (ch: string, x?: unknown) => { if (win && !win.isDestroyed()) win.webContents.send(ch, x) }
const PREFS = { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false } as const

/* ───── 모니터 ───── */
function displays() {
  const p = screen.getPrimaryDisplay().id
  return screen.getAllDisplays().map((d, i) => ({ id: String(d.id), name: d.label || `모니터 ${i + 1}`, x: d.bounds.x, y: d.bounds.y, w: d.bounds.width, h: d.bounds.height, scale: d.scaleFactor, primary: d.id === p, internal: !!d.internal }))
}
const find = (id: string | null): Display | undefined => (id ? screen.getAllDisplays().find((d) => String(d.id) === id) : undefined)
type Out = { screenId: string; displayId: string | null; mode: 'full' | 'window' }
function setOutputs(list: Out[]) {
  for (const [id, o] of outs) { const n = list.find((x) => x.screenId === id); if (!n || n.mode !== o.mode) { outs.delete(id); o.w.destroy() } }
  list.forEach((o, i) => {
    const d = find(o.displayId), have = outs.get(o.screenId)
    if (have) { have.displayId = o.displayId; if (o.mode === 'full' && d) place(have.w, d); return }
    const full = o.mode === 'full' && !!d
    const w = new BrowserWindow({
      show: false, backgroundColor: '#000000', title: '출력 화면', autoHideMenuBar: true, webPreferences: PREFS, icon: icon(),
      ...(full ? { ...d!.bounds, frame: false, resizable: linux, fullscreen: linux, movable: false, minimizable: false, maximizable: false, skipTaskbar: true, focusable: !win32, hasShadow: false, roundedCorners: false, thickFrame: false, enableLargerThanScreen: true } : { width: 960, height: 540, useContentSize: true, x: 80 + i * 40, y: 80 + i * 40, minWidth: 240, minHeight: 135 }),
    })
    outs.set(o.screenId, { w, displayId: o.displayId, mode: o.mode })
    lock(w)
    if (full) { w.setAlwaysOnTop(true, 'screen-saver'); if (mac) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }) }
    else { w.setAspectRatio(16 / 9); w.on('page-title-updated', (e) => e.preventDefault()) }
    w.once('ready-to-show', () => { if (w.isDestroyed()) return; w.showInactive(); if (full) { const fix = () => { if (!w.isDestroyed()) place(w, find(outs.get(o.screenId)?.displayId ?? null) ?? d!) }; fix(); setTimeout(fix, 400) } })
    w.on('closed', () => { if (outs.get(o.screenId)?.w === w) { outs.delete(o.screenId); if (!quitting) toUI('output-closed', o.screenId) } })
    w.webContents.on('render-process-gone', () => { if (!w.isDestroyed()) w.reload() })
    w.loadURL(`${ORIGIN}/output.html?screen=${encodeURIComponent(o.screenId)}`)
  })
}
function place(w: BrowserWindow, d: Display) {
  const b = d.bounds, c = w.getBounds()
  // X11은 화면과 같은 크기의 창을 1px 줄이므로 전체 화면 상태로 바꾼다
  if (linux && w.isFullScreen() && c.x === b.x) return
  if (c.x !== b.x || c.y !== b.y || c.width !== b.width || c.height !== b.height) w.setBounds(b)
}
const icon = () => { const f = path.join(DIST, 'icon.png'); return existsSync(f) ? f : undefined }
function lock(w: BrowserWindow) {
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) e.preventDefault() })
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' } })
}

/* ───── 메인 창 ───── */
/** 마지막 수정 내용을 저장하고 모든 창을 닫는다 */
async function finish() {
  quitting = true
  await new Promise<void>((ok) => { ipcMain.once('quit-ready', () => ok()); setTimeout(ok, 5000); toUI('before-quit') })
  for (const o of outs.values()) o.w.destroy()
  if (up.info.state === 'ready') await up.commit()
  outs.clear(); await net.stop(); win?.destroy()
}
function createMain() {
  const area = screen.getPrimaryDisplay().workArea
  win = new BrowserWindow({
    ...area, width: Math.min(1600, area.width), height: Math.min(1000, area.height), minWidth: 1024, minHeight: 640, show: false, backgroundColor: '#2b2b2e', title: 'Selah Presenter', icon: icon(),
    titleBarStyle: mac ? 'hiddenInset' : 'hidden', trafficLightPosition: { x: 10, y: 7 }, ...(mac ? {} : { titleBarOverlay: { color: '#2b2b2e', symbolColor: '#d5d5d5', height: 28 } }),
    webPreferences: { ...PREFS, preload: PRELOAD, additionalArguments: [`--selah-version=${app.getVersion()}`] },
  })
  lock(win)
  win.once('ready-to-show', () => { if (win) { if (area.width <= 1680) win.maximize(); win.show() } })
  win.on('close', async (e) => {
    if (quitting) return
    e.preventDefault()
    if (outs.size) {
      const r = await dialog.showMessageBox(win!, { type: 'warning', buttons: ['끝내기', '취소'], defaultId: 1, cancelId: 1, title: 'Selah Presenter', message: '지금 화면에 송출 중입니다. 정말 끝낼까요?', detail: '끝내면 청중 화면이 꺼집니다.' })
      if (r.response !== 0) return
    }
    await finish()
    app.quit()
  })
  win.on('session-end', () => up.skipOnQuit())
  win.on('closed', () => { win = null })
  win.webContents.on('render-process-gone', async (_e, d) => { if (quitting || d.reason === 'clean-exit') return; console.error('renderer', d.reason); win?.reload() })
  win.loadURL(`${ORIGIN}/index.html`)
}

/* ───── 메뉴 ───── */
function setMenu(t: { label: string; items: { sep?: boolean; id?: string; label?: string; key?: string }[] }[]) {
  if (!mac) return Menu.setApplicationMenu(null)
  const acc = (k?: string) => (k && k.startsWith('Mod+') ? k.replace('Mod', 'Command').replace('ArrowLeft', 'Left') : undefined)
  const tpl: MenuItemConstructorOptions[] = [
    { label: app.name, submenu: [{ role: 'about', label: 'Selah Presenter에 관하여' }, { type: 'separator' }, { role: 'hide', label: '가리기' }, { role: 'hideOthers', label: '기타 가리기' }, { type: 'separator' }, { role: 'quit', label: '종료' }] },
    ...t.map((m) => ({ label: m.label, submenu: m.items.map((i): MenuItemConstructorOptions => (i.sep ? { type: 'separator' } : { label: i.label, accelerator: acc(i.key), click: () => toUI('menu', i.id) })) })),
    { label: '윈도우', submenu: [{ label: '최소화', click: () => win?.minimize() }, { role: 'zoom', label: '확대/축소' }, { type: 'separator' }, { role: 'front', label: '모두 앞으로 가져오기' }] },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl))
}

/* ───── 이미지 내보내기 ───── */
async function renderSlides(packets: string[], w: number, h: number) {
  const b = new BrowserWindow({ show: false, width: w, height: h, useContentSize: true, frame: false, enableLargerThanScreen: true, webPreferences: { ...PREFS, offscreen: { useSharedTexture: false, deviceScaleFactor: 1 } as any } })
  try {
    b.webContents.setFrameRate(30)
    await b.loadURL(`${ORIGIN}/output.html?export`)
    b.setContentSize(w, h)
    const out: ArrayBuffer[] = []
    for (const p of packets) {
      await b.webContents.executeJavaScript(`(async()=>{for(let i=0;i<100&&!window.show;i++)await new Promise(r=>setTimeout(r,20));window.show(${JSON.stringify(p)});await document.fonts.ready;await new Promise(r=>setTimeout(r,60));
        await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})).concat([...document.querySelectorAll('video')].map(v=>v.readyState>1?0:new Promise(r=>{v.onloadeddata=v.onerror=r;setTimeout(r,4000)}))));await new Promise(r=>setTimeout(r,140));return 1})()`)
      const img = await b.webContents.capturePage(), s = img.getSize(), png = (s.width === w ? img : img.resize({ width: w, height: h, quality: 'best' })).toPNG()
      out.push(png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer)
    }
    return out
  } finally { b.destroy() }
}

/* ───── IPC ───── */
function ipc() {
  // 조작 창에서 온 요청만 받는다
  const h = (ch: string, fn: (...a: any[]) => unknown) => ipcMain.handle(ch, (e, ...a) => { if (!win || e.sender !== win.webContents) throw new Error('허용되지 않은 요청'); return fn(...a) })
  const o = (ch: string, fn: (...a: any[]) => void) => ipcMain.on(ch, (e, ...a) => { if (win && e.sender === win.webContents) fn(...a) })
  const ab = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
  h('st:load', () => store.load()); h('st:get', (k) => store.get(k)); h('st:put', (e) => store.put(e)); h('st:backup', (n, j) => store.backup(n, j)); h('st:auto-backup', (n) => store.autoBackup(n)); h('st:list', () => store.listBackups()); h('st:read', (f) => store.readBackup(f)); h('st:folder', () => store.root); h('st:open', async () => { await shell.openPath(store.root) })
  h('displays', displays); h('outputs', (l) => setOutputs(l))
  h('pick', async (q: { title: string; filters: Electron.FileFilter[]; multi?: boolean; read?: boolean }) => { const r = await dialog.showOpenDialog(win!, { title: q.title, filters: q.filters, properties: q.multi ? ['openFile', 'multiSelections'] : ['openFile'] }); return Promise.all(r.filePaths.map(async (p) => ({ path: p, name: path.basename(p), ...(q.read ? { data: ab(await fs.readFile(p)) } : {}) }))) })
  h('read', async (p) => { if (!isMedia(p)) throw new Error('미디어 파일이 아닙니다'); return ab(await fs.readFile(p)) })
  h('save', async (q: { name: string; filters: Electron.FileFilter[] }, d: ArrayBuffer) => { const r = await dialog.showSaveDialog(win!, { defaultPath: path.join(app.getPath('documents'), q.name), filters: q.filters }); if (r.canceled || !r.filePath) return null; await fs.writeFile(r.filePath, Buffer.from(d)); return r.filePath })
  const chosen = new Set<string>()
  h('folder', async (title) => { const r = await dialog.showOpenDialog(win!, { title, properties: ['openDirectory', 'createDirectory'] }); if (r.filePaths[0]) chosen.add(r.filePaths[0]); return r.filePaths[0] ?? null })
  h('write-in', async (dir, name, d) => { if (!chosen.has(dir)) throw new Error('선택한 폴더가 아닙니다'); await fs.writeFile(path.join(dir, path.basename(name)), Buffer.from(d)) })
  h('media:import', (p) => store.importMedia(p)); h('media:save', (n, d) => store.saveMedia(n, Buffer.from(d))); h('exists', (l: string[]) => l.map((p) => existsSync(p)))
  h('reveal', (p) => shell.showItemInFolder(p)); h('external', (u) => (/^https?:\/\//.test(u) ? shell.openExternal(u) : undefined)); h('render', renderSlides)
  h('up:info', () => up.info); h('up:check', () => up.check(true)); h('up:auto', (v) => up.setAuto(!!v)); h('up:releases', () => up.releases()); h('up:rollback', (v) => up.rollback(String(v)))
  h('up:install', async () => { if (!up.canInstall() || quitting) return false; installing = true; await finish(); up.install(); setTimeout(() => app.quit(), 20_000); return true })
  h('net:start', (p, pin) => net.start(p, pin)); h('net:stop', () => net.stop()); h('net:info', () => net.info()); o('net:publish', (p, r) => net.publish(p, r))
  o('menu', setMenu); o('edit-command', (id) => { const c = win!.webContents as any; if (['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].includes(id)) c[id]() })
  o('awake', (v) => { if (v && awake < 0) awake = powerSaveBlocker.start('prevent-display-sleep'); if (!v && awake >= 0) { powerSaveBlocker.stop(awake); awake = -1 } })
  o('titlebar', (t) => { if (!mac) win?.setTitleBarOverlay?.({ color: t.color, symbolColor: t.symbol, height: 28 }) })
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.whenReady().then(async () => {
    store = new Store(path.join(app.getPath('userData'), 'library')); await store.init()
    net = new NetServer(DIST, (c) => toUI('net:command', c), (i) => toUI('net:info', i))
    protocol.handle('app', async (req) => {
      try {
        const u = new URL(req.url), p = decodeURIComponent(u.pathname), local = p.startsWith('/local/')
        const file = local ? p.slice(7) : inside(DIST, p === '/' ? 'index.html' : p.slice(1))
        if (u.host !== 'selah' || !file || (local && !isMedia(file))) return new Response(null, { status: 404 })
        const r = await openFile(file, req.headers.get('range'))
        const csp: Record<string, string> = file.endsWith('.html') ? { 'Content-Security-Policy': "default-src 'self' blob: data:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; media-src 'self' blob: data: mediastream:; connect-src 'self' blob: data:; worker-src 'self' blob:" } : {}
        return new Response(r.stream ? (Readable.toWeb(r.stream as Readable) as ReadableStream) : null, { status: r.status, headers: { ...r.headers, ...csp } })
      } catch { return new Response(null, { status: 404 }) }
    })
    // 맞춤법 사전을 인터넷에서 받지 않는다. 스스로 접속하는 곳은 새 버전을 확인하는 GitHub뿐이다.
    session.defaultSession.setSpellCheckerEnabled(false)
    const ok = new Set(['media', 'speaker-selection', 'local-fonts', 'fullscreen', 'clipboard-sanitized-write', 'clipboard-read'])
    session.defaultSession.setPermissionRequestHandler(async (_w, perm, cb, d) => {
      if (!ok.has(perm) || !d.requestingUrl.startsWith(ORIGIN)) return cb(false)
      if (perm === 'media' && mac && (d as any).mediaTypes?.includes('video')) return cb(await systemPreferences.askForMediaAccess('camera'))
      cb(true)
    })
    session.defaultSession.setPermissionCheckHandler((_w, perm, origin) => ok.has(perm) && origin.startsWith(ORIGIN))
    const packaged = app.isPackaged && !linux
    up = new Updater({
      current: app.getVersion(), enabled: packaged, engine: packaged && win32 ? (autoUpdater as unknown as Engine) : null, file: path.join(app.getPath('userData'), 'update.json'),
      live: () => outs.size > 0, send: (i) => toUI('up:info', i),
      json: async (u) => { const r = await http.fetch(u, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`GitHub 응답 ${r.status}`); return r.json() },
    })
    ipc(); createMain(); up.start(); if (!mac) Menu.setApplicationMenu(null)
    let t: NodeJS.Timeout
    const ch = () => { clearTimeout(t); t = setTimeout(() => toUI('displays', displays()), 250) }
    screen.on('display-added', ch); screen.on('display-removed', ch); screen.on('display-metrics-changed', ch)
  })
  app.on('window-all-closed', () => { if (!installing && (quitting || !win)) app.quit() })
  app.on('before-quit', (e) => { if (!quitting && win) { e.preventDefault(); win.close() } })
}
