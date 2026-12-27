import type { Presentation, Slide, Group, Doc, Playlist, ID } from './types'

export interface FlatSlide { slide: Slide; group: Group; first: boolean; pos: number; gi: number }

const cache = new WeakMap<Presentation, Map<string, FlatSlide[]>>()

/** 배열(Arrangement) 순서대로 펼친 슬라이드 목록 */
export function flatten(p: Presentation, arrangementId?: ID | null): FlatSlide[] {
  const aid = arrangementId === undefined ? p.arrangementId : arrangementId
  let m = cache.get(p)
  if (!m) cache.set(p, (m = new Map()))
  const k = aid ?? ''
  const hit = m.get(k)
  if (hit) return hit
  const arr = aid ? p.arrangements.find((a) => a.id === aid) : null
  const groups = arr ? arr.groupIds.map((id) => p.groups.find((g) => g.id === id)).filter((g): g is Group => !!g) : p.groups
  const out: FlatSlide[] = []
  groups.forEach((g, gi) => g.slides.forEach((slide, i) => out.push({ slide, group: g, first: i === 0, pos: out.length, gi })))
  m.set(k, out)
  return out
}
export const slideCount = (p: Presentation) => p.groups.reduce((a, g) => a + g.slides.length, 0)

export function findSlide(p: Presentation, slideId: ID): { g: Group; gi: number; s: Slide; si: number } | null {
  for (let gi = 0; gi < p.groups.length; gi++) {
    const si = p.groups[gi].slides.findIndex((s) => s.id === slideId)
    if (si >= 0) return { g: p.groups[gi], gi, s: p.groups[gi].slides[si], si }
  }
  return null
}

const byName = new Intl.Collator('ko', { numeric: true })
export const presInLibrary = (d: Doc, libId: ID) =>
  Object.values(d.presentations).filter((p) => p.libraryId === libId).sort((a, b) => byName.compare(a.name, b.name))

export const playlistPres = (d: Doc, pl: Playlist | undefined) =>
  (pl?.items ?? []).flatMap((it) => (it.type === 'pres' && d.presentations[it.presId] ? [{ it, p: d.presentations[it.presId] }] : []))

/** pos번째 슬라이드까지 오면서 마지막으로 깔린 배경 미디어 */
export function mediaBefore(flat: FlatSlide[], pos: number): ID | null {
  for (let i = Math.min(pos, flat.length - 1); i >= 0; i--) { const a = flat[i].slide.actions.find((x) => x.type === 'media'); if (a?.type === 'media') return a.mediaId }
  return null
}
