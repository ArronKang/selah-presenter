import type { Presentation } from '../model/types'
import { slideText } from '../model/make'
import { chosung, norm } from './hangul'

/** 웹이나 문서에서 복사한 가사의 군더더기를 없앤다. 글자와 줄은 바꾸지 않는다. */
export const cleanLyrics = (t: string) => t.normalize('NFC').replace(/\r\n?|\u2028/g, '\n').replace(/[\u200b-\u200d\u2060\ufeff]/g, '').replace(/[\u00a0\t]/g, ' ').split('\n').map((l) => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim()

/** "# 제목"으로 시작하는 줄마다 한 곡으로 나눈다 */
export function splitSongs(text: string): { title: string; text: string }[] {
  const out: { title: string; text: string }[] = []
  for (const l of cleanLyrics(text).split('\n')) {
    const m = /^#+\s*(.+)$/.exec(l)
    if (m) out.push({ title: m[1].trim(), text: '' }); else if (out.length) out[out.length - 1].text += l + '\n'
  }
  return out.map((s) => ({ ...s, text: s.text.trim() })).filter((s) => s.text)
}

const all = (p: Presentation) => p.groups.flatMap((g) => g.slides.map(slideText)).join('\n')
/** 제목과 가사가 모두 같으면 같은 곡으로 본다 */
export const songKey = (p: Presentation) => norm(p.name) + '|' + norm(all(p))

const cache = new WeakMap<Presentation, { t: string; c?: string }>()
/** 가사 검색. 곡이 수천 개여도 글자를 칠 때마다 다시 만들지 않는다. */
export function inLyrics(p: Presentation, q: string): boolean {
  const n = norm(q)
  if (!n) return true
  let e = cache.get(p)
  if (!e) cache.set(p, (e = { t: p.groups.flatMap((g) => g.slides.map((s) => norm(slideText(s)))).join('\n') }))
  if (e.t.includes(n)) return true
  return /^[ㄱ-ㅎ]+$/.test(n) && (e.c ??= chosung(e.t)).includes(n)
}
