import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { parsePro7 } from '../../src/lib/pro7'
import { rtfToText } from '../../src/lib/rtf'
describe('ProPresenter 7 파일', () => {
  const d = parsePro7(new Uint8Array(readFileSync('tests/fixtures/sample.pro')))
  it('이름·그룹·색', () => { expect(d.name).toBe('놀라운 은혜'); expect(d.groups.map((g) => [g.name, g.color, g.slides.length])).toEqual([['Verse 1', '#0077cc', 2], ['Chorus', '#cc004e', 1]]) })
  it('가사·메모·라벨·끔', () => {
    const [a, b] = d.groups[0].slides
    expect(a.texts).toEqual(['나 같은 죄인 살리신\n주 은혜 놀라워']); expect(a.notes.trim()).toBe('건반만'); expect(b.texts).toEqual(['잃었던 생명 찾았고', 'I once was lost']); expect(b.label).toBe('느리게'); expect(a.enabled).toBe(true); expect(d.groups[1].slides[0].enabled).toBe(false)
  })
  it('배열과 저작권', () => { expect(d.selected).toBe('ARR1'); expect(d.arrangements[0]).toEqual({ id: 'ARR1', name: '주일', groupIds: ['G1', 'G2', 'G1'] }); expect(d.author).toBe('John Newton'); expect(d.ccli).toBe('22025') })
})
describe('RTF', () => {
  it('Windows 한글(cp949)', () => { expect(rtfToText("{\\rtf1\\ansi\\ansicpg949{\\fonttbl{\\f0\\fnil\\fcharset129 \\'b8\\'bc\\'c0\\'ba;}}\\f0 \\'c7\\'d2\\'b7\\'bc\\'b7\\'e7\\'be\\'df\\par \\'be\\'c6\\'b8\\'e0}").trim()).toBe('할렐루야\n아멘') })
  it('유니코드와 대체 글자', () => { expect(rtfToText('{\\rtf1\\ansi\\uc1 \\u54624?\\u47120?\\{A\\}\\line B}').trim()).toBe('할렐{A}\nB') })
})
