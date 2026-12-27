// scrollmapper/bible_databases JSON → 앱용 압축 포맷
// 사용: node scripts/build-bibles.mjs <원본 json 폴더>
// 출력: public/bibles/<id>.json = { id, name, lang, books: string[][][] }  (책 → 장 → 절)
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const src = process.argv[2]
if (!src) { console.error('원본 폴더 경로가 필요합니다'); process.exit(1) }
const list = [
  ['KorRV', { id: 'krv', name: '개역한글', lang: 'ko' }],
  ['KJV', { id: 'kjv', name: 'King James Version', lang: 'en' }],
  ['ASV', { id: 'asv', name: 'American Standard Version', lang: 'en' }],
]
for (const [file, meta] of list) {
  const d = JSON.parse(readFileSync(join(src, file + '.json'), 'utf8'))
  if (d.books.length !== 66) throw new Error(file + ': 66권이 아닙니다')
  const books = d.books.map((b) => b.chapters.map((c) => {
    const arr = []
    for (const v of c.verses) arr[v.verse - 1] = String(v.text).replace(/\s+/g, ' ').trim()
    for (let i = 0; i < arr.length; i++) if (arr[i] == null) arr[i] = ''
    return arr
  }))
  // 사본 차이로 본문이 없는 절은 "(없음)", 앞 절과 합쳐 번역된 절은 빈 문자열로 둔다(슬라이드에서 건너뜀)
  const none = ['40:17:21', '40:18:11', '40:23:14', '41:7:16', '41:9:44', '41:9:46', '41:11:26', '41:15:28', '42:17:36', '42:23:17', '43:5:4', '44:8:37', '44:15:34', '44:24:7', '44:28:29', '45:16:24']
  books.forEach((b, i) => b.forEach((c, j) => {
    while (c.length && !c.at(-1)) c.pop()
    c.forEach((v, k) => { if (!v && none.includes([i + 1, j + 1, k + 1].join(':'))) c[k] = meta.lang === 'ko' ? '(없음)' : '(omitted)' })
  }))
  writeFileSync(join('public/bibles', meta.id + '.json'), JSON.stringify({ ...meta, books }))
  console.log(meta.id, books.length, books.flat(2).length, '절, 빈 절:', books.flat(2).filter((t) => !t).length)
}
