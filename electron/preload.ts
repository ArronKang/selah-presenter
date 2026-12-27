import { contextBridge, ipcRenderer, webUtils } from 'electron'
const call = (ch: string) => (...a: unknown[]) => ipcRenderer.invoke(ch, ...a)
const on = (ch: string, cb: (x: any) => void) => { ipcRenderer.on(ch, (_e, x) => cb(x)) }
contextBridge.exposeInMainWorld('selah', {
  platform: process.platform, version: process.argv.find((a) => a.startsWith('--selah-version='))?.slice(16) ?? '',
  storage: { load: call('st:load'), get: call('st:get'), put: call('st:put'), backup: call('st:backup'), autoBackup: call('st:auto-backup'), listBackups: call('st:list'), readBackup: call('st:read'), folder: call('st:folder'), openFolder: call('st:open') },
  displays: call('displays'), onDisplays: (cb: any) => on('displays', cb), setOutputs: call('outputs'), onOutputClosed: (cb: any) => on('output-closed', cb),
  pickFiles: call('pick'), readFile: call('read'), saveFile: call('save'), pickFolder: call('folder'), writeInFolder: call('write-in'), pathForFile: (f: File) => webUtils.getPathForFile(f),
  importMedia: call('media:import'), saveMedia: call('media:save'), exists: call('exists'), reveal: call('reveal'), openExternal: call('external'), renderSlides: call('render'),
  net: { start: call('net:start'), stop: call('net:stop'), info: call('net:info'), publish: (p: string, r: string) => ipcRenderer.send('net:publish', p, r), onCommand: (cb: any) => on('net:command', cb), onInfo: (cb: any) => on('net:info', cb) },
  update: { info: call('up:info'), check: call('up:check'), install: call('up:install'), setAuto: call('up:auto'), releases: call('up:releases'), rollback: call('up:rollback'), onInfo: (cb: any) => on('up:info', cb) },
  editCommand: (id: string) => ipcRenderer.send('edit-command', id), setMenu: (t: unknown) => ipcRenderer.send('menu', t), onMenu: (cb: any) => on('menu', cb), keepAwake: (v: boolean) => ipcRenderer.send('awake', v), setTitleBar: (o: unknown) => ipcRenderer.send('titlebar', o),
  onBeforeQuit: (cb: () => Promise<void> | void) => { ipcRenderer.on('before-quit', async () => { try { await cb() } finally { ipcRenderer.send('quit-ready') } }) },
})
