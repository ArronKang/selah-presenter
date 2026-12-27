import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { bibleSlides, chunk, findBook, parseBibleFile, parseRefs, refLabel, searchBible, verseText, versesOf, type Bible } from '../../src/lib/bible'
import { defaultSettings, defaultThemes } from '../../src/model/defaults'
const load = (id: string): Bible => JSON.parse(readFileSync(`public/bibles/${id}.json`, 'utf8'))
const krv = load('krv'), kjv = load('kjv')
const label = (s: string) => parseRefs(s, krv).map((r) => refLabel(versesOf(krv, [r])))

describe('성경 구절 찾기', () => {
  it.each([
    ['요 3:16', '요한복음 3:16'], ['요한복음 3장 16절', '요한복음 3:16'], ['요3:16-18', '요한복음 3:16-18'], ['요 3:16~18', '요한복음 3:16-18'], ['시 23', '시편 23:1-6'], ['시편 23편', '시편 23:1-6'],
    ['창1:1', '창세기 1:1'], ['고전 13:4-7', '고린도전서 13:4-7'], ['요일 4:8', '요한일서 4:8'], ['요한1서 4:8', '요한일서 4:8'], ['john 3:16', '요한복음 3:16'], ['1 cor 13:4', '고린도전서 13:4'], ['Ps 23:1', '시편 23:1'], ['계 22:21', '요한계시록 22:21'],
    ['유 3', '유다서 1:3'], ['롬 8.28', '로마서 8:28'], ['요 3:35-4:2', '요한복음 3:35-4:2'], ['마 28:19 - 20', '마태복음 28:19-20'], ['창 1:30-99', '창세기 1:30-31'],
  ])('%s', (q, want) => { expect(label(q)).toEqual([want]) })
  it('쉼표와 세미콜론', () => { expect(label('롬 8:1,28')).toEqual(['로마서 8:1', '로마서 8:28']); expect(label('요 3:16; 롬 5:8')).toEqual(['요한복음 3:16', '로마서 5:8']) })
  it('없는 장절은 무시', () => { expect(label('요 99:1')).toEqual([]); expect(label('없는책 1:1')).toEqual([]); expect(label('')).toEqual([]) })
  it('66권 이름과 약어가 모두 자기 책을 가리킨다', async () => { const { BOOKS } = await import('../../src/lib/bible'); BOOKS.forEach((b, i) => { for (const n of [b[0], b[1], b[2], ...b[3].split(' ')]) expect([n, findBook(n)]).toEqual([n, i]) }) })
})
describe('성경 본문', () => {
  it('본문이 맞다', () => {
    expect(verseText(krv, { b: 42, c: 3, v: 16 })).toBe('하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 이는 저를 믿는 자마다 멸망치 않고 영생을 얻게 하려 하심이니라')
    expect(verseText(krv, { b: 0, c: 1, v: 1 })).toBe('태초에 하나님이 천지를 창조하시니라')
    expect(verseText(kjv, { b: 0, c: 1, v: 1 })).toMatch(/^In the beginning God created/)
  })
  it('장 수가 맞다', () => { for (const b of [krv, kjv]) { expect(b.books.length).toBe(66); expect(b.books.reduce((a, x) => a + x.length, 0)).toBe(1189) } })
  it('본문 검색', () => { const r = searchBible(krv, '세상을 이처럼'); expect(r).toEqual([{ b: 42, c: 3, v: 16 }]); expect(searchBible(krv, '이처럼 독생자').length).toBe(1) })
  it('긴 절을 어절 단위로 나눈다', () => { const t = verseText(krv, { b: 16, c: 8, v: 9 }), l = chunk(t, 40); expect(l.length).toBeGreaterThan(2); expect(l.join(' ')).toBe(t.trim()); l.forEach((x) => expect(x.length).toBeLessThanOrEqual(48)) })
  it('슬라이드를 만든다', () => {
    const o = { ...defaultSettings().bible, perSlide: 2 }, vs = versesOf(krv, parseRefs('시 23', krv)), r = bibleSlides(vs, [krv], o, defaultThemes().find((t) => t.id === 'th-bible'))
    expect(r.slides.length).toBe(3); expect(r.verses[0].length).toBe(2); expect(r.slides[0].els.some((e) => e.text?.includes('나의 목자시니'))).toBe(true); expect(r.slides[2].els.some((e) => e.text?.includes('시편 23'))).toBe(true)
  })
  it('두 역본을 나란히', () => { const vs = versesOf(krv, parseRefs('요 3:16', krv)), r = bibleSlides(vs, [krv, kjv], defaultSettings().bible, defaultThemes().find((t) => t.id === 'th-bible')); const t = r.slides[0].els.map((e) => e.text).join('|'); expect(t).toContain('독생자'); expect(t).toContain('only begotten') })
  it('텍스트 역본 가져오기', () => { const b = parseBibleFile('우리말.txt', '창1:1 처음에\n창1:2 땅은\n' + Array.from({ length: 120 }, (_, i) => `시119:${i + 1} 말씀 ${i + 1}`).join('\n') + '\n요3:16 사랑하셔서\n'); expect(verseText(b, { b: 0, c: 1, v: 2 })).toBe('땅은'); expect(verseText(b, { b: 42, c: 3, v: 16 })).toBe('사랑하셔서'); expect(() => parseBibleFile('x.txt', '아무 글')).toThrow() })
})
