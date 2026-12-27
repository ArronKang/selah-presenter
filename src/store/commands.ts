import { doc, edit, redo, undo, flush } from './doc'
import { closeModal, openModal, setUI, toast, ui, type Mode } from './ui'
import { advance, clear, clearAll, jumpToGroup, live, next, playPause, prev, setAudience, setStage, trigger } from './live'
import { addMedia, addPresentations, addToPlaylist, curPlaylist, defaultLib, deleteSlides, insertSlides, newSlide, uniqueName, applyThemeTo } from './ops'
import { cloneSlide, group, presentation, slide, uid } from '../model/make'
import { findSlide, flatten } from '../model/flow'
import type { MediaItem, Presentation, Slide } from '../model/types'
import { native, isElectron } from '../lib/bridge'
import { importFiles, kindOf } from '../lib/media'
import { L } from '../lib/i18n'
import { importDocs, isDocFile } from '../lib/import'
import { G } from '../model/sample'
import { addSlide, general, generalKey } from './mode'

let clip: Slide[] = []
export const clipboardSize = () => clip.length
export const copySlides = () => { const u = ui(), p = doc().presentations[u.presId ?? '']; if (!p) return; clip = flatten(p, null).filter((f) => u.sel.includes(f.slide.id)).map((f) => f.slide); if (clip.length) toast(L(`슬라이드 ${clip.length}장을 복사했습니다`, `Copied ${clip.length} slide(s)`)) }
export const pasteSlides = () => { const u = ui(); if (u.presId && clip.length && doc().presentations[u.presId]) insertSlides(u.presId, clip.map(cloneSlide), u.sel.at(-1)) }
export const pasteStyleSource = () => clip[0]

export function setMode(m: Mode) {
  const u = ui()
  if (m === 'edit') {
    const p = doc().presentations[u.presId ?? ''] ?? doc().presentations[live().slide?.presId ?? '']
    if (!p) return toast(L('편집할 프레젠테이션을 먼저 선택해 주세요', 'Select a presentation first'))
    const sid = u.sel.find((x) => findSlide(p, x)) ?? flatten(p, null)[0]?.slide.id
    if (!sid) { const id = newSlide(p.id); if (id) setUI({ mode: 'edit', target: { type: 'slide', presId: p.id, slideId: id } }); return }
    return setUI({ mode: 'edit', target: { type: 'slide', presId: p.id, slideId: sid }, popover: null })
  }
  if (m === 'reflow' && !doc().presentations[u.presId ?? '']) return toast(L('리플로우할 프레젠테이션을 먼저 선택해 주세요', 'Select a presentation first'))
  setUI({ mode: m, target: null, popover: null })
}

/** 이미지 여러 장 → 이미지 슬라이드 프레젠테이션 */
export function imagesToPres(name: string, list: MediaItem[], fit: 'contain' | 'cover' = 'contain'): Presentation {
  const g = G('공지')
  return presentation(uniqueName(name), defaultLib(), [group(L('이미지', 'Images'), g[1]!, list.map((m) =>
    slide([{ id: uid('e'), name: m.name, type: 'image', x: 0, y: 0, w: 1920, h: 1080, rot: 0, opacity: 1, fill: 'none', color: '#000', color2: '#000', angle: 0, border: 0, borderColor: '#fff', radius: 0, src: m.src, fit }], { bg: '#000000' })))])
}

/** 파일 가져오기: 문서는 프레젠테이션으로, 그림·영상·소리는 미디어로 */
export async function importAny(files: File[], o: { imagesAsSlides?: boolean } = {}) {
  const docs = files.filter((f) => isDocFile(f.name)), med = files.filter((f) => kindOf(f.name))
  const skip = files.length - docs.length - med.length
  let n = 0
  if (docs.length) {
    toast(L('문서를 읽는 중입니다…', 'Reading files…'))
    for (const f of docs) {
      try { const r = await importDocs(f, defaultLib()); if (r.length) { const names = new Set(Object.values(doc().presentations).map((p) => p.name)); addPresentations(r.map((p) => { const name = names.has(p.name) ? uniqueName(p.name) : p.name; names.add(name); return { ...p, name } })); n += r.length } else toast(L(`${f.name}: 가져올 글자나 슬라이드가 없습니다`, `${f.name}: nothing to import`), 'error') } catch (e: any) { console.error(e); toast(`${f.name}: ${e?.message ?? e}`, 'error') }
    }
  }
  if (med.length) {
    const items = await importFiles(med)
    if (o.imagesAsSlides) { edit('', (d) => items.forEach((m) => { d.media[m.id] = m }), { undo: false }); addPresentations([imagesToPres(med[0].name.replace(/[\s_-]*\d*\.[^.]+$/, '') || L('이미지 슬라이드', 'Images'), items)]) } else { addMedia(items); setUI({ mediaOpen: true }) }
    n += items.length
  }
  if (n) toast(L(`${n}개를 가져왔습니다`, `Imported ${n} item(s)`), 'ok')
  if (skip) toast(L(`지원하지 않는 파일 ${skip}개는 건너뛰었습니다`, `Skipped ${skip} unsupported file(s)`), 'error')
}
/** 브라우저·Electron 공용 파일 선택 */
export function chooseFiles(accept: string, multi = true, folder = false): Promise<File[]> {
  return new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.multiple = multi; i.accept = accept; i.webkitdirectory = folder
    // 문서에 붙여 두지 않으면 선택 창이 떠 있는 동안 메모리에서 정리될 수 있다
    const end = (l: File[]) => { i.remove(); res(l) }
    i.style.display = 'none'; document.body.append(i)
    i.onchange = () => end([...(i.files ?? [])]); i.oncancel = () => end([])
    i.click()
  })
}
export const DOC_ACCEPT = '.pro,.pro6,.pro5,.proBundle,.pptx,.pdf,.txt,.xml,.selah'
export const MEDIA_ACCEPT = 'image/*,video/*,.mkv,.mov'
export const importDialog = async () => { const f = await chooseFiles(DOC_ACCEPT + ',image/*,video/*,audio/*'); if (f.length) await importAny(f) }

export function deleteSelected() {
  const u = ui()
  if (u.presId && u.sel.length && doc().presentations[u.presId]) deleteSlides(u.presId, u.sel)
}
export function toggleOutput(kind: 'audience' | 'stage') {
  const on = kind === 'audience' ? !live().audienceOn : !live().stageOn
  kind === 'audience' ? setAudience(on) : setStage(on)
  if (on && isElectron) {
    const scr = doc().screens.filter((s) => s.kind === kind), ext = ui().displays.filter((d) => !d.primary)
    if (scr.some((s) => s.target === 'auto') && !ext.length) toast(L('외부 모니터가 없어 창으로 띄웁니다. 모니터를 연결하면 자동으로 옮겨 갑니다.', 'No external display. Showing in a window.'))
  }
}

export const COMMANDS: Record<string, () => void> = {
  next, prev, next2: next, prev2: prev, next3: next,
  clearAll, clearSlide: () => clear('slide'), clearMedia: () => clear('media'), clearProps: () => clear('props'), clearAudio: () => clear('audio'), clearMessages: () => clear('messages'), clearAnn: () => clear('announcements'),
  audience: () => toggleOutput('audience'), stage: () => toggleOutput('stage'),
  show: () => setMode('show'), edit: () => setMode('edit'), reflow: () => setMode('reflow'), bible: () => setMode('bible'),
  search: () => openModal('search'), newPres: () => openModal('newPres'), import: () => { importDialog() }, bulkSongs: () => openModal('bulk'), importFolder: async () => { const files = await chooseFiles('', true, true); if (files.length) openModal('folder', { files }) }, media: () => setUI({ mediaOpen: !ui().mediaOpen }), settings: () => openModal('settings', {}), looks: () => openModal('looks'),
  playPause: () => playPause('media'), undo, redo, copy: copySlides, paste: pasteSlides, cut: () => { copySlides(); deleteSelected() },
  duplicate: () => { const u = ui(); const p = doc().presentations[u.presId ?? '']; if (p && u.sel.length) insertSlides(p.id, flatten(p, null).filter((f) => u.sel.includes(f.slide.id)).map((f) => cloneSlide(f.slide)), u.sel.at(-1)) },
  selectAll: () => { const p = doc().presentations[ui().presId ?? '']; if (p) setUI({ sel: flatten(p, null).map((f) => f.slide.id) }) },
  quickEdit: () => { const u = ui(); if (u.sel[0] && doc().presentations[u.presId ?? '']) setUI({ editing: u.sel[0] }) },
  help: () => openModal('keys'), save: () => { flush().then(() => toast(L('저장했습니다', 'Saved'), 'ok')) }, delete: deleteSelected,
  newPlaylist: () => { const id = uid('pl'); edit(L('새 재생목록', 'New playlist'), (d) => { d.playlists.push({ id, name: L('새 재생목록', 'New playlist'), items: [] }) }); setUI({ source: { type: 'playlist', id }, editing: id, presId: null, itemId: null }) },
  newLibrary: () => { const id = uid('l'); edit(L('새 라이브러리', 'New library'), (d) => { d.libraries.push({ id, name: L('새 라이브러리', 'New library') }) }); setUI({ source: { type: 'library', id }, editing: id, presId: null, itemId: null }) },
  addHeader: () => { const pl = curPlaylist(); if (!pl) return toast(L('재생목록을 먼저 선택해 주세요', 'Select a playlist first')); const id = uid('i'); const at = pl.items.findIndex((i) => i.id === ui().itemId); addToPlaylist(pl.id, [{ id, type: 'header', name: L('머리글', 'Header'), color: '#34454f' }], at < 0 ? undefined : at + 1); setUI({ editing: id }) },
  newSlide: () => { if (general()) return addSlide(); const u = ui(); if (u.presId) newSlide(u.presId, u.sel.at(-1)) }, exportBundle: () => openModal('export', { kind: 'bundle' }), exportImages: () => openModal('export', { kind: 'images' }), backup: () => openModal('settings', { tab: 'data' }),
  screens: () => openModal('settings', { tab: 'screens' }), themes: () => openModal('themes'), quickText: () => openModal('text'),
}
export const keyOf = (e: KeyboardEvent): string => {
  const k = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.code === 'Space' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key
  return [(e.metaKey || e.ctrlKey) && 'Mod', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+').replace('Mod+Shift', 'Mod+Shift')
}
const LIVE_KEYS = new Set(['clearAll', 'clearSlide', 'clearMedia', 'clearProps', 'clearAudio', 'clearMessages', 'clearAnn', 'audience', 'stage', 'show', 'edit', 'reflow', 'bible', 'settings', 'search', 'looks', 'help'])
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !['checkbox', 'range', 'color', 'button'].includes((t as HTMLInputElement).type)))

export function onKey(e: KeyboardEvent) {
  if (e.isComposing) return
  const u = ui(), k = keyOf(e), keys = doc().settings.keys
  const cmd = Object.keys(keys).find((c) => keys[c] === k)
  const inText = typing(e.target)
  if (general() && generalKey(e, k, cmd, inText)) return
  // 글자를 입력하는 중에는 지우기 F키와 화면 켜기 같은 송출 명령만 받는다
  if (cmd && LIVE_KEYS.has(cmd) && (!inText || /^F\d+$/.test(k) || k.startsWith('Mod+'))) { e.preventDefault(); COMMANDS[cmd](); return }
  if (k === 'Escape' && u.modal && u.modal.type !== 'setup' && !inText) return closeModal()
  if (inText || u.modal) return
  if (cmd === 'undo' || cmd === 'redo') { e.preventDefault(); COMMANDS[cmd](); return }
  if (u.mode === 'edit') return
  if (e.target instanceof HTMLButtonElement && (k === 'Space' || k === 'Enter') && !(e.target as HTMLElement).closest('.sl')) (e.target as HTMLElement).blur()
  if (cmd) { e.preventDefault(); COMMANDS[cmd](); return }
  if ((k === 'Delete' || k === 'Backspace') && u.sel.length) { e.preventDefault(); return deleteSelected() }
  if (k === 'Escape') { if (u.popover) return setUI({ popover: null }); if (u.mode !== 'show') return setMode('show') }
  if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); return advance(k === 'ArrowDown' ? 1 : -1) }
  if (/^[A-Z]$/.test(k) && jumpToGroup(k)) e.preventDefault()
}
export { closeModal, trigger, applyThemeTo, native }
