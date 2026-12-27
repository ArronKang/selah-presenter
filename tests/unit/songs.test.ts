import { expect, test } from 'vitest'
import { cleanLyrics, splitSongs } from '../../src/lib/songs'
test('복사한 글의 군더더기만 지운다', () => { expect(cleanLyrics('\ufeff 첫째\u00a0줄 \r\n둘째\u200b 줄\r\n\r\n\r\n\r\n셋째')).toBe('첫째 줄\n둘째 줄\n\n셋째') })
test('# 제목마다 곡을 나눈다', () => {
  expect(splitSongs('머리말\n# 첫 곡\n가\n나\n\n다\n#둘째 곡\n[후렴]\n라\n# 빈 곡\n')).toEqual([{ title: '첫 곡', text: '가\n나\n\n다' }, { title: '둘째 곡', text: '[후렴]\n라' }])
  expect(splitSongs('제목 표시가 없는 글')).toEqual([])
})
