import { strFromU8, unzipSync, zipSync, strToU8 } from 'fflate'
import type { El, Group, ID, MediaItem, Presentation, Slide } from '../model/types'
import { applyTheme, group, presentation, slide, textEl, uid } from '../model/make'
import { doc, edit } from '../store/doc'
import { groupFromHead, lyricsToPres, parseLyrics, themeOf, uniqueName } from '../store/ops'
import { G } from '../model/sample'
import { makeMedia, mediaUrl, storeBytes } from './media'
import { parsePro6, parsePro7, type ProDoc } from './pro7'

export const isDocFile = (n: string) => /\.(pro|pro[456]|proBundle|pptx|pdf|txt|xml|selah)$/i.test(n)
const stem = (n: string) => n.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').normalize('NFC')

/** 윈도우 메모장에서 저장한 CP949 파일도 읽는다 */
export function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { return new TextDecoder('euc-kr').decode(b) }
}
const defTheme = () => themeOf(doc().settings.defaultThemeId)

export function fromPro(d: ProDoc, name: string, lib: ID): Presentation {
  const th = defTheme(), ids = new Map<string, ID>()
  const groups: Group[] = d.groups.map((g) => {
    const known = g.name ? groupFromHead(g.name) : null
    const isKnown = known && /절|verse|후렴|chorus|브[릿리]지|bridge|태그|tag|전주|intro|간주|interlude|엔딩|outro|ending|프리|pre/i.test(g.name)
    const x = group(g.name || G('1절')[0]!, g.color !== '#464646' ? g.color : isKnown ? known![1] : '#464646', g.slides.map((s) => {
      const els: El[] = s.texts.map((t, i) => textEl(t, {}, i ? { role: 'sub', name: '보조 자막' } : {}))
      const o: Partial<Slide> = { notes: s.notes || undefined, disabled: !s.enabled || undefined, label: s.label ? { name: s.label, color: '#4b5563' } : null }
      return { ...applyTheme(slide(els), th), ...o }
    }), isKnown ? known![2] : undefined)
    ids.set(g.id, x.id)
    return x
  })
  const p = presentation(uniqueName(name), lib, groups, { song: d.author || d.copyright || d.ccli ? { author: d.author, copyright: d.copyright, number: d.ccli ? 'CCLI ' + d.ccli : undefined } : undefined })
  // 모든 슬라이드가 꺼짐으로 읽혔다면 필드가 없는 파일이므로 켜진 것으로 본다
  if (groups.every((g) => g.slides.every((s) => s.disabled))) groups.forEach((g) => g.slides.forEach((s) => { delete s.disabled }))
  p.arrangements = d.arrangements.map((a) => ({ id: uid('ar'), name: a.name || '배열', groupIds: a.groupIds.map((x) => ids.get(x)!).filter(Boolean), src: a.id })).filter((a) => a.groupIds.length).map(({ src, ...a }) => { if (src === d.selected) p.arrangementId = a.id; return a })
  return p
}

export async function importDocs(f: File, lib: ID): Promise<Presentation[]> {
  const b = new Uint8Array(await f.arrayBuffer()), n = stem(f.name)
  const ext = f.name.toLowerCase().split('.').pop()!
  if (ext === 'txt') { const bl = parseLyrics(decodeText(b), doc().settings.linesPerSlide); return bl.length ? [lyricsToPres(uniqueName(n), lib, bl, doc().settings.defaultThemeId)] : [] }
  if (ext === 'pro') return [fromPro(parsePro7(b), n, lib)]
  if (/^pro[456]$/.test(ext)) return [fromPro(parsePro6(decodeText(b)), n, lib)]
  if (ext === 'probundle') {
    const z = unzipSync(b)
    return Object.entries(z).filter(([k]) => /\.pro6?$/i.test(k)).map(([k, v]) => fromPro(/6$/.test(k) ? parsePro6(decodeText(v)) : parsePro7(v), stem(k), lib))
  }
  if (ext === 'pptx') return [importPptx(b, n, lib)]
  if (ext === 'pdf') return [await importPdf(b, n, lib)]
  if (ext === 'xml') return [importSongXml(decodeText(b), n, lib)]
  if (ext === 'selah') return importBundle(b, lib)
  return []
}

/* ───── PPTX (글자·노트) ───── */
export function importPptx(b: Uint8Array, name: string, lib: ID): Presentation {
  const z = unzipSync(b, { filter: (f) => /^ppt\/(presentation\.xml|_rels\/|slides\/|notesSlides\/)/.test(f.name) && !/media/.test(f.name) })
  const xml = (p: string) => (z[p] ? new DOMParser().parseFromString(strFromU8(z[p]), 'text/xml') : null)
  const rels = (p: string) => Object.fromEntries([...(xml(p)?.getElementsByTagName('Relationship') ?? [])].map((r) => [r.getAttribute('Id')!, r.getAttribute('Target')!]))
  const pr = rels('ppt/_rels/presentation.xml.rels')
  const order = [...(xml('ppt/presentation.xml')?.getElementsByTagName('p:sldId') ?? [])].map((s) => pr[s.getAttribute('r:id')!]).filter(Boolean).map((t) => 'ppt/' + t.replace(/^\/?(ppt\/)?/, ''))
  const paras = (n: Element) => [...n.getElementsByTagName('a:p')].map((p) => [...p.childNodes].map((r) => (r.nodeName === 'a:br' ? '\n' : [...(r as Element).getElementsByTagName?.('a:t') ?? []].map((t) => t.textContent).join(''))).join('')).join('\n').replace(/\n{3,}/g, '\n\n').trim()
  const th = doc().themes.find((t) => t.id === 'th-sermon') ?? defTheme()
  const slides = order.flatMap((path) => {
    const d = xml(path)
    if (!d) return []
    if (d.documentElement.getAttribute('show') === '0') return []
    let title = ''; const body: string[] = []
    for (const sp of d.getElementsByTagName('p:sp')) {
      const ph = sp.getElementsByTagName('p:ph')[0]?.getAttribute('type') ?? '', tx = sp.getElementsByTagName('p:txBody')[0]
      const t = tx ? paras(tx) : ''
      if (!t || /sldNum|dt|ftr/.test(ph)) continue
      if (/title/i.test(ph) && !title) title = t; else body.push(t)
    }
    const r = rels(path.replace('slides/', 'slides/_rels/') + '.rels'), np = Object.values(r).find((t) => /notesSlide/.test(t))
    const nd = np ? xml('ppt/notesSlides/' + np.split('/').pop()) : null
    const notes = nd ? [...nd.getElementsByTagName('p:sp')].filter((s) => s.getElementsByTagName('p:ph')[0]?.getAttribute('type') === 'body').map(paras).join('\n') : ''
    const els = body.length ? [...(title ? [textEl(title, {}, { role: 'title', name: '제목' })] : []), textEl(body.join('\n'))] : title ? [textEl(title)] : []
    return [{ ...applyTheme(slide(els), th), notes: notes || undefined }]
  })
  if (!slides.length) throw new Error('슬라이드를 찾지 못했습니다')
  const g = G('설교')
  return presentation(uniqueName(name), lib, [group(g[0]!, g[1]!, slides)])
}

/* ───── PDF → 이미지 슬라이드 ───── */
export async function importPdf(b: Uint8Array, name: string, lib: ID): Promise<Presentation> {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href
  const d = await pdf.getDocument({ data: b, cMapUrl: new URL('./cmaps/', location.href).href, cMapPacked: true }).promise
  const media: MediaItem[] = []
  for (let i = 1; i <= d.numPages; i++) {
    const pg = await d.getPage(i), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(1920 / v0.width, 1920 / v0.height) })
    const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height)
    await pg.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: v } as any).promise
    const blob = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/jpeg', 0.92))
    media.push(await makeMedia(await storeBytes(`${name}-${i}.jpg`, new Uint8Array(await blob.arrayBuffer()), 'image/jpeg'), `${name} ${i}`, 'image'))
  }
  edit('', (x) => media.forEach((m) => { x.media[m.id] = m }), { undo: false })
  const { imagesToPres } = await import('../store/commands')
  const p = imagesToPres(name, media); p.libraryId = lib
  return p
}

/* ───── OpenLyrics / OpenSong ───── */
export function importSongXml(xml: string, name: string, lib: ID): Presentation {
  const d = new DOMParser().parseFromString(xml, 'text/xml')
  const title = d.querySelector('title')?.textContent?.trim() || name
  const vs = [...d.querySelectorAll('verse')]
  let text = ''
  if (vs.length) text = vs.map((v) => `[${v.getAttribute('name') ?? 'v1'}]\n` + [...v.querySelectorAll('lines')].map((l) => { l.querySelectorAll('br').forEach((b) => b.replaceWith('\n')); return l.textContent }).join('\n')).join('\n\n')
  else text = (d.querySelector('lyrics')?.textContent ?? '').split('\n').filter((l) => !/^[.;]/.test(l)).map((l) => l.replace(/^\d?\s/, '')).join('\n')
  const bl = parseLyrics(text, doc().settings.linesPerSlide)
  if (!bl.length) throw new Error('가사를 찾지 못했습니다')
  return lyricsToPres(uniqueName(title), lib, bl, doc().settings.defaultThemeId)
}

/* ───── 자체 묶음 파일(.selah) ───── */
export async function makeBundle(ids: ID[]): Promise<Uint8Array> {
  const d = doc(), pres = ids.map((i) => d.presentations[i]).filter(Boolean)
  const used = new Set<string>(), files: Record<string, Uint8Array> = {}
  const media: Record<string, MediaItem> = {}
  const srcs = new Map<string, string>()
  const grab = async (src: string) => {
    if (srcs.has(src) || src.startsWith('builtin:') || src.startsWith('#')) return
    try { const r = await fetch(mediaUrl(src)); const n = `media/${srcs.size}-${(src.split(/[\\/]/).pop() ?? 'file').replace(/[^\w가-힣.\-]/g, '_')}`; files[n] = new Uint8Array(await r.arrayBuffer()); srcs.set(src, n) } catch { /* 없는 파일은 건너뛴다 */ }
  }
  for (const p of pres) for (const g of p.groups) for (const s of g.slides) {
    for (const a of s.actions) if ((a.type === 'media' || a.type === 'audio') && d.media[a.mediaId]) used.add(a.mediaId)
    for (const e of s.els) if (e.src) await grab(e.src)
  }
  for (const id of used) { media[id] = d.media[id]; await grab(d.media[id].src) }
  files['bundle.json'] = strToU8(JSON.stringify({ app: 'selah', version: 1, presentations: pres, media, files: Object.fromEntries(srcs) }))
  return zipSync(files, { level: 1 })
}
export async function importBundle(b: Uint8Array, lib: ID): Promise<Presentation[]> {
  const z = unzipSync(b), j = JSON.parse(strFromU8(z['bundle.json'] ?? strToU8('{}')))
  if (j.app !== 'selah') throw new Error('Selah 묶음 파일이 아닙니다')
  const map = new Map<string, string>()
  for (const [src, n] of Object.entries(j.files as Record<string, string>)) if (z[n]) map.set(src, await storeBytes(n.replace(/^media\/\d+-/, ''), z[n], 'application/octet-stream'))
  edit('', (d) => { for (const m of Object.values(j.media as Record<string, MediaItem>)) if (!d.media[m.id]) { d.media[m.id] = { ...m, src: map.get(m.src) ?? m.src }; if (!m.src.startsWith('builtin:')) d.mediaPlaylists.find((x) => !x.isFolder)?.mediaIds.push(m.id) } }, { undo: false })
  return (j.presentations as Presentation[]).map((p) => {
    const c: Presentation = structuredClone(p)
    c.id = uid('p'); c.name = uniqueName(p.name); c.libraryId = lib
    c.groups.forEach((g) => g.slides.forEach((s) => { s.id = uid('s'); s.els.forEach((e) => { if (e.src) e.src = map.get(e.src) ?? e.src }) }))
    return c
  })
}
