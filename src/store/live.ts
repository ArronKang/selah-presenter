import { create } from 'zustand'
import type { Action, Doc, ID, LayerKey, LiveState, MediaItem, Packet, PacketSlide, Playback, Presentation, SlideRef } from '../model/types'
import { doc, useDoc } from './doc'
import { setUI, toast, ui, useUI } from './ui'
import { flatten, findSlide } from '../model/flow'
import { playPos } from '../lib/time'
import { native } from '../lib/bridge'

export const useLive = create<LiveState>(() => ({
  slide: null, ann: null, media: null, annMedia: null, audio: null, audioList: [], input: null, props: [], messages: [], timers: {}, stageMessage: '',
  lookId: 'lk-default', layouts: {}, audienceOn: false, stageOn: false, adhoc: {}, cursorItem: null,
}))
export const live = () => useLive.getState()
const set = (p: Partial<LiveState>) => useLive.setState(p)
let k = Date.now() % 1e9
const key = () => ++k

export const getPres = (id: ID | null | undefined): Presentation | undefined => (id ? doc().presentations[id] ?? live().adhoc[id] : undefined)
const playlistOf = (itemId: ID | null) => (itemId ? doc().playlists.find((p) => p.items.some((i) => i.id === itemId)) : undefined)

/* ───── 슬라이드 송출 ───── */
export interface TriggerOpts { itemId?: ID | null; arrangementId?: ID | null; pos?: number }
export function trigger(presId: ID, slideId: ID, o: TriggerOpts = {}) {
  const p = getPres(presId)
  if (!p) return
  const item = o.itemId ? playlistOf(o.itemId)?.items.find((i) => i.id === o.itemId) : undefined
  const arrangementId = o.arrangementId !== undefined ? o.arrangementId : item?.type === 'pres' && item.arrangementId !== undefined ? item.arrangementId : p.arrangementId
  const flat = flatten(p, arrangementId)
  let pos = o.pos ?? flat.findIndex((f) => f.slide.id === slideId)
  if (flat[pos]?.slide.id !== slideId) pos = flat.findIndex((f) => f.slide.id === slideId)
  const f = flat[pos] ?? (() => { const x = findSlide(p, slideId); return x && { slide: x.s } })()
  if (!f || f.slide.disabled) return
  const dest = (item?.type === 'pres' && item.dest) || p.dest
  const ref: SlideRef = { key: key(), presId, slideId, itemId: o.itemId ?? null, arrangementId: arrangementId ?? null, pos: Math.max(0, pos), at: Date.now() }
  set(dest === 'announcements' ? { ann: ref } : { slide: ref, cursorItem: null })
  runActions(f.slide.actions, dest === 'announcements')
  setUI({ presId, itemId: o.itemId ?? null, sel: [slideId], anchor: slideId })
}

type Dir = 1 | -1
function step(ref: SlideRef, dir: Dir): { presId: ID; slideId: ID; pos: number; itemId: ID | null; arrangementId: ID | null } | null {
  const p = getPres(ref.presId)
  if (!p) return null
  const flat = flatten(p, ref.arrangementId)
  let cur = ref.pos
  if (flat[cur]?.slide.id !== ref.slideId) cur = flat.findIndex((f) => f.slide.id === ref.slideId)
  for (let i = cur + dir; i >= 0 && i < flat.length; i += dir) if (!flat[i].slide.disabled) return { presId: p.id, slideId: flat[i].slide.id, pos: i, itemId: ref.itemId, arrangementId: ref.arrangementId }
  return null
}
/** 재생목록에서 이웃 항목의 첫(마지막) 슬라이드 또는 미디어 */
function neighbor(itemId: ID | null, dir: Dir): { media: ID; itemId: ID } | { presId: ID; slideId: ID; pos: number; itemId: ID; arrangementId: ID | null } | null {
  const pl = playlistOf(itemId)
  if (!pl) return null
  for (let i = pl.items.findIndex((x) => x.id === itemId) + dir; i >= 0 && i < pl.items.length; i += dir) {
    const it = pl.items[i]
    if (it.type === 'media' && doc().media[it.mediaId]) return { media: it.mediaId, itemId: it.id }
    if (it.type !== 'pres') continue
    const p = getPres(it.presId)
    if (!p || (it.dest ?? p.dest) === 'announcements') continue
    const aid = it.arrangementId !== undefined ? it.arrangementId : p.arrangementId
    const flat = flatten(p, aid).filter((f) => !f.slide.disabled)
    const f = dir > 0 ? flat[0] : flat.at(-1)
    if (f) return { presId: p.id, slideId: f.slide.id, pos: f.pos, itemId: it.id, arrangementId: aid ?? null }
  }
  return null
}
function go(n: ReturnType<typeof neighbor>) {
  if (!n) return
  if ('media' in n) { triggerMedia(n.media); set({ slide: null, cursorItem: n.itemId }); setUI({ itemId: n.itemId, presId: null, sel: [] }) } else trigger(n.presId, n.slideId, n)
}
export function advance(dir: Dir) {
  const L = live(), U = ui()
  if (L.cursorItem && !L.slide) return go(neighbor(L.cursorItem, dir))
  const cur = L.slide
  // 다른 프레젠테이션을 선택해 둔 상태면 선택한 곳에서 시작한다
  if (!cur || (U.presId && U.presId !== cur.presId) || (U.itemId && cur.itemId && U.itemId !== cur.itemId)) {
    const p = getPres(U.presId)
    if (p) {
      const it = playlistOf(U.itemId)?.items.find((i) => i.id === U.itemId)
      const aid = it?.type === 'pres' && it.arrangementId !== undefined ? it.arrangementId : p.arrangementId
      const flat = flatten(p, aid)
      const at = U.sel.length ? flat.findIndex((f) => f.slide.id === U.sel.at(-1)) : -1
      const f = flat.slice(Math.max(0, at)).find((x) => !x.slide.disabled)
      if (f) return trigger(p.id, f.slide.id, { itemId: U.itemId, pos: f.pos, arrangementId: aid })
    }
    if (!cur) {
      const pl = doc().playlists.find((x) => x.id === U.source.id)
      const first = pl?.items.find((i) => i.type === 'pres')
      if (first?.type === 'pres') { const p2 = getPres(first.presId); const f = p2 && flatten(p2, first.arrangementId ?? p2.arrangementId)[0]; if (f) trigger(first.presId, f.slide.id, { itemId: first.id }) }
      return
    }
  }
  const n = step(cur, dir)
  if (n) return trigger(n.presId, n.slideId, n)
  if (doc().settings.nextItemOnEnd) go(neighbor(cur.itemId, dir))
}
export const next = () => advance(1)
export const prev = () => advance(-1)
/** 그룹 단축 글자(A, C, B…)로 이동 */
export function jumpToGroup(letter: string): boolean {
  const L = live(), U = ui()
  const pid = U.presId ?? L.slide?.presId
  const p = getPres(pid)
  if (!p) return false
  const it = playlistOf(U.itemId)?.items.find((i) => i.id === U.itemId)
  const aid = it?.type === 'pres' && it.arrangementId !== undefined ? it.arrangementId : p.arrangementId
  const flat = flatten(p, aid)
  const hits = flat.filter((f) => f.first && f.group.key?.toUpperCase() === letter.toUpperCase())
  if (!hits.length) return false
  // 같은 그룹이 여러 번 나오면 현재 위치 다음 것으로
  const cur = L.slide?.presId === p.id ? L.slide.pos : -1
  const f = hits.find((h) => h.pos > cur) ?? hits[0]
  trigger(p.id, f.slide.id, { itemId: U.itemId, pos: f.pos, arrangementId: aid })
  return true
}

/* ───── 동작 ───── */
export function runActions(list: Action[], toAnn = false, depth = 0) {
  if (depth > 5) return
  const d = doc()
  for (const a of list) {
    switch (a.type) {
      case 'media': triggerMedia(a.mediaId, toAnn); break
      case 'audio': triggerMedia(a.mediaId); break
      case 'timer': timerOp(a.timerId, a.op); break
      case 'message': a.op === 'show' ? showMessage(a.messageId) : hideMessage(a.messageId); break
      case 'prop': toggleProp(a.propId, a.op === 'show'); break
      case 'clear': a.layer === 'all' ? clearAll() : clear(a.layer); break
      case 'macro': { const m = d.macros.find((x) => x.id === a.macroId); if (m) runActions(m.actions, toAnn, depth + 1); break }
      case 'look': if (d.looks.some((l) => l.id === a.lookId)) set({ lookId: a.lookId }); break
      case 'stage': set({ layouts: { ...live().layouts, ...Object.fromEntries(d.screens.filter((s) => s.kind === 'stage').map((s) => [s.id, a.layoutId])) } }); break
    }
  }
}
export const runMacro = (id: ID) => runActions([{ id: '', type: 'macro', macroId: id }])

/* ───── 미디어 ───── */
export const playback = (m: MediaItem): Playback => ({ key: key(), media: m, playing: true, anchor: Date.now(), pos: 0 })
export function triggerMedia(id: ID, toAnn = false, list?: ID[]) {
  const m = doc().media[id]
  if (!m) return
  if (m.kind === 'audio') return set({ audio: playback(m), audioList: list ?? live().audioList })
  const cur = toAnn ? live().annMedia : live().media
  // 같은 반복 배경이 이미 재생 중이면 처음부터 다시 틀지 않는다
  if (cur?.media.id === id && cur.media.src === m.src && cur.media.fit === m.fit && (m.kind !== 'video' || (cur.media.loop && cur.playing))) return
  set(toAnn ? { annMedia: playback(m) } : { media: playback(m) })
}
export type Deck = 'media' | 'annMedia' | 'audio'
const mod = (d: Deck, fn: (p: Playback) => Partial<Playback>) => { const p = live()[d]; if (p) set({ [d]: { ...p, ...fn(p) } } as any) }
export const playPause = (d: Deck) => mod(d, (p) => ({ playing: !p.playing, pos: playPos(p, Date.now()) >= (p.media.duration ?? Infinity) - 0.05 && !p.playing ? 0 : playPos(p, Date.now()), anchor: Date.now() }))
export const seek = (d: Deck, sec: number) => mod(d, (p) => ({ pos: Math.max(0, Math.min(sec, (p.media.duration ?? 1e9) - 0.05)), anchor: Date.now() }))
export const skip = (d: Deck, by: number) => { const p = live()[d]; if (p) { const n = playPos(p, Date.now()) + by, D = p.media.duration ?? 1e9; seek(d, p.media.loop && D < 1e9 ? ((n % D) + D) % D : n) } }
export const toEnd = (d: Deck, left: number) => { const p = live()[d]; if (p?.media.duration) seek(d, Math.max(0, p.media.duration - left)) }
export const setLoop = (d: Deck, loop: boolean) => mod(d, (p) => ({ media: { ...p.media, loop }, pos: playPos(p, Date.now()), anchor: Date.now() }))
export function nextAudio(dir: Dir = 1) {
  const L = live(), i = L.audioList.indexOf(L.audio?.media.id ?? '')
  if (i < 0 || !L.audioList.length) return
  triggerMedia(L.audioList[(i + dir + L.audioList.length) % L.audioList.length])
}

/* ───── 지우기 ───── */
export function clear(l: LayerKey) {
  if (l === 'slide') set({ slide: null, cursorItem: null })
  else if (l === 'announcements') set({ ann: null, annMedia: null })
  else if (l === 'media') set({ media: null })
  else if (l === 'audio') set({ audio: null })
  else if (l === 'props') set({ props: [] })
  else if (l === 'messages') set({ messages: [] })
  else if (l === 'input') set({ input: null })
}
export const clearAll = () => set({ slide: null, ann: null, annMedia: null, media: null, audio: null, props: [], messages: [], input: null, cursorItem: null })
export const layerActive = (s: LiveState, l: LayerKey): boolean =>
  l === 'slide' ? !!s.slide : l === 'announcements' ? !!(s.ann || s.annMedia) : l === 'media' ? !!s.media : l === 'audio' ? !!s.audio : l === 'props' ? s.props.length > 0 : l === 'messages' ? s.messages.length > 0 : !!s.input

/* ───── 타이머·메시지·소품 ───── */
export function timerOp(id: ID, op: 'start' | 'stop' | 'reset' | 'restart') {
  const r = live().timers[id] ?? { running: false, anchor: 0, acc: 0 }, t = Date.now()
  const n = op === 'start' ? (r.running ? r : { running: true, anchor: t, acc: r.acc }) : op === 'stop' ? { running: false, anchor: 0, acc: r.acc + (r.running ? t - r.anchor : 0) } : op === 'reset' ? { running: false, anchor: 0, acc: 0 } : { running: true, anchor: t, acc: 0 }
  set({ timers: { ...live().timers, [id]: n } })
}
export function showMessage(id: ID, values: Record<string, string> = {}) {
  set({ messages: [...live().messages.filter((m) => m.id !== id), { key: key(), id, values, at: Date.now() }] })
}
export const hideMessage = (id: ID) => set({ messages: live().messages.filter((m) => m.id !== id) })
export function toggleProp(id: ID, on?: boolean) {
  const has = live().props.some((p) => p.id === id), want = on ?? !has
  if (want === has) return
  set({ props: want ? [...live().props, { key: key(), id }] : live().props.filter((p) => p.id !== id) })
}
export const setInput = (deviceId: string, label: string) => set({ input: { key: key(), deviceId, label } })
export const setLook = (id: ID) => set({ lookId: id })
export const setStageMessage = (s: string) => set({ stageMessage: s })
export const setLayout = (screenId: ID, layoutId: ID) => set({ layouts: { ...live().layouts, [screenId]: layoutId } })
export const setAudience = (on: boolean) => set({ audienceOn: on })
export const setStage = (on: boolean) => set({ stageOn: on })
export function setAdhoc(p: Presentation) { set({ adhoc: { [p.id]: p } }) }

/* ───── 출력 패킷 ───── */
const NONE: Packet['mediaTransition'] = { type: 'cut', ms: 0 }
function resolve(d: Doc, L: LiveState, r: SlideRef | null): PacketSlide | null {
  if (!r) return null
  const p = d.presentations[r.presId] ?? L.adhoc[r.presId]
  if (!p) return null
  const flat = flatten(p, r.arrangementId)
  const f = flat[r.pos]?.slide.id === r.slideId ? flat[r.pos] : flat.find((x) => x.slide.id === r.slideId) ?? (() => { const x = findSlide(p, r.slideId); return x ? { slide: x.s, group: x.g, pos: r.pos } : null })()
  if (!f) return null
  return { key: r.key, slide: f.slide, transition: f.slide.transition ?? p.transition ?? d.settings.slideTransition, name: p.name, group: f.group.name, color: f.group.color, pos: f.pos, total: flat.length }
}
let rev = 0
const last: { slide: PacketSlide | null; ann: PacketSlide | null } = { slide: null, ann: null }
export function buildPacket(d: Doc, L: LiveState, identify = 0): Packet {
  // 송출 중인 슬라이드가 삭제돼도 화면이 갑자기 꺼지지 않게 마지막 내용을 유지한다
  const slide = resolve(d, L, L.slide) ?? (L.slide && last.slide?.key === L.slide.key ? last.slide : null)
  const ann = resolve(d, L, L.ann) ?? (L.ann && last.ann?.key === L.ann.key ? last.ann : null)
  last.slide = slide; last.ann = ann
  let nx: PacketSlide | null = null
  if (L.slide) {
    const n = step(L.slide, 1) ?? (d.settings.nextItemOnEnd ? neighbor(L.slide.itemId, 1) : null)
    if (n && 'slideId' in n) nx = resolve(d, L, { ...L.slide, key: 0, ...n })
  }
  const look = d.looks.find((x) => x.id === L.lookId) ?? d.looks[0] ?? null
  const used = new Set(look ? Object.values(look.screens).map((s) => s.themeId).filter(Boolean) : [])
  return {
    rev: ++rev, now: Date.now(), slide, next: nx, ann, media: L.media, annMedia: L.annMedia, mediaTransition: d.settings.mediaTransition ?? NONE, input: L.input,
    props: L.props.flatMap((x) => { const prop = d.props.find((p) => p.id === x.id); return prop ? [{ key: x.key, prop }] : [] }),
    messages: L.messages.flatMap((x) => { const message = d.messages.find((m) => m.id === x.id); return message ? [{ key: x.key, message, values: x.values }] : [] }),
    timers: d.timers.map((t) => ({ ...t, run: L.timers[t.id] ?? { running: false, anchor: 0, acc: 0 } })),
    stageMessage: L.stageMessage, screens: d.screens, look, themes: d.themes.filter((t) => used.has(t.id)), layouts: d.stageLayouts,
    assign: { ...Object.fromEntries(d.screens.filter((s) => s.layoutId).map((s) => [s.id, s.layoutId!])), ...L.layouts },
    audienceOn: L.audienceOn, stageOn: L.stageOn, identify, hideCursor: d.settings.hideCursor,
  }
}
export const usePacketStore = create<{ packet: Packet | null }>(() => ({ packet: null }))

/** 휴대폰 리모컨에 보낼 요약 */
export function remoteState() {
  const d = doc(), L = live(), U = ui()
  const pid = L.slide?.presId ?? U.presId, p = getPres(pid)
  const pl = d.playlists.find((x) => x.items.some((i) => i.id === (L.slide?.itemId ?? U.itemId))) ?? d.playlists.find((x) => x.id === U.source.id)
  return {
    church: d.settings.churchName, playlist: pl ? { name: pl.name, items: pl.items.map((i) => (i.type === 'header' ? { id: i.id, header: i.name, color: i.color } : i.type === 'pres' ? { id: i.id, name: d.presentations[i.presId]?.name ?? '' } : { id: i.id, name: d.media[i.mediaId]?.name ?? '' })) } : null,
    itemId: L.slide?.itemId ?? U.itemId, pres: p ? { id: p.id, name: p.name, slides: flatten(p, L.slide?.presId === p.id ? L.slide.arrangementId : undefined).map((f) => ({ id: f.slide.id, pos: f.pos, g: f.first ? f.group.name : '', c: f.group.color, t: f.slide.els.filter((e) => e.type === 'text' && e.text && e.role !== 'ref').map((e) => e.text).slice(0, 1).join('\n') })) } : null,
    pos: L.slide && L.slide.presId === p?.id ? L.slide.pos : -1, audienceOn: L.audienceOn, layers: { slide: layerActive(L, 'slide'), media: layerActive(L, 'media'), props: layerActive(L, 'props'), messages: layerActive(L, 'messages'), audio: layerActive(L, 'audio'), announcements: layerActive(L, 'announcements') },
    timers: d.timers.map((t) => ({ ...t, run: L.timers[t.id] ?? { running: false, anchor: 0, acc: 0 } })), stageMessage: L.stageMessage, macros: d.macros.map((m) => ({ id: m.id, name: m.name, color: m.color })), now: Date.now(),
  }
}
export function remoteCommand(c: any) {
  switch (c?.cmd) {
    case 'next': return next()
    case 'prev': return prev()
    case 'clear': return c.layer === 'all' ? clearAll() : clear(c.layer)
    case 'slide': return trigger(String(c.presId), String(c.slideId), { itemId: live().slide?.itemId ?? ui().itemId, pos: Number(c.pos) })
    case 'item': {
      const pl = playlistOf(String(c.id)), it = pl?.items.find((i) => i.id === c.id)
      if (it?.type === 'media') return go({ media: it.mediaId, itemId: it.id })
      if (it?.type === 'pres') { const p = getPres(it.presId); if (p) { setUI({ itemId: it.id, presId: p.id, sel: [], source: { type: 'playlist', id: pl!.id } }); const f = flatten(p, it.arrangementId ?? p.arrangementId)[0]; if (f) trigger(p.id, f.slide.id, { itemId: it.id }) } }
      return
    }
    case 'timer': return timerOp(String(c.id), c.op)
    case 'macro': return runMacro(String(c.id))
    case 'stageMessage': return setStageMessage(String(c.text ?? '').slice(0, 300))
    case 'audience': return setAudience(!!c.on)
  }
}

/** 엔진 시작: 패킷 전송, 자동 넘김, 재생 종료 처리 */
export function startEngine() {
  const ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('selah-out') : null
  let queued = false
  const send = () => {
    queued = false
    const packet = buildPacket(doc(), live(), ui().identify)
    usePacketStore.setState({ packet })
    ch?.postMessage({ type: 'packet', packet: JSON.stringify(packet) })
    if (native && ui().net.running) native.net.publish(JSON.stringify(packet), JSON.stringify(remoteState()))
  }
  const kick = () => { if (!queued) { queued = true; queueMicrotask(send) } }
  if (ch) ch.onmessage = (e) => { if (e.data?.type === 'hello') kick() }
  useDoc.subscribe((a, b) => { if (a.doc !== b.doc) kick() })
  useLive.subscribe(kick)
  useUI.subscribe((a, b) => { if (a.identify !== b.identify || a.net.running !== b.net.running || (a.net.running && (a.presId !== b.presId || a.source !== b.source || a.net.clients !== b.net.clients))) kick() })
  native?.net.onCommand(remoteCommand)
  set({ lookId: doc().looks[0]?.id ?? '' })
  send()

  const auto = (r: SlideRef | null, isAnn: boolean) => {
    if (!r) return
    const p = getPres(r.presId)
    if (!p?.auto.on || Date.now() - r.at < p.auto.sec * 1000) return
    let n = step(r, 1)
    if (!n && p.auto.loop) { const f = flatten(p, r.arrangementId).find((x) => !x.slide.disabled); if (f && f.slide.id !== r.slideId) n = { presId: p.id, slideId: f.slide.id, pos: f.pos, itemId: r.itemId, arrangementId: r.arrangementId } }
    if (!n) return
    const f = flatten(p, n.arrangementId)[n.pos]
    const ref = { key: key(), at: Date.now(), ...n }
    set(isAnn ? { ann: ref } : { slide: ref })
    runActions(f.slide.actions, isAnn)
  }
  const ended = (d: Deck) => {
    const p = live()[d]
    if (!p?.playing || p.media.loop || !p.media.duration || playPos(p, Date.now()) < p.media.duration - 0.03) return
    if (d === 'audio') { if (p.media.end === 'next' && live().audioList.length > 1) nextAudio(1); else set({ audio: null }); return }
    if (p.media.end === 'clear') set({ [d]: null } as any)
    else { mod(d, () => ({ playing: false, pos: p.media.duration! })); if (p.media.end === 'next' && d === 'media') next() }
  }
  setInterval(() => {
    auto(live().slide, false); auto(live().ann, true)
    ended('media'); ended('annMedia'); ended('audio')
    const M = live().messages.filter((m) => { const s = doc().messages.find((x) => x.id === m.id)?.hideAfter; return !s || Date.now() - m.at < s * 1000 })
    if (M.length !== live().messages.length) set({ messages: M })
  }, 100)
}
export const identifyScreens = () => { setUI({ identify: Date.now() + 3000 }); toast('각 화면에 번호를 3초 동안 표시합니다') }
