import { create } from 'zustand'
import { produce, setAutoFreeze } from 'immer'
import type { Doc, Presentation, ID } from '../model/types'
import { native } from '../lib/bridge'
import { idbLoadAll, idbPutMany } from '../lib/idb'
import { loadIdbMedia } from '../lib/media'
import { sampleDoc } from '../model/sample'
import { migrate } from '../model/defaults'
import { L, setLang } from '../lib/i18n'

// 얼리기는 실수를 찾는 장치라 개발할 때만 쓴다. 곡이 많으면 첫 편집이 느려진다.
setAutoFreeze(import.meta.env.DEV)
interface DocState { doc: Doc; ready: boolean; past: { doc: Doc; label: string }[]; future: { doc: Doc; label: string }[]; saved: 'saved' | 'saving' | 'error'; savedAt: number }
export const useDoc = create<DocState>(() => ({ doc: null as unknown as Doc, ready: false, past: [], future: [], saved: 'saved', savedAt: 0 }))
export const doc = () => useDoc.getState().doc

let lastTag = '', lastAt = 0
/** 문서를 고친다. tag가 같으면 연속 입력을 실행 취소 한 번으로 묶는다. */
export function edit(label: string, fn: (d: Doc) => void, o: { undo?: boolean; tag?: string } = {}) {
  const st = useDoc.getState()
  const next = produce(st.doc, (d) => { fn(d) })
  if (next === st.doc) return
  const t = Date.now()
  if (o.undo === false) { useDoc.setState({ doc: next }); return }
  const merge = !!o.tag && o.tag === lastTag && t - lastAt < 1200 && st.past.length > 0
  lastTag = o.tag ?? ''; lastAt = t
  useDoc.setState({ doc: next, past: merge ? st.past : [...st.past.slice(-149), { doc: st.doc, label }], future: [] })
}
export function editPres(label: string, id: ID, fn: (p: Presentation, d: Doc) => void, o: { undo?: boolean; tag?: string } = {}) {
  edit(label, (d) => { const p = d.presentations[id]; if (p) { fn(p, d); p.updated = Date.now() } }, o)
}
/** 실행 취소가 화면 설정까지 되돌리지는 않게 한다 */
const keep = (to: Doc, cur: Doc): Doc => ({ ...to, settings: cur.settings, screens: cur.screens, looks: cur.looks })
export function undo() {
  const s = useDoc.getState(), p = s.past.at(-1)
  if (!p) return
  lastTag = ''
  useDoc.setState({ doc: keep(p.doc, s.doc), past: s.past.slice(0, -1), future: [...s.future, { doc: s.doc, label: p.label }] })
}
export function redo() {
  const s = useDoc.getState(), f = s.future.at(-1)
  if (!f) return
  lastTag = ''
  useDoc.setState({ doc: keep(f.doc, s.doc), future: s.future.slice(0, -1), past: [...s.past, { doc: s.doc, label: f.label }] })
}

/* ───── 저장 ───── */
const PRE = 'p_'
let base: Doc | null = null
let timer: ReturnType<typeof setTimeout> | null = null

function diff(a: Doc | null, b: Doc): Record<string, string | null> {
  const out: Record<string, string | null> = {}
  const { presentations: _p, ...rest } = b
  if (!a || (Object.keys(rest) as (keyof typeof rest)[]).some((k) => a[k] !== b[k])) out.workspace = JSON.stringify(rest)
  for (const [id, p] of Object.entries(b.presentations)) if (a?.presentations[id] !== p) out[PRE + id] = JSON.stringify(p)
  if (a) for (const id of Object.keys(a.presentations)) if (!b.presentations[id]) out[PRE + id] = null
  return out
}
/** 저장 폴더를 읽지 못한 채 시작했으면 true. 원래 자료를 덮어쓰지 않도록 저장을 막는다. */
let locked = false
export const isLocked = () => locked
export async function flush() {
  if (locked) return useDoc.setState({ saved: 'error' })
  if (timer) { clearTimeout(timer); timer = null }
  const d = doc(), entries = diff(base, d)
  if (!Object.keys(entries).length) return
  useDoc.setState({ saved: 'saving' })
  try {
    if (native) await native.storage.put(entries); else await idbPutMany(entries)
    base = d
    useDoc.setState({ saved: 'saved', savedAt: Date.now() })
  } catch (e) { console.warn('저장 실패, 잠시 뒤 다시 시도', e); useDoc.setState({ saved: 'error' }); timer ??= setTimeout(flush, 5000) }
}
export const fullJson = (d = doc()) => JSON.stringify(d)
export async function restoreDoc(json: string) {
  const d = migrate(JSON.parse(json))
  await loadIdbMedia(Object.values(d.media))
  // 옛 백업에는 사용 모드가 없으므로 지금 모드를 지킨다
  edit('백업 복원', (x) => { const { uiMode, setup } = x.settings; Object.assign(x, d); x.settings = { ...x.settings, uiMode, setup } })
}

/** 자료를 읽고 시작한다. 사용자에게 알릴 문제가 있으면 그 내용을 돌려준다. */
export async function boot(): Promise<{ title: string; text: string } | null> {
  let notice: { title: string; text: string } | null = null
  let entries: Record<string, string> = {}
  try { entries = native ? await native.storage.load() : await idbLoadAll() } catch (e) {
    console.warn('저장소를 열 수 없어 메모리에서만 동작합니다', e)
    locked = true
    if (native) notice = { title: L('저장된 자료를 열지 못했습니다', 'Could not open your library'), text: L('다른 프로그램이 저장 폴더를 쓰고 있을 수 있습니다. 원래 자료를 지키기 위해 이번에는 아무것도 저장하지 않고, 화면에는 예시 자료가 보입니다. 프로그램을 닫았다가 다시 열어 주세요.', 'Another program may be using the library folder. To protect your data nothing will be saved this time, and sample content is shown. Please quit and reopen.') }
  }
  let d: Doc
  if (entries.workspace) {
    const w = JSON.parse(entries.workspace)
    const presentations: Record<string, Presentation> = {}
    for (const [k, v] of Object.entries(entries)) if (k.startsWith(PRE)) {
      try { const p = JSON.parse(v); presentations[p.id] = p } catch { console.error('손상된 프레젠테이션 건너뜀', k) }
    }
    d = migrate({ ...w, presentations })
    base = entries._recovered ? null : d // 되살린 경우에는 곧바로 온전한 파일로 다시 쓴다
  } else {
    d = migrate(sampleDoc())
    d.settings.uiMode = 'general' // 새로 설치한 곳은 쉬운 모드로 시작한다
    // 목록은 잃었지만 곡 파일이 남아 있으면 한 라이브러리에 모아 보여 준다
    const found = Object.entries(entries).filter(([k]) => k.startsWith(PRE)).map(([, v]) => JSON.parse(v) as Presentation)
    if (found.length) d = { ...d, libraries: [...d.libraries, { id: 'l-recovered', name: L('되살린 자료', 'Recovered') }], presentations: { ...d.presentations, ...Object.fromEntries(found.map((p) => [p.id, { ...p, libraryId: 'l-recovered' }])) } }
  }
  setLang(d.settings.lang)
  if (entries._recovered) notice = { title: L('목록 파일이 손상되어 되살렸습니다', 'Library list was repaired'), text: entries._recovered === 'bak' ? L('바로 전에 저장된 상태로 열었습니다. 마지막에 고친 내용이 빠졌는지 확인해 주세요.', 'Opened the previous save. Please check your last changes.') : entries._recovered === 'backup' ? L('가장 최근 백업의 목록으로 열었습니다. 재생목록 순서를 확인해 주세요.', 'Opened the list from the latest backup. Please check your playlists.') : L('쓸 수 있는 백업이 없어, 남아 있는 곡을 "되살린 자료" 라이브러리에 모았습니다.', 'No backup was usable, so remaining items are in the "Recovered" library.') }
  else if (entries._unread) { const n = JSON.parse(entries._unread).length; notice = { title: L('열지 못한 자료가 있습니다', 'Some items could not be opened'), text: L(`프레젠테이션 ${n}개를 읽지 못해 목록에서 빠졌습니다. 파일은 지우지 않았으니 프로그램을 다시 열어 보고, 그래도 안 보이면 설정 › 백업과 복원에서 되돌려 주세요.`, `${n} presentation(s) could not be read. The files are untouched: reopen the app, or restore a backup in Settings.`) } }
  await loadIdbMedia(Object.values(d.media))
  setLang(d.settings.lang)
  useDoc.setState({ doc: d, ready: true, savedAt: Date.now() })
  useDoc.subscribe((s, p) => {
    if (s.doc === p.doc) return
    if (s.doc.settings.lang !== p.doc.settings.lang) setLang(s.doc.settings.lang)
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, 700)
  })
  if (!base) await flush()
  native?.onBeforeQuit(async () => { await flush() })
  if (!native) addEventListener('pagehide', () => { flush() })
  return notice
}
