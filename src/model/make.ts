import type { El, Group, Slide, TextStyle, Presentation, Shadow, Theme } from './types'
import { SW, SH } from './types'

let n = 0
export const uid = (p = '') => p + Date.now().toString(36) + (n++ % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 7)

export const FONT = 'Pretendard Variable'
export const shadow = (on = true, o: Partial<Shadow> = {}): Shadow => ({ on, color: '#000000', opacity: 0.6, blur: 14, x: 0, y: 4, ...o })
export const textStyle = (o: Partial<TextStyle> = {}): TextStyle => ({
  font: FONT, size: 84, weight: 700, color: '#ffffff', align: 'center', valign: 'middle', line: 1.35, spacing: 0,
  stroke: 0, strokeColor: '#000000', shadow: shadow(), bar: false, barColor: '#ffffff', barPad: 18, shrink: true, ...o,
})
export const el = (o: Partial<El> & { type: El['type'] }): El => ({
  id: uid('e'), name: o.type === 'text' ? '텍스트' : o.type === 'image' ? '이미지' : '도형',
  x: 160, y: 140, w: SW - 320, h: SH - 280, rot: 0, opacity: 1, fill: o.type === 'shape' ? 'solid' : 'none',
  color: '#1f6feb', color2: '#7c2bbd', angle: 90, border: 0, borderColor: '#ffffff', radius: 0,
  ...(o.type === 'shape' ? { shape: 'rect' as const } : {}), ...o,
})
export const textEl = (text: string, ts: Partial<TextStyle> = {}, o: Partial<El> = {}): El =>
  el({ type: 'text', text, role: 'main', ts: textStyle(ts), ...o })

export const slide = (els: El[] = [], o: Partial<Slide> = {}): Slide => ({ id: uid('s'), els, bg: null, actions: [], ...o })
export const group = (name: string, color: string, slides: Slide[], key?: string): Group => ({ id: uid('g'), name, color, slides, key })
export const presentation = (name: string, libraryId: string, groups: Group[], o: Partial<Presentation> = {}): Presentation => ({
  id: uid('p'), name, libraryId, groups, arrangements: [], arrangementId: null, transition: null,
  auto: { on: false, sec: 8, loop: true }, dest: 'slide', created: Date.now(), updated: Date.now(), ...o,
})

export const cloneEl = (e: El): El => ({ ...structuredClone(e), id: uid('e') })
export const cloneSlide = (s: Slide): Slide => {
  const c = structuredClone(s)
  return { ...c, id: uid('s'), els: c.els.map((e) => ({ ...e, id: uid('e') })), actions: c.actions.map((a) => ({ ...a, id: uid('a') })) }
}
export const cloneGroup = (g: Group): Group => ({ ...g, id: uid('g'), slides: g.slides.map(cloneSlide) })
export const clonePresentation = (p: Presentation, name: string): Presentation => {
  const map = new Map<string, string>()
  const groups = p.groups.map((g) => { const c = cloneGroup(g); map.set(g.id, c.id); return c })
  const am = new Map<string, string>()
  const arrangements = p.arrangements.map((a) => { const id = uid('ar'); am.set(a.id, id); return { ...a, id, groupIds: a.groupIds.map((x) => map.get(x)!).filter(Boolean) } })
  return { ...structuredClone(p), id: uid('p'), name, groups, arrangements, arrangementId: p.arrangementId ? am.get(p.arrangementId) ?? null : null, created: Date.now(), updated: Date.now() }
}

/** 슬라이드의 대표 글자(자막 본문) */
export const slideText = (s: Slide): string =>
  s.els.filter((e) => e.type === 'text' && !e.hidden && (!e.link || e.link.type === 'none')).map((e) => e.text ?? '').filter(Boolean).join('\n')
export const mainText = (s: Slide): string => {
  const t = s.els.filter((e) => e.type === 'text' && !e.hidden && (!e.link || e.link.type === 'none'))
  return (t.find((e) => e.role === 'main') ?? t[0])?.text ?? ''
}

/** 테마 입히기: 글자는 슬라이드 것을, 모양은 테마 것을 쓴다. */
export function applyTheme(s: Slide, theme: Theme | undefined, themeSlideId?: string): Slide {
  if (!theme || !theme.slides.length) return s
  const texts = s.els.filter((e) => e.type === 'text' && (!e.link || e.link.type === 'none') && (e.text ?? '').trim() !== '')
  const linked = s.els.filter((e) => e.link && e.link.type !== 'none')
  const images = s.els.filter((e) => e.type === 'image')
  if (!texts.length) {
    // 글자가 없는 슬라이드(이미지·빈 화면)는 테마 배경만 빼고 그대로 둔다
    return themeSlideId ? { ...s, bg: theme.slides.find((t) => t.id === themeSlideId)?.bg ?? s.bg } : s
  }
  const roles = new Set(texts.map((e) => e.role ?? 'main'))
  const score = (els: El[]) => {
    const r = new Set(els.filter((e) => e.type === 'text').map((e) => e.role ?? 'main'))
    let v = 0
    roles.forEach((x) => { v += r.has(x) ? 2 : -1 })
    r.forEach((x) => { if (!roles.has(x)) v -= 1 })
    return v
  }
  const t = theme.slides.find((x) => x.id === themeSlideId) ?? [...theme.slides].sort((a, b) => score(b.els) - score(a.els))[0]
  const pool = [...texts]
  const take = (role: El['role']) => {
    let i = pool.findIndex((e) => (e.role ?? 'main') === (role ?? 'main'))
    if (i < 0 && (role ?? 'main') === 'main') i = 0
    return i >= 0 && pool.length ? pool.splice(i, 1)[0] : undefined
  }
  const out: El[] = []
  let lastMain = -1
  for (const te of t.els) {
    if (te.type !== 'text' || (te.link && te.link.type !== 'none')) { out.push({ ...te, id: s.id + te.id }); continue }
    const srcEl = take(te.role)
    if (!srcEl) continue
    out.push({ ...te, id: srcEl.id, name: srcEl.name, text: srcEl.text, marks: srcEl.marks, role: srcEl.role ?? te.role })
    if ((te.role ?? 'main') === 'main') lastMain = out.length - 1
  }
  // 테마에 자리가 없는 글은 본문 아래에 붙여 잃어버리지 않게 한다
  const rest = pool.filter((e) => e.role !== 'ref')
  if (rest.length && lastMain >= 0) {
    const m = out[lastMain]
    out[lastMain] = { ...m, text: [m.text, ...rest.map((e) => e.text)].filter(Boolean).join('\n') }
  }
  return { ...s, bg: t.bg, els: [...images, ...out, ...linked] }
}

/** 텍스트가 바뀌었을 때 부분 서식 위치를 보존한다 */
export function shiftMarks(marks: El['marks'], before: string, after: string): El['marks'] {
  if (!marks?.length || before === after) return marks
  let a = 0
  const max = Math.min(before.length, after.length)
  while (a < max && before[a] === after[a]) a++
  let b = 0
  while (b < max - a && before[before.length - 1 - b] === after[after.length - 1 - b]) b++
  const endOld = before.length - b, delta = after.length - before.length
  const mv = (p: number, isEnd: boolean) => (p <= a && !(isEnd && p === a && delta > 0 && endOld === a) ? p : p >= endOld ? p + delta : isEnd ? endOld + delta : a)
  return marks.map((m) => ({ ...m, s: mv(m.s, false), e: mv(m.e, true) })).filter((m) => m.e > m.s)
}
