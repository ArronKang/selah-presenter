import { describe, expect, it } from 'vitest'
import { assignDisplays } from '../../src/store/assign'
const D = (id: string, primary = false) => ({ id, name: id, x: 0, y: 0, w: 1920, h: 1080, scale: 1, primary, internal: false }), on = { audience: true, stage: true }
const scr = (id: string, kind: 'audience' | 'stage', target = 'auto') => ({ id, name: id, kind, target, w: 1920, h: 1080, bg: '#000' }) as any
const S = [scr('main', 'audience'), scr('cast', 'audience', 'network'), scr('stage', 'stage')]
describe('모니터 자동 배정', () => {
  it('두 대: 청중은 외부 모니터, 스테이지는 창', () => { expect(assignDisplays(S, [D('1', true), D('2')], on)).toEqual([{ screenId: 'main', displayId: '2', mode: 'full' }, { screenId: 'stage', displayId: null, mode: 'window' }]) })
  it('세 대', () => { expect(assignDisplays(S, [D('1', true), D('2'), D('3')], on).map((x) => x.displayId)).toEqual(['2', '3']) })
  it('한 대: 모두 창', () => { expect(assignDisplays(S, [D('1', true)], on).every((x) => x.mode === 'window')).toBe(true) })
  it('지정한 모니터가 우선', () => { expect(assignDisplays([scr('main', 'audience'), scr('stage', 'stage', '2')], [D('1', true), D('2'), D('3')], on).map((x) => x.displayId)).toEqual(['3', '2']) })
  it('청중을 꺼도 스테이지 배정은 그대로', () => { expect(assignDisplays(S, [D('1', true), D('2'), D('3')], { audience: false, stage: true })).toEqual([{ screenId: 'stage', displayId: '3', mode: 'full' }]) })
  it('뽑힌 모니터에 지정되어 있으면 남은 모니터로', () => { expect(assignDisplays([scr('main', 'audience', 'gone')], [D('1', true), D('2')], on)[0].displayId).toBe('2') })
})
