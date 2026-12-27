import { expect, test } from 'vitest'
import { migrate } from '../../src/model/defaults'
import { mediaBefore } from '../../src/model/flow'
test('예전 자료는 전문가 모드로 열고 처음 설정을 한 번 보여 준다', () => { const s = migrate({ settings: { churchName: '은혜교회' } }).settings; expect([s.uiMode, s.setup, s.churchName]).toEqual(['expert', false, '은혜교회']) })
test('앞 슬라이드에서 정한 배경을 이어받는다', () => {
  const f = (m?: string) => ({ slide: { actions: m ? [{ type: 'media', mediaId: m }] : [] } }) as any
  const l = [f(), f('a'), f(), f('b'), f()]
  expect([0, 1, 2, 3, 4].map((i) => mediaBefore(l, i))).toEqual([null, 'a', 'a', 'b', 'b']); expect(mediaBefore([], -1)).toBe(null)
})
