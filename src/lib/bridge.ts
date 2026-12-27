/** Electron 프리로드가 제공하는 기능.  */
export interface DisplayInfo { id: string; name: string; x: number; y: number; w: number; h: number; scale: number; primary: boolean; internal: boolean }
export interface PickedFile { path: string; name: string; data?: ArrayBuffer }
export interface NetInfo { running: boolean; port: number; addresses: string[]; clients: number; error?: string }
export interface OutputWindow { screenId: string; displayId: string | null; mode: 'full' | 'window' }
export interface UpdateInfo { state: 'off' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'; current: string; version: string; notes: string; percent: number; auto: boolean; at: number; error?: string }
export interface Release { version: string; notes: string; at: string }
export interface NativeBridge {
  platform: string
  version: string
  storage: {
    load(): Promise<Record<string, string>>
    get(key: string): Promise<string | null>
    put(entries: Record<string, string | null>): Promise<void>
    backup(name: string, json: string): Promise<void>
    autoBackup(name: string): Promise<void>
    listBackups(): Promise<{ file: string; name: string; at: number; size: number }[]>
    readBackup(file: string): Promise<string>
    folder(): Promise<string>
    openFolder(): Promise<void>
  }
  displays(): Promise<DisplayInfo[]>
  onDisplays(cb: (d: DisplayInfo[]) => void): void
  setOutputs(list: OutputWindow[]): Promise<void>
  onOutputClosed(cb: (screenId: string) => void): void
  pickFiles(opts: { title: string; filters: { name: string; extensions: string[] }[]; multi?: boolean; read?: boolean }): Promise<PickedFile[]>
  readFile(path: string): Promise<ArrayBuffer>
  saveFile(opts: { name: string; filters: { name: string; extensions: string[] }[] }, data: ArrayBuffer): Promise<string | null>
  pickFolder(title: string): Promise<string | null>
  writeInFolder(folder: string, name: string, data: ArrayBuffer): Promise<void>
  pathForFile(f: File): string
  importMedia(path: string): Promise<string>
  saveMedia(name: string, data: ArrayBuffer): Promise<string>
  exists(paths: string[]): Promise<boolean[]>
  reveal(path: string): Promise<void>
  openExternal(url: string): Promise<void>
  renderSlides(packets: string[], w: number, h: number): Promise<ArrayBuffer[]>
  net: { start(port: number, pin: string): Promise<NetInfo>; stop(): Promise<NetInfo>; info(): Promise<NetInfo>; publish(packet: string, remote: string): void; onCommand(cb: (cmd: any) => void): void; onInfo(cb: (i: NetInfo) => void): void }
  update: { info(): Promise<UpdateInfo>; check(): Promise<UpdateInfo>; install(): Promise<boolean>; setAuto(v: boolean): Promise<void>; releases(): Promise<Release[]>; rollback(v: string): Promise<UpdateInfo>; onInfo(cb: (i: UpdateInfo) => void): void }
  editCommand(id: string): void
  setMenu(template: any[]): void
  onMenu(cb: (id: string) => void): void
  keepAwake(on: boolean): void
  setTitleBar(o: { color: string; symbol: string }): void
  onBeforeQuit(cb: () => Promise<void> | void): void
}
export const native = typeof window !== 'undefined' ? window.selah : undefined
export const isMac = native ? native.platform === 'darwin' : /Mac|iPhone|iPad/.test(navigator.platform)
export const isElectron = !!native
