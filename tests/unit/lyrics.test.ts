import { describe, expect, it } from 'vitest'
import { groupFromHead, lyricsToPres, parseLyrics } from '../../src/store/ops'
import { useDoc } from '../../src/store/doc'
import { sampleDoc } from '../../src/model/sample'
import { mainText } from '../../src/model/make'
useDoc.setState({ doc: sampleDoc() })
describe('가사 붙여넣기', () => {
  const b = parseLyrics('[1절]\n하나\n둘\n셋\n넷\n\n[후렴]\n다섯\n\n[Verse 2]\n여섯', 2)
  it('그룹과 줄 수로 나눈다', () => { expect(b.map((x) => [x.head[0], x.slides])).toEqual([['1절', ['하나\n둘', '셋\n넷']], ['후렴', ['다섯']], [b[2].head[0], ['여섯']]]) })
  it('표시가 없으면 빈 줄로 나눈다', () => { const r = parseLyrics('가\n나\n\n다\n라', 2); expect(r.flatMap((x) => x.slides)).toEqual(['가\n나', '다\n라']) })
  it('한 줄만 남지 않게 나눈다', () => { expect(parseLyrics('1\n2\n3\n4\n5', 4)[0].slides.map((s) => s.split('\n').length)).toEqual([3, 2]) })
  it('그룹 색', () => { expect(groupFromHead('후렴')[1]).toBe(groupFromHead('Chorus')[1]); expect(groupFromHead('후렴')[1]).not.toBe(groupFromHead('1절')[1]) })
  it('프레젠테이션', () => { const p = lyricsToPres('곡', 'l', b, 'th-lyrics', null); expect(p.groups.length).toBe(3); expect(mainText(p.groups[0].slides[1])).toBe('셋\n넷') })
})
