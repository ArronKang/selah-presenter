import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defaultThemes } from '../../src/model/defaults'
import { applyTheme, clonePresentation, group, mainText, presentation, shiftMarks, slide, textEl } from '../../src/model/make'
import { flatten } from '../../src/model/flow'
import { match } from '../../src/lib/hangul'
import { hms, parseDur, playPos, timerValue } from '../../src/lib/time'
import { sampleDoc } from '../../src/model/sample'
import type { Timer } from '../../src/model/types'
const S = (t: string) => slide([textEl(t)])

describe('배열', () => {
  const v = group('1절', '#00f', [S('a'), S('b')]), c = group('후렴', '#f00', [S('c')]), p = presentation('곡', 'l', [v, c]); p.arrangements = [{ id: 'A', name: '주일', groupIds: [v.id, c.id, v.id, 'gone'] }]
  it('순서대로 펼친다', () => { expect(flatten(p, null).map((f) => mainText(f.slide))).toEqual(['a', 'b', 'c']); expect(flatten(p, 'A').map((f) => mainText(f.slide))).toEqual(['a', 'b', 'c', 'a', 'b']); expect(flatten(p, 'A').map((f) => f.pos)).toEqual([0, 1, 2, 3, 4]) })
  it('복제해도 배열이 새 그룹을 가리킨다', () => { const q = clonePresentation(p, '사본'); expect(flatten(q, q.arrangements[0].id).length).toBe(5); expect(q.groups[0].id).not.toBe(v.id) })
})
describe('테마', () => {
  it.each(defaultThemes().map((t) => [t.id, t] as const))('%s: 글자를 잃지 않는다', (_i, t) => { const r = applyTheme(slide([textEl('첫 줄\n둘째 줄')]), t); expect(mainText(r)).toBe('첫 줄\n둘째 줄'); expect(JSON.stringify(r)).not.toContain('들어갈 자리') })
  it('두 언어 가사는 두 칸짜리 테마로 간다', () => { const s = slide([textEl('은혜'), textEl('Grace', {}, { role: 'sub' })]); const r = applyTheme(s, defaultThemes().find((t) => t.id === 'th-lower')); expect(r.els.map((e) => e.text).filter(Boolean)).toEqual(expect.arrayContaining(['은혜', 'Grace'])) })
})
describe('부분 서식', () => {
  const m = [{ s: 2, e: 4, color: '#f00' }] as any
  it('앞에 글자를 넣으면 밀린다', () => { expect(shiftMarks(m, 'abcdef', 'XXabcdef')![0]).toMatchObject({ s: 4, e: 6 }) })
  it('뒤를 지워도 그대로', () => { expect(shiftMarks(m, 'abcdef', 'abcd')![0]).toMatchObject({ s: 2, e: 4 }) })
  it('통째로 지우면 사라진다', () => { expect(shiftMarks(m, 'abcdef', 'af') ?? []).toHaveLength(0) })
})
describe('검색', () => { it('초성·띄어쓰기', () => { expect(match('나 같은 죄인 살리신', 'ㄴㄱㅇ')).toBe(true); expect(match('나 같은 죄인 살리신', '같은죄인')).toBe(true); expect(match('Amazing Grace', 'grace')).toBe(true); expect(match('내 주를 가까이', 'ㅎㅎ')).toBe(false) }) })
describe('시간', () => {
  it('입력', () => { expect(parseDur('25')).toBe(25); expect(parseDur('5:30')).toBe(330); expect(parseDur('1:00:00')).toBe(3600); expect(parseDur('x')).toBeNull(); expect(hms(3661)).toBe('01:01:01') })
  it('카운트다운과 초과', () => { const t = { id: 't', name: '', type: 'countdown', duration: 60, overrun: true } as unknown as Timer, r = { running: true, anchor: 1000, acc: 0 }; expect(timerValue(t, r, 31_000)).toBeCloseTo(30); expect(timerValue(t, r, 71_000)).toBeCloseTo(-10); expect(timerValue({ ...t, overrun: false }, r, 71_000)).toBe(0) })
  it('반복 재생 위치', () => { const p = { key: 1, playing: true, anchor: 0, pos: 6, media: { loop: true, duration: 8 } } as any; expect(playPos(p, 4000)).toBeCloseTo(2); expect(playPos({ ...p, media: { loop: false, duration: 8 } }, 4000)).toBe(8) })
})
describe('샘플 문서', () => {
  const d = sampleDoc()
  it('끊긴 참조가 없다', () => {
    for (const pl of d.playlists) for (const i of pl.items) if (i.type === 'pres') expect(d.presentations[i.presId]).toBeTruthy(); else if (i.type === 'media') expect(d.media[i.mediaId]).toBeTruthy()
    for (const p of Object.values(d.presentations)) { expect(d.libraries.some((l) => l.id === p.libraryId)).toBe(true); for (const f of flatten(p, null)) for (const a of f.slide.actions) if (a.type === 'media') expect(d.media[a.mediaId]).toBeTruthy() }
    for (const m of d.mediaPlaylists) for (const i of m.mediaIds) expect(d.media[i]).toBeTruthy()
  })
})
