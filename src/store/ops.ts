import type { Action, Doc, El, Group, ID, MediaItem, Playlist, PlaylistItem, Presentation, Slide } from '../model/types'
import { doc, edit, editPres } from './doc'
import { setUI, toast, ui } from './ui'
import { applyTheme, clonePresentation, cloneSlide, group, presentation, slide, textEl, uid } from '../model/make'
import { findSlide, flatten } from '../model/flow'
import { G } from '../model/sample'
import { L } from '../lib/i18n'

export const curPlaylist = () => { const u = ui(); return u.source.type === 'playlist' ? doc().playlists.find((p) => p.id === u.source.id) : undefined }
export const curLibrary = () => { const u = ui(); return u.source.type === 'library' ? doc().libraries.find((p) => p.id === u.source.id) : undefined }
export const defaultLib = () => curLibrary()?.id ?? doc().libraries[0].id
export const themeOf = (id: ID | null | undefined) => doc().themes.find((t) => t.id === id)

export function selectPres(presId: ID, itemId: ID | null = null) {
  setUI({ presId, itemId, sel: [], scrollTo: { presId, itemId, n: Date.now() } })
}
export function openInLibrary(presId: ID) {
  const p = doc().presentations[presId]
  if (p) { setUI({ source: { type: 'library', id: p.libraryId }, mode: 'show' }); selectPres(presId) }
}

/* ───── 프레젠테이션 ───── */
export function addPresentations(list: Presentation[], o: { select?: boolean; toPlaylist?: boolean } = {}) {
  if (!list.length) return
  const pl = o.toPlaylist !== false ? curPlaylist() : undefined
  const items: PlaylistItem[] = list.map((p) => ({ id: uid('i'), type: 'pres', presId: p.id }))
  edit(L('프레젠테이션 추가', 'Add presentation'), (d) => {
    list.forEach((p) => { d.presentations[p.id] = p })
    if (pl) { const t = d.playlists.find((x) => x.id === pl.id)!; const at = t.items.findIndex((i) => i.id === ui().itemId); at >= 0 ? t.items.splice(at + 1, 0, ...items) : t.items.push(...items) }
  })
  if (o.select !== false) {
    if (!pl) setUI({ source: { type: 'library', id: list[0].libraryId } })
    selectPres(list[0].id, pl ? items[0].id : null)
  }
}
export function duplicatePres(id: ID) { const p = doc().presentations[id]; if (p) { const c = clonePresentation(p, uniqueName(p.name)); edit(L('복제', 'Duplicate'), (d) => { d.presentations[c.id] = c }); toast(L(`"${c.name}"을(를) 만들었습니다`, `Created "${c.name}"`), 'ok') } }
export function uniqueName(base: string) {
  const names = new Set(Object.values(doc().presentations).map((p) => p.name))
  if (!names.has(base)) return base
  const root = base.replace(/ \d+$/, '')
  for (let i = 2; ; i++) if (!names.has(`${root} ${i}`)) return `${root} ${i}`
}
export function deletePres(ids: ID[]) {
  edit(L('프레젠테이션 삭제', 'Delete presentation'), (d) => {
    ids.forEach((id) => delete d.presentations[id])
    d.playlists.forEach((p) => { p.items = p.items.filter((i) => i.type !== 'pres' || !ids.includes(i.presId)) })
  })
  if (ids.includes(ui().presId ?? '')) setUI({ presId: null, itemId: null, sel: [] })
}

/* ───── 재생목록 ───── */
export function addToPlaylist(plId: ID, items: PlaylistItem[], at?: number) {
  edit(L('재생목록에 추가', 'Add to playlist'), (d) => { const p = d.playlists.find((x) => x.id === plId); if (p) at === undefined ? p.items.push(...items) : p.items.splice(at, 0, ...items) })
}
export const presItem = (presId: ID): PlaylistItem => ({ id: uid('i'), type: 'pres', presId })
export const mediaItem = (mediaId: ID): PlaylistItem => ({ id: uid('i'), type: 'media', mediaId })
export const HEADER_COLORS: [string, string, string][] = [['초록', 'Green', '#3b4d33'], ['파랑', 'Blue', '#34454f'], ['하늘', 'Sky', '#2f7fae'], ['갈색', 'Brown', '#594834'], ['빨강', 'Red', '#6b2f2b'], ['보라', 'Purple', '#4a3550'], ['회색', 'Gray', '#4a4a4a']]
export function moveItem(from: ID, itemId: ID, to: ID, at: number) {
  edit(L('항목 이동', 'Move item'), (d) => {
    const a = d.playlists.find((p) => p.id === from)!, b = d.playlists.find((p) => p.id === to)!
    const i = a.items.findIndex((x) => x.id === itemId)
    if (i < 0) return
    const [x] = a.items.splice(i, 1)
    b.items.splice(a === b && i < at ? at - 1 : at, 0, x)
  })
}

/* ───── 슬라이드 ───── */
export function insertSlides(presId: ID, list: Slide[], after?: ID | null) {
  editPres(L('슬라이드 추가', 'Add slides'), presId, (p) => {
    const f = after ? findSlide(p as Presentation, after) : null
    if (f) p.groups[f.gi].slides.splice(f.si + 1, 0, ...list)
    else if (p.groups.length) p.groups.at(-1)!.slides.push(...list)
    else p.groups.push(group(G('1절')[0]!, G('1절')[1]!, list))
  })
  if (list.length) setUI({ presId, sel: list.map((s) => s.id), anchor: list[0].id })
}
export function newSlide(presId: ID, after?: ID | null) {
  const p = doc().presentations[presId]
  if (!p) return
  const base = after ? findSlide(p, after)?.s : flatten(p, null).at(-1)?.slide
  const has = base?.els.some((e) => e.type === 'text')
  const s = has ? { ...cloneSlide(base!), actions: [], notes: undefined } : applyTheme(slide([textEl(L('새 슬라이드', 'New slide'))]), themeOf(doc().settings.defaultThemeId))
  if (has) s.els = s.els.map((e) => (e.type === 'text' && !e.link ? { ...e, text: e.role === 'main' || !e.role ? L('새 슬라이드', 'New slide') : '', marks: undefined } : e))
  insertSlides(presId, [s], after)
  return s.id
}
export function deleteSlides(presId: ID, ids: ID[]) {
  editPres(L('슬라이드 삭제', 'Delete slides'), presId, (p) => {
    p.groups.forEach((g) => { g.slides = g.slides.filter((s) => !ids.includes(s.id)) })
    const gone = p.groups.filter((g) => !g.slides.length).map((g) => g.id)
    p.groups = p.groups.filter((g) => g.slides.length)
    p.arrangements.forEach((a) => { a.groupIds = a.groupIds.filter((x) => !gone.includes(x)) })
  })
  setUI({ sel: [] })
}
export function editSlides(label: string, presId: ID, ids: ID[], fn: (s: Slide, g: Group) => void, tag?: string) {
  editPres(label, presId, (p) => p.groups.forEach((g) => g.slides.forEach((s) => { if (ids.includes(s.id)) fn(s, g) })), { tag })
}
/** 선택한 슬라이드를 새 그룹으로 묶는다. 연속된 구간마다 하나씩 만든다. */
export function setGroup(presId: ID, ids: ID[], name: string, color: string, key?: string) {
  editPres(L('그룹 지정', 'Set group'), presId, (p) => {
    const out: Group[] = []
    const remap = new Map<ID, ID[]>()
    for (const g of p.groups) {
      const parts: Group[] = []
      for (const s of g.slides) {
        const hit = ids.includes(s.id), last = parts.at(-1)
        const lastHit = last ? ids.includes(last.slides[0].id) : null
        if (last && lastHit === hit) last.slides.push(s)
        else parts.push(hit ? { id: uid('g'), name, color, key, slides: [s] } : { ...g, id: parts.some((x) => x.id === g.id) ? uid('g') : g.id, slides: [s] })
      }
      remap.set(g.id, parts.map((x) => x.id))
      out.push(...parts)
    }
    // 이웃한 같은 이름의 새 그룹은 하나로 합친다
    const merged: Group[] = []
    for (const g of out) {
      const l = merged.at(-1)
      if (l && l.name === g.name && l.color === g.color && ids.includes(l.slides[0].id) && ids.includes(g.slides[0].id)) { l.slides.push(...g.slides); remap.forEach((v) => { const i = v.indexOf(g.id); if (i >= 0) v[i] = l.id }) } else merged.push(g)
    }
    p.groups = merged
    p.arrangements.forEach((a) => { a.groupIds = a.groupIds.flatMap((x) => [...new Set(remap.get(x) ?? [x])]) })
  })
}
export function moveSlides(presId: ID, ids: ID[], targetId: ID, after: boolean) {
  if (ids.includes(targetId)) return
  editPres(L('슬라이드 이동', 'Move slides'), presId, (p) => {
    const moved: Slide[] = []
    p.groups.forEach((g) => { g.slides = g.slides.filter((s) => { if (ids.includes(s.id)) { moved.push(s); return false } return true }) })
    const g = p.groups.find((x) => x.slides.some((s) => s.id === targetId))!
    g.slides.splice(g.slides.findIndex((s) => s.id === targetId) + (after ? 1 : 0), 0, ...moved)
    const gone = p.groups.filter((x) => !x.slides.length).map((x) => x.id)
    p.groups = p.groups.filter((x) => x.slides.length)
    p.arrangements.forEach((a) => { a.groupIds = a.groupIds.filter((x) => !gone.includes(x)) })
  })
}
export function addAction(presId: ID, ids: ID[], a: Action) {
  editSlides(L('동작 추가', 'Add action'), presId, ids, (s) => {
    if (a.type === 'media') s.actions = s.actions.filter((x) => x.type !== 'media')
    s.actions.push({ ...a, id: uid('a') })
  })
}
export function setMainText(s: Slide, text: string) {
  const t = s.els.find((e) => e.type === 'text' && e.role === 'main' && !e.link) ?? s.els.find((e) => e.type === 'text' && (!e.link || e.link.type === 'none'))
  if (t) { if (t.text !== text) { t.text = text; t.marks = undefined } } else if (text) s.els.push(applyTheme(slide([textEl(text)]), themeOf(doc().settings.defaultThemeId)).els[0])
}
export function applyThemeTo(presId: ID, ids: ID[] | null, themeId: ID, themeSlideId?: ID) {
  const t = themeOf(themeId)
  if (!t) return
  editPres(L('테마 적용', 'Apply theme'), presId, (p) => p.groups.forEach((g) => { g.slides = g.slides.map((s) => (ids && !ids.includes(s.id) ? s : applyTheme(s as Slide, t, themeSlideId))) }))
}

/* ───── 가사 → 슬라이드 ───── */
const HEAD = /^\s*[[(<{]?\s*(\d+\s*절|절\s*\d+|verse\s*\d*|v\d+|후렴\s*\d*|chorus\s*\d*|c\d?|프리\s*코러스\s*\d*|pre-?chorus\s*\d*|브[릿리]지\s*\d*|bridge\s*\d*|b\d?|태그|tag|전주|intro|간주|interlude|엔딩|outro|ending)\s*[\])>}]?\s*:?\s*$/i
export function groupFromHead(h: string): [string, string, string?] {
  const s = h.toLowerCase().replace(/[\[\]()<>{}:\s]/g, ''), n = s.match(/\d+/)?.[0]
  const pick = (name: string): [string, string, string?] => { const g = doc()?.groups.find((x) => x.name === name); if (g) return [g.name, g.color, g.key]; const d = G(name); return [d[0]!, d[1]!, d[2]] }
  if (/절|verse|^v\d/.test(s)) { const k = Number(n ?? 1); return k <= 5 ? pick(`${k}절`) : [`${k}절`, '#062c48'] }
  if (/프리|pre/.test(s)) return pick('프리코러스')
  if (/후렴|chorus|^c\d?$/.test(s)) return pick(n && Number(n) > 1 ? '후렴 2' : '후렴')
  if (/브[릿리]지|bridge|^b\d?$/.test(s)) return pick(n && Number(n) > 1 ? '브릿지 2' : '브릿지')
  if (/태그|tag/.test(s)) return pick('태그')
  if (/전주|intro/.test(s)) return pick('전주')
  if (/간주|interlude/.test(s)) return pick('간주')
  return pick('엔딩')
}
export interface LyricBlock { head: [string, string, string?]; slides: string[] }
export function parseLyrics(text: string, lines: number): LyricBlock[] {
  const out: LyricBlock[] = []
  let cur: LyricBlock | null = null, buf: string[] = [], auto = 0
  const flushBuf = () => {
    const ls = buf.map((l) => l.trim()).filter(Boolean); buf = []
    if (!ls.length) return
    if (!cur) { auto++; cur = { head: groupFromHead(`${auto}절`), slides: [] }; out.push(cur) }
    const n = lines > 0 ? lines : ls.length
    // 마지막에 한 줄만 외톨이로 남지 않게 고르게 나눈다
    const cnt = Math.ceil(ls.length / n)
    let i = 0
    for (let k = 0; k < cnt; k++) { const take = Math.ceil((ls.length - i) / (cnt - k)); cur.slides.push(ls.slice(i, i + take).join('\n')); i += take }
  }
  let explicit = false
  for (const l of text.normalize('NFC').split(/\r?\n/)) {
    if (HEAD.test(l) && l.trim()) { flushBuf(); explicit = true; cur = { head: groupFromHead(l), slides: [] }; out.push(cur); continue }
    if (!l.trim()) { flushBuf(); if (!explicit) cur = null; continue }
    buf.push(l)
  }
  flushBuf()
  return out.filter((b) => b.slides.length)
}
export function lyricsToPres(name: string, libraryId: ID, blocks: LyricBlock[], themeId: ID | null, mediaId?: ID | null): Presentation {
  const th = themeOf(themeId)
  const groups: Group[] = []
  const seen = new Map<string, ID>(), order: ID[] = []
  for (const b of blocks) {
    // 같은 이름·같은 가사가 반복되면 배열로 처리한다
    const k = b.head[0] + '|' + b.slides.join('|')
    const hit = seen.get(k)
    if (hit) { order.push(hit); continue }
    const g = group(b.head[0], b.head[1], b.slides.map((t) => applyTheme(slide([textEl(t)]), th)), b.head[2])
    seen.set(k, g.id); order.push(g.id); groups.push(g)
  }
  const p = presentation(name, libraryId, groups)
  if (order.length > groups.length) { const a = { id: uid('ar'), name: L('기본 배열', 'Default'), groupIds: order }; p.arrangements = [a]; p.arrangementId = a.id }
  if (mediaId) {
    const z = G('빈 화면'), g = group(z[0]!, z[1]!, [slide([], { actions: [{ id: uid('a'), type: 'media', mediaId }] })], z[2])
    p.groups.unshift(g); p.arrangements.forEach((a) => a.groupIds.unshift(g.id))
  }
  return p
}

/* ───── 미디어 ───── */
export function addMedia(list: MediaItem[], playlistId?: ID, audio = false) {
  if (!list.length) return
  edit(L('미디어 추가', 'Add media'), (d) => {
    list.forEach((m) => { d.media[m.id] = m })
    const vis = list.filter((m) => m.kind !== 'audio').map((m) => m.id), aud = list.filter((m) => m.kind === 'audio').map((m) => m.id)
    const put = (arr: Doc['mediaPlaylists'], id: ID, ids: ID[], name: string) => {
      if (!ids.length) return
      let p = arr.find((x) => x.id === id && !x.isFolder) ?? arr.find((x) => !x.isFolder)
      if (!p) { p = { id: uid('mp'), name, mediaIds: [] }; arr.push(p) }
      p.mediaIds.push(...ids)
    }
    put(d.mediaPlaylists, audio ? ui().mediaPl : playlistId ?? ui().mediaPl, vis, L('가져온 미디어', 'Imported'))
    put(d.audioPlaylists, audio ? playlistId ?? ui().audioPl : ui().audioPl, aud, L('오디오', 'Audio'))
  })
}
export const removeEmpty = (els: El[]) => els.filter((e) => e.type !== 'text' || (e.text ?? '').trim() || e.link)
export type { Playlist }
