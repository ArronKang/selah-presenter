import { rtfToText } from './rtf'

/** 이 앱이 필요로 하는 만큼만 추린 ProPresenter 문서 구조 */
export interface ProSlide { id: string; texts: string[]; notes: string; label: string; enabled: boolean }
export interface ProDoc { name: string; groups: { id: string; name: string; color: string; slides: ProSlide[] }[]; arrangements: { id: string; name: string; groupIds: string[] }[]; selected: string | null; author?: string; copyright?: string; ccli?: string }

/* 최소한의 protobuf 해독기 (필드 번호 → 값 목록) */
type Msg = Map<number, (Uint8Array | number)[]>
export function decode(b: Uint8Array): Msg {
  const m: Msg = new Map(); let i = 0
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const varint = () => { let r = 0, s = 1, x: number; do { if (i >= b.length) throw new Error('파일이 손상되었습니다'); x = b[i++]; r += (x & 127) * s; s *= 128 } while (x & 128); return r }
  while (i < b.length) {
    const t = varint(), f = Math.floor(t / 8), w = t % 8
    let v: Uint8Array | number
    if (w === 0) v = varint()
    else if (w === 1) { v = dv.getFloat64(i, true); i += 8 }
    else if (w === 2) { const n = varint(); if (i + n > b.length) throw new Error('파일이 손상되었습니다'); v = b.subarray(i, i + n); i += n }
    else if (w === 5) { v = dv.getFloat32(i, true); i += 4 }
    else throw new Error('ProPresenter 7 문서가 아닙니다')
    const a = m.get(f); a ? a.push(v) : m.set(f, [v])
  }
  return m
}
const subs = (m: Msg | undefined, f: number): Msg[] => (m?.get(f) ?? []).filter((x): x is Uint8Array => x instanceof Uint8Array).map(decode)
const sub = (m: Msg | undefined, ...path: number[]): Msg | undefined => path.reduce<Msg | undefined>((a, f) => subs(a, f)[0], m)
const td = new TextDecoder()
const str = (m: Msg | undefined, f: number) => { const v = m?.get(f)?.[0]; return v instanceof Uint8Array ? td.decode(v) : '' }
const raw = (m: Msg | undefined, f: number) => { const v = m?.get(f)?.[0]; return v instanceof Uint8Array ? rtfToText(latin(v)) : '' }
const latin = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s }
const num = (m: Msg | undefined, f: number, d = 0) => { const v = m?.get(f)?.[0]; return typeof v === 'number' ? v : d }
const uuid = (m: Msg | undefined, f: number) => str(sub(m, f), 1)
export const rgb = (r: number, g: number, b: number) => '#' + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('')

export function parsePro7(bytes: Uint8Array): ProDoc {
  const p = decode(bytes)
  const cues = new Map<string, ProSlide>()
  for (const c of subs(p, 13)) {
    const id = uuid(c, 1)
    const s: ProSlide = { id, texts: [], notes: '', label: '', enabled: num(c, 12, 0) !== 0 }
    let isSlide = false
    for (const a of subs(c, 10)) {
      const ps = sub(a, 23, 2)
      const lb = str(sub(a, 3), 2)
      if (!ps) continue
      isSlide = true
      s.label = lb || s.label
      for (const e of subs(sub(ps, 1), 1)) { const t = raw(sub(e, 1, 13), 5).trim(); if (t) s.texts.push(t) }
      s.notes = raw(sub(ps, 2), 1)
    }
    if (isSlide) cues.set(id, s)
  }
  if (!cues.size && !p.get(12)) throw new Error('슬라이드가 들어 있지 않은 파일입니다')
  const used = new Set<string>()
  const groups = subs(p, 12).map((cg) => {
    const g = sub(cg, 1), col = sub(g, 3)
    return { id: uuid(g, 1), name: str(g, 2), color: col ? rgb(num(col, 1), num(col, 2), num(col, 3)) : '#464646', slides: subs(cg, 2).map((u) => str(u, 1)).flatMap((id) => { used.add(id); const s = cues.get(id); return s ? [s] : [] }) }
  }).filter((g) => g.slides.length)
  const rest = [...cues.values()].filter((s) => !used.has(s.id))
  if (rest.length) groups.push({ id: 'rest', name: '', color: '#464646', slides: rest })
  const cc = sub(p, 14)
  return {
    name: str(p, 3), groups, arrangements: subs(p, 11).map((a) => ({ id: uuid(a, 1), name: str(a, 2), groupIds: subs(a, 3).map((u) => str(u, 1)) })),
    selected: uuid(p, 10) || null, author: str(cc, 1) || undefined, copyright: str(cc, 4) || undefined, ccli: num(cc, 6) ? String(num(cc, 6)) : undefined,
  }
}

/** ProPresenter 5/6 (XML) */
export function parsePro6(xml: string): ProDoc {
  const d = new DOMParser().parseFromString(xml, 'text/xml')
  const root = d.documentElement
  if (!/RVPresentationDocument/.test(root.tagName)) throw new Error('ProPresenter 6 문서가 아닙니다')
  const b64 = (s: string) => { try { return atob(s.replace(/\s/g, '')) } catch { return '' } }
  const groups = [...d.querySelectorAll('RVSlideGrouping')].map((g, i) => {
    const c = (g.getAttribute('color') ?? '').split(' ').map(Number)
    return {
      id: g.getAttribute('uuid') ?? 'g' + i, name: g.getAttribute('name') ?? '', color: c.length >= 3 && c.slice(0, 3).some((x) => x > 0) ? rgb(c[0], c[1], c[2]) : '#464646',
      slides: [...g.querySelectorAll('RVDisplaySlide')].map((s, j) => ({
        id: s.getAttribute('UUID') ?? s.getAttribute('uuid') ?? `s${i}-${j}`, label: s.getAttribute('label') ?? '', notes: s.getAttribute('notes') ?? '', enabled: s.getAttribute('enabled') !== '0' && s.getAttribute('enabled') !== 'false',
        texts: [...s.querySelectorAll('RVTextElement')].map((t) => {
          const n = [...t.querySelectorAll('NSString')].find((x) => x.getAttribute('rvXMLIvarName') === 'RTFData')
          const plain = [...t.querySelectorAll('NSString')].find((x) => x.getAttribute('rvXMLIvarName') === 'PlainText')
          const r = n?.textContent || t.getAttribute('RTFData') || ''
          if (r) return rtfToText(b64(r)).trim()
          return plain?.textContent ? new TextDecoder().decode(Uint8Array.from(b64(plain.textContent), (c) => c.charCodeAt(0))).trim() : ''
        }).filter(Boolean),
      })),
    }
  }).filter((g) => g.slides.length)
  return {
    name: '', groups, selected: root.getAttribute('selectedArrangementID') || null, author: root.getAttribute('CCLIAuthor') || undefined, copyright: root.getAttribute('CCLIPublisher') || undefined, ccli: root.getAttribute('CCLISongNumber') || undefined,
    arrangements: [...d.querySelectorAll('RVSongArrangement')].map((a, i) => ({ id: a.getAttribute('uuid') ?? 'a' + i, name: a.getAttribute('name') ?? '', groupIds: [...a.querySelectorAll('NSString')].map((x) => x.textContent?.trim() ?? '').filter(Boolean) })),
  }
}
