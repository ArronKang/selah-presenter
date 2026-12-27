import { doc, edit, useDoc } from './doc'
import { openModal, setUI, toast, ui } from './ui'
import { clear, clearAll, jumpToGroup, live, next, trigger, triggerMedia, useLive } from './live'
import { setMode, toggleOutput } from './commands'
import { newSlide } from './ops'
import { flatten, mediaBefore } from '../model/flow'
import type { ID, Presentation } from '../model/types'
import { L } from '../lib/i18n'

/** 일반 모드: 배치는 그대로 두고 자주 쓰는 기능만 보이며 PPT 단축키를 쓴다. 전문가 모드: 모든 기능을 보인다. */
export const useGeneral = () => useDoc((s) => s.doc.settings.uiMode === 'general')
export const general = () => doc().settings.uiMode === 'general'
/** 코어 4개 이하이거나 메모리 4GB 이하이면 느린 PC로 본다 */
const weak = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 4 || ((navigator as any).deviceMemory || 8) <= 4)
export const useLite = () => useDoc((s) => (s.doc.settings.lite === 'auto' ? weak : s.doc.settings.lite === 'on'))
export function setUiMode(m: 'general' | 'expert') {
  if (doc().settings.uiMode === m) return
  edit('', (d) => { d.settings.uiMode = m }, { undo: false })
  // 화면에 나가고 있는 내용은 건드리지 않는다
  if (m === 'general' && ui().mode === 'reflow') setMode('show')
  setUI({ popover: null })
}

/** 슬라이드 쇼 시작. first면 처음부터, 아니면 지금 고른 슬라이드부터 */
export function startShow(first: boolean) {
  let u = ui()
  const d = doc()
  if (!d.presentations[u.presId ?? ''] && !u.itemId) {
    const f = d.playlists.find((x) => x.id === u.source.id)?.items.find((i) => i.type === 'pres' && d.presentations[i.presId])
    if (f?.type === 'pres') { setUI({ presId: f.presId, itemId: f.id, sel: [] }); u = ui() }
  }
  const p = d.presentations[u.presId ?? '']
  const it = d.playlists.flatMap((x) => x.items).find((i) => i.id === u.itemId)
  const media = it?.type === 'media' ? it.mediaId : null
  if (!p && !media) return toast(L('쇼로 보여 줄 곡을 왼쪽에서 먼저 골라 주세요', 'Pick something on the left first'))
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  const at = u.target?.type === 'slide' ? u.target.slideId : u.sel.at(-1)
  if (!live().audienceOn) toggleOutput('audience')
  setMode('show')
  if (media) return triggerMedia(media)
  const aid = it?.type === 'pres' && it.arrangementId !== undefined ? it.arrangementId : p.arrangementId
  const flat = flatten(p, aid).filter((f) => !f.slide.disabled), f = (!first && flat.find((x) => x.slide.id === at)) || flat[0]
  if (f) { carryBg(p, f.pos, aid ?? null); trigger(p.id, f.slide.id, { itemId: u.itemId, pos: f.pos, arrangementId: aid ?? null }) }
}
/** 곡 중간부터 띄워도 앞에서 정한 배경이 함께 나오게 한다 */
export function carryBg(p: Presentation, pos: number, aid: ID | null) {
  if (live().slide?.presId === p.id && live().media) return
  const m = mediaBefore(flatten(p, aid), pos)
  if (m) triggerMedia(m); else clear('media')
}
export function endShow() {
  const s = live().slide
  if (live().audienceOn) toggleOutput('audience')
  clearAll()
  if (s && doc().presentations[s.presId]) setUI({ presId: s.presId, itemId: s.itemId, sel: [s.slideId] })
}
export const askEndShow = () => openModal('confirm', { title: L('쇼 끝내기', 'End Show'), text: L('슬라이드 쇼를 끝낼까요? 자막 화면이 꺼집니다.', 'End the slide show? The output turns off.'), ok: L('끝내기', 'End'), run: endShow })

/** PPT의 B 키: 화면을 검게 했다가 다시 누르면 돌아온다 */
let hidden: { presId: ID; slideId: ID; itemId: ID | null; arrangementId: ID | null; pos: number; media: ReturnType<typeof live>['media'] } | null = null
export function blackout() {
  const s = live().slide
  if (s) { hidden = { presId: s.presId, slideId: s.slideId, itemId: s.itemId, arrangementId: s.arrangementId, pos: s.pos, media: live().media }; clear('slide'); clear('media') }
  else if (hidden) { const h = hidden; hidden = null; if (h.media) useLive.setState({ media: h.media }); trigger(h.presId, h.slideId, h) }
}
useLive.subscribe((a, b) => { if (a.slide && !b.slide) hidden = null })

export function addSlide() {
  const u = ui(), pid = u.target?.type === 'slide' ? u.target.presId : u.presId
  if (!pid || !doc().presentations[pid]) return openModal('newPres')
  const id = newSlide(pid, u.target?.type === 'slide' ? u.target.slideId : u.sel.at(-1))
  if (id) setUI(u.mode === 'edit' ? { target: { type: 'slide', presId: pid, slideId: id }, sel: [id] } : { sel: [id] })
}

/** 전문가 모드에서만 쓰는 명령 */
const EXPERT = new Set(['reflow', 'looks', 'stage'])
/** 일반 모드의 PPT식 단축키. 처리했으면 true */
export function generalKey(e: KeyboardEvent, k: string, cmd: string | undefined, inText: boolean): boolean {
  const u = ui(), on = live().audienceOn, yes = (f: () => void) => { e.preventDefault(); f(); return true }
  if (u.modal) return cmd !== undefined && (EXPERT.has(cmd) || k === 'F5')
  if (k === 'F5') return yes(() => startShow(true))
  if (k === 'Shift+F5') return yes(() => startShow(false))
  if (cmd && EXPERT.has(cmd) && !(cmd === 'stage' && live().stageOn)) return yes(() => toast(L('전문가 모드에서 쓰는 기능입니다', 'Available in Expert mode')))
  if (inText) return false
  if (k === 'Mod+M' && u.mode === 'edit') return yes(addSlide)
  if (u.mode !== 'show' || u.editing) return false
  if (k === 'Escape' && on && !u.popover) return yes(askEndShow)
  // B는 브리지 같은 그룹 단축 글자로 먼저 쓰고, 그런 그룹이 없으면 PPT처럼 검은 화면
  if (k === '.' || (k === 'B' && !jumpToGroup(k))) return yes(blackout)
  if (k === 'Enter' && on && !(e.target instanceof HTMLButtonElement)) return yes(() => { next() })
  return k === 'B'
}
