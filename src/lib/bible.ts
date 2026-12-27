import type { El, Group, Presentation, Settings, Slide, Theme } from '../model/types'
import { applyTheme, group, presentation, slide, textEl, uid } from '../model/make'
import { idbLoadAll } from './idb'

export interface Bible { id: string; name: string; lang: string; books: string[][][] }
/** [이름, 약어, 영어 이름, 영어 약어들] */
export const BOOKS: [string, string, string, string][] = [
  ['창세기', '창', 'Genesis', 'gen gn'], ['출애굽기', '출', 'Exodus', 'exo ex'], ['레위기', '레', 'Leviticus', 'lev lv'], ['민수기', '민', 'Numbers', 'num nm'], ['신명기', '신', 'Deuteronomy', 'deut dt deu'],
  ['여호수아', '수', 'Joshua', 'josh jos'], ['사사기', '삿', 'Judges', 'judg jdg'], ['룻기', '룻', 'Ruth', 'ruth rut'], ['사무엘상', '삼상', '1 Samuel', '1sam 1sa'], ['사무엘하', '삼하', '2 Samuel', '2sam 2sa'],
  ['열왕기상', '왕상', '1 Kings', '1kgs 1ki'], ['열왕기하', '왕하', '2 Kings', '2kgs 2ki'], ['역대상', '대상', '1 Chronicles', '1chr 1ch'], ['역대하', '대하', '2 Chronicles', '2chr 2ch'], ['에스라', '스', 'Ezra', 'ezra ezr'],
  ['느헤미야', '느', 'Nehemiah', 'neh'], ['에스더', '에', 'Esther', 'esth est'], ['욥기', '욥', 'Job', 'job'], ['시편', '시', 'Psalms', 'ps psa psalm'], ['잠언', '잠', 'Proverbs', 'prov pro prv'],
  ['전도서', '전', 'Ecclesiastes', 'eccl ecc'], ['아가', '아', 'Song of Solomon', 'song sos sng'], ['이사야', '사', 'Isaiah', 'isa is'], ['예레미야', '렘', 'Jeremiah', 'jer'], ['예레미야애가', '애', 'Lamentations', 'lam'],
  ['에스겔', '겔', 'Ezekiel', 'ezek ezk eze'], ['다니엘', '단', 'Daniel', 'dan dn'], ['호세아', '호', 'Hosea', 'hos'], ['요엘', '욜', 'Joel', 'joel jol'], ['아모스', '암', 'Amos', 'amos am'],
  ['오바댜', '옵', 'Obadiah', 'obad oba'], ['요나', '욘', 'Jonah', 'jonah jon'], ['미가', '미', 'Micah', 'mic'], ['나훔', '나', 'Nahum', 'nah nam'], ['하박국', '합', 'Habakkuk', 'hab'],
  ['스바냐', '습', 'Zephaniah', 'zeph zep'], ['학개', '학', 'Haggai', 'hag'], ['스가랴', '슥', 'Zechariah', 'zech zec'], ['말라기', '말', 'Malachi', 'mal'],
  ['마태복음', '마', 'Matthew', 'matt mt mat'], ['마가복음', '막', 'Mark', 'mark mk mrk'], ['누가복음', '눅', 'Luke', 'luke lk luk'], ['요한복음', '요', 'John', 'john jn jhn'], ['사도행전', '행', 'Acts', 'acts act'],
  ['로마서', '롬', 'Romans', 'rom'], ['고린도전서', '고전', '1 Corinthians', '1cor 1co'], ['고린도후서', '고후', '2 Corinthians', '2cor 2co'], ['갈라디아서', '갈', 'Galatians', 'gal'], ['에베소서', '엡', 'Ephesians', 'eph'],
  ['빌립보서', '빌', 'Philippians', 'phil php'], ['골로새서', '골', 'Colossians', 'col'], ['데살로니가전서', '살전', '1 Thessalonians', '1thess 1th'], ['데살로니가후서', '살후', '2 Thessalonians', '2thess 2th'],
  ['디모데전서', '딤전', '1 Timothy', '1tim 1ti'], ['디모데후서', '딤후', '2 Timothy', '2tim 2ti'], ['디도서', '딛', 'Titus', 'titus tit'], ['빌레몬서', '몬', 'Philemon', 'phlm phm'], ['히브리서', '히', 'Hebrews', 'heb'],
  ['야고보서', '약', 'James', 'jas jam'], ['베드로전서', '벧전', '1 Peter', '1pet 1pe'], ['베드로후서', '벧후', '2 Peter', '2pet 2pe'], ['요한일서', '요일', '1 John', '1john 1jn'], ['요한이서', '요이', '2 John', '2john 2jn'],
  ['요한삼서', '요삼', '3 John', '3john 3jn'], ['유다서', '유', 'Jude', 'jude jud'], ['요한계시록', '계', 'Revelation', 'rev'],
]
const ALIAS: Record<string, number> = { 요한1서: 61, 요한2서: 62, 요한3서: 63, 요1: 61, 요2: 62, 요3: 63, 계시록: 65, 마태: 39, 마가: 40, 누가: 41, 요한: 42, 아가서: 21, 시: 18, 애가: 24, 예레미야애: 24 }

export interface Ref { book: number; c1: number; v1: number; c2: number; v2: number }

export function findBook(q: string): number {
  const s = q.replace(/[\s.]/g, '').toLowerCase()
  if (!s) return -1
  let i = BOOKS.findIndex((b) => b[1] === s || b[0] === s)
  if (i >= 0) return i
  if (ALIAS[s] !== undefined) return ALIAS[s]
  i = BOOKS.findIndex((b) => b[2].toLowerCase().replace(/\s/g, '') === s || b[3].split(' ').includes(s))
  if (i >= 0) return i
  i = BOOKS.findIndex((b) => b[0].startsWith(s))
  if (i >= 0) return i
  return s.length >= 3 && /[a-z]/.test(s) ? BOOKS.findIndex((b) => b[2].toLowerCase().replace(/\s/g, '').startsWith(s)) : -1
}

/** "요 3:16-18", "요한복음 3장 16절", "창1", "시 23", "요 3:16-4:2", "롬8:1,28" */
export function parseRefs(input: string, bible?: Bible): Ref[] {
  const out: Ref[] = []
  let book = -1
  for (const part of input.normalize('NFC').split(/[;\n]/)) {
    const m = part.trim().match(/^((?:[1-3]\s*)?[가-힣a-zA-Z .]+?(?:[123](?=서))?(?:서)?)?\s*(\d[\d\s:장절편,.\-~–]*)?$/)
    if (!m) continue
    if (m[1]?.trim()) { const b = findBook(m[1]); if (b < 0) continue; book = b }
    if (book < 0) continue
    const single = bible ? bible.books[book].length === 1 : [30, 56, 62, 63, 64].includes(book)
    let rest = (m[2] ?? '').replace(/\s/g, '').replace(/[장편](?=\d)/g, ':').replace(/[장절편]/g, '').replace(/[~–]/g, '-').replace(/\./g, ':')
    const len = (c: number) => bible?.books[book]?.[c - 1]?.length ?? 999
    const chapters = bible?.books[book]?.length ?? 999
    if (!rest) { out.push({ book, c1: 1, v1: 1, c2: 1, v2: len(1) }); continue }
    let c = 0
    if (single && !rest.includes(':')) rest = '1:' + rest
    for (const seg of rest.split(',').filter(Boolean)) {
      const [a, b] = seg.split('-')
      let c1: number, v1: number, c2: number, v2: number
      const full = a.includes(':')
      if (full) { [c1, v1] = a.split(':').map(Number) } else if (c) { c1 = c; v1 = Number(a) } else { c1 = Number(a); v1 = 0 }
      if (!c1) continue
      if (b === undefined || b === '') { c2 = c1; v2 = v1 || len(c1) } else if (b.includes(':')) { [c2, v2] = b.split(':').map(Number) } else if (v1) { c2 = c1; v2 = Number(b) } else { c2 = Number(b); v2 = len(Math.min(c2, chapters)) }
      if (!v1) v1 = 1
      c = c1
      if (c1 > chapters || v1 > len(c1)) continue
      c2 = Math.min(c2, chapters); v2 = Math.min(v2 || len(c2), len(c2))
      if (c2 < c1 || (c2 === c1 && v2 < v1)) { c2 = c1; v2 = v1 }
      out.push({ book, c1, v1, c2, v2 })
    }
  }
  return out
}
export interface Verse { b: number; c: number; v: number }
export function versesOf(b: Bible, refs: Ref[]): Verse[] {
  const out: Verse[] = []
  for (const r of refs) for (let c = r.c1; c <= r.c2; c++) {
    const n = b.books[r.book]?.[c - 1]?.length ?? 0
    for (let v = c === r.c1 ? r.v1 : 1; v <= (c === r.c2 ? r.v2 : n); v++) out.push({ b: r.book, c, v })
  }
  return out
}
export const verseText = (b: Bible, x: Verse) => b.books[x.b]?.[x.c - 1]?.[x.v - 1] ?? ''

export function refLabel(vs: Verse[], en = false, short = false): string {
  if (!vs.length) return ''
  const a = vs[0], z = vs.at(-1)!, n = BOOKS[a.b][en ? 2 : short ? 1 : 0]
  if (a.c === z.c) return a.v === z.v ? `${n} ${a.c}:${a.v}` : `${n} ${a.c}:${a.v}-${z.v}`
  return `${n} ${a.c}:${a.v}-${z.c}:${z.v}`
}

/* ───── 역본 로드 ───── */
const loaded = new Map<string, Promise<Bible>>()
export const BUILTIN = [{ id: 'krv', name: '개역한글', lang: 'ko' }, { id: 'kjv', name: 'King James Version', lang: 'en' }, { id: 'asv', name: 'American Standard Version', lang: 'en' }]
export function loadBible(id: string): Promise<Bible> {
  let p = loaded.get(id)
  if (!p) {
    p = (async () => {
      if (BUILTIN.some((b) => b.id === id)) return (await fetch(`./bibles/${id}.json`)).json()
      const { native } = await import('./bridge')
      const raw = native ? await native.storage.get('bible_' + id) : (await idbLoadAll())['bible_' + id]
      if (!raw) throw new Error('역본을 찾을 수 없습니다: ' + id)
      return JSON.parse(raw)
    })()
    p.catch(() => loaded.delete(id))
    loaded.set(id, p)
  }
  return p
}
export const forgetBible = (id: string) => loaded.delete(id)

/** 사용자가 가져오는 역본: JSON(이 앱 형식/scrollmapper 형식) 또는 "창1:1 본문" 줄 단위 텍스트 */
export function parseBibleFile(name: string, text: string): Bible {
  const title = name.replace(/\.[^.]+$/, '')
  const id = 'u' + uid('')
  const t = text.trim()
  if (t.startsWith('{') || t.startsWith('[')) {
    const d = JSON.parse(t)
    const src = Array.isArray(d) ? d : d.books
    if (!Array.isArray(src) || src.length < 27) throw new Error('책이 27권보다 적어 성경 파일로 볼 수 없습니다')
    const books = src.map((b: any) => (Array.isArray(b) ? b : b.chapters).map((c: any) => (Array.isArray(c) ? c : c.verses).map((v: any) => String(typeof v === 'string' ? v : v.text ?? ''))))
    return { id, name: d.name ?? d.translation ?? title, lang: /[가-힣]/.test(books[0][0][0]) ? 'ko' : 'en', books }
  }
  const books: string[][][] = BOOKS.map(() => [])
  let n = 0
  for (const line of t.split(/\r?\n/)) {
    const m = line.match(/^\s*((?:[1-3]\s?)?[가-힣A-Za-z]+)\s*(\d+)\s*[:장.]\s*(\d+)\s*절?\s+(.+)$/)
    if (!m) continue
    const b = findBook(m[1])
    if (b < 0) continue
    const ch = (books[b][Number(m[2]) - 1] ??= [])
    ch[Number(m[3]) - 1] = m[4].trim(); n++
  }
  if (n < 100) throw new Error('인식된 절이 너무 적습니다. "창1:1 본문" 형식인지 확인해 주세요')
  for (const b of books) for (let i = 0; i < b.length; i++) { b[i] ??= []; for (let j = 0; j < b[i].length; j++) b[i][j] ??= '' }
  return { id, name: title, lang: /[가-힣]/.test(t.slice(0, 500)) ? 'ko' : 'en', books }
}

export function searchBible(b: Bible, q: string, limit = 300): Verse[] {
  const words = q.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const out: Verse[] = []
  for (let i = 0; i < b.books.length; i++) for (let c = 0; c < b.books[i].length; c++) for (let v = 0; v < b.books[i][c].length; v++) {
    const t = b.books[i][c][v].toLowerCase()
    if (words.every((w) => t.includes(w))) { out.push({ b: i, c: c + 1, v: v + 1 }); if (out.length >= limit) return out }
  }
  return out
}

/** 긴 절을 문장·띄어쓰기 기준으로 나눈다 */
export function chunk(text: string, max: number): string[] {
  if (!max || text.length <= max) return [text]
  const n = Math.ceil(text.length / max), goal = text.length / n
  const out: string[] = []
  let cur = ''
  for (const w of text.split(' ')) {
    if (cur && (cur + ' ' + w).length > goal * 1.12 && out.length < n - 1) { out.push(cur); cur = w } else cur = cur ? cur + ' ' + w : w
  }
  if (cur) out.push(cur)
  return out
}

export function bibleSlides(verses: Verse[], bibles: Bible[], o: Settings['bible'], theme: Theme | undefined): { slides: Slide[]; verses: Verse[][] } {
  const [main, sub] = bibles
  const slides: Slide[] = [], idx: Verse[][] = []
  const list = verses.filter((v) => verseText(main, v))
  const per = Math.max(1, o.perSlide)
  for (let i = 0; i < list.length; ) {
    // 장이 바뀌면 새 슬라이드로 나눈다
    let j = i + 1
    while (j < list.length && j - i < per && list[j].c === list[i].c && list[j].b === list[i].b) j++
    const set = list.slice(i, j); i = j
    const build = (b: Bible) => {
      let text = ''; const marks: El['marks'] = []
      set.forEach((v) => {
        const t = verseText(b, v)
        if (!t) return
        if (text) text += ' '
        if (o.showNumbers) { marks!.push({ s: text.length, e: text.length + String(v.v).length, sup: true, color: '#ffcf70' }); text += v.v + ' ' }
        text += t
      })
      return { text, marks }
    }
    const ref = refLabel(set, main.lang === 'en') + (o.showVersion ? ` (${bibles.map((b) => (b.lang === 'en' ? b.id.toUpperCase().slice(0, 5) : b.name)).join(' · ')})` : '')
    const a = build(main)
    const parts = sub ? [a.text] : chunk(a.text, o.maxChars)
    let off = 0
    parts.forEach((t) => {
      const mk = a.marks!.filter((m) => m.s >= off && m.e <= off + t.length).map((m) => ({ ...m, s: m.s - off, e: m.e - off }))
      off += t.length + 1
      const els = [textEl(t, {}, { marks: mk })]
      if (sub) { const s = build(sub); els.push(textEl(s.text, {}, { role: 'sub', name: '보조 본문', marks: s.marks })) }
      if (o.refMode !== 'none') els.push(textEl(ref, {}, { role: 'ref', name: '구절 표시' }))
      slides.push(applyTheme(slide(els), theme)); idx.push(set)
    })
  }
  if (o.refMode === 'last') slides.forEach((s, i) => { if (i < slides.length - 1) s.els = s.els.filter((e) => e.role !== 'ref') })
  return { slides, verses: idx }
}
export function biblePresentation(name: string, libraryId: string, slides: Slide[], idx: Verse[][], mediaId: string | null): Presentation {
  const groups: Group[] = []
  slides.forEach((s, i) => {
    const v = idx[i][0], nm = `${BOOKS[v.b][0]} ${v.c}장`
    const g = groups.at(-1)
    if (g?.name === nm) g.slides.push(s); else groups.push(group(nm, groups.length % 2 ? '#245a7a' : '#2d6a4f', [s]))
  })
  if (mediaId && slides[0]) slides[0].actions = [{ id: uid('a'), type: 'media', mediaId }]
  return presentation(name, libraryId, groups)
}
