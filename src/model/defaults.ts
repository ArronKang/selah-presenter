import type { Doc, GroupDef, LabelDef, Settings, Theme, ThemeSlide, StageLayout, El, ScreenDef, Look } from './types'
import { SH, SW } from './types'
import { el, shadow, textEl, textStyle, uid } from './make'

export const GROUPS: [string, string, string?][] = [
  ['1절', '#0e7dbc', 'A'], ['2절', '#0d6295', 'S'], ['3절', '#0a4c78', 'D'], ['4절', '#083a5e', 'F'], ['5절', '#062c48'],
  ['후렴', '#bf2458', 'C'], ['후렴 2', '#9c1746', 'V'], ['프리코러스', '#d4457b', 'P'], ['브릿지', '#7c2bbd', 'B'], ['브릿지 2', '#5f1c96', 'N'],
  ['태그', '#2f8f83', 'T'], ['전주', '#c98a17', 'I'], ['간주', '#a8710c'], ['엔딩', '#8a5a08', 'E'], ['빈 화면', '#6f1332', 'Z'],
  ['공지', '#510688'], ['성경', '#2d6a4f'], ['설교', '#7a5a2e'], ['타이머', '#464646'],
]
export const groupDefs = (): GroupDef[] => GROUPS.map(([name, color, key]) => ({ id: uid('gd'), name, color, key }))
export const labelDefs = (): LabelDef[] => [['주의', '#e0a800'], ['조명 어둡게', '#4b5563'], ['영상 재생', '#d9480f'], ['기도', '#2b8a3e'], ['멘트', '#1971c2']].map(([name, color]) => ({ id: uid('lb'), name, color }))

/* ───── 기본 테마 ───── */
const S = (name: string, els: El[], bg: string | null = null): ThemeSlide => ({ id: uid('ts'), name, els, bg })
export function defaultThemes(): Theme[] {
  const M = '가사가 들어갈 자리입니다\n두 번째 줄'
  return [
    { id: 'th-lyrics', name: '찬양 · 가운데', slides: [
      S('가사', [textEl(M, { size: 92, weight: 700 }, { x: 140, y: 190, w: 1640, h: 700 })]),
      S('한글 + 영어', [
        textEl(M, { size: 88, weight: 700, valign: 'bottom' }, { x: 140, y: 170, w: 1640, h: 440 }),
        textEl('English lyrics go here', { size: 50, weight: 500, valign: 'top', color: '#d7dde5' }, { x: 140, y: 650, w: 1640, h: 260, role: 'sub', name: '보조 자막' }),
      ]),
    ] },
    { id: 'th-lower', name: '방송 · 하단 자막', slides: [
      S('하단 자막', [textEl(M, { size: 60, weight: 700, valign: 'bottom', stroke: 6, strokeColor: '#101010', line: 1.3 }, { x: 160, y: 780, w: 1600, h: 230 })]),
      S('하단 + 영어', [
        textEl(M, { size: 56, weight: 700, valign: 'bottom', stroke: 6, strokeColor: '#101010', line: 1.28 }, { x: 160, y: 720, w: 1600, h: 200 }),
        textEl('English', { size: 34, weight: 500, valign: 'top', stroke: 5, strokeColor: '#101010' }, { x: 160, y: 930, w: 1600, h: 90, role: 'sub', name: '보조 자막' }),
      ]),
      S('성경', [
        el({ type: 'shape', name: '자막 바탕', x: 120, y: 760, w: 1680, h: 250, color: 'rgba(10,18,30,.82)', radius: 18 }),
        textEl(M, { size: 46, weight: 600, align: 'left', valign: 'middle', line: 1.42, shadow: shadow(false) }, { x: 170, y: 782, w: 1580, h: 160 }),
        textEl('요한복음 3:16', { size: 32, weight: 700, align: 'left', color: '#f5b642', shadow: shadow(false) }, { x: 170, y: 944, w: 1580, h: 50, role: 'ref', name: '구절 표시' }),
      ]),
    ] },
    { id: 'th-bar', name: '띠 자막', slides: [
      S('띠 자막', [textEl(M, { size: 92, weight: 800, color: '#111111', shadow: shadow(false), bar: true, barColor: '#ffffff', barPad: 32, line: 1.42 }, { x: 100, y: 300, w: 1720, h: 480 })]),
    ] },
    { id: 'th-bible', name: '성경 본문', slides: [
      S('본문 + 구절', [
        textEl('성경 본문이 들어갈 자리입니다', { size: 72, weight: 600, align: 'left', line: 1.5 }, { x: 170, y: 150, w: 1580, h: 680 }),
        textEl('요한복음 3:16', { size: 44, weight: 700, align: 'right', color: '#ffcf70' }, { x: 170, y: 870, w: 1580, h: 80, role: 'ref', name: '구절 표시' }),
      ]),
      S('두 역본 병행', [
        textEl('한글 본문', { size: 60, weight: 600, align: 'left', line: 1.45 }, { x: 150, y: 120, w: 1620, h: 390 }),
        textEl('English text', { size: 44, weight: 400, align: 'left', line: 1.42, color: '#d7dde5' }, { x: 150, y: 545, w: 1620, h: 330, role: 'sub', name: '보조 본문' }),
        textEl('요한복음 3:16', { size: 40, weight: 700, align: 'right', color: '#ffcf70' }, { x: 150, y: 905, w: 1620, h: 70, role: 'ref', name: '구절 표시' }),
      ]),
    ] },
    { id: 'th-sermon', name: '설교 요점', slides: [
      S('제목 + 본문', [
        el({ type: 'shape', name: '구분선', shape: 'rect', x: 160, y: 300, w: 120, h: 8, color: '#f08a24' }),
        textEl('소제목', { size: 60, weight: 800, align: 'left', valign: 'bottom', color: '#ffffff' }, { x: 160, y: 130, w: 1600, h: 150, role: 'title', name: '제목' }),
        textEl(M, { size: 68, weight: 600, align: 'left', valign: 'top', line: 1.5 }, { x: 160, y: 360, w: 1600, h: 560 }),
      ], '#141c28'),
      S('본문만', [textEl(M, { size: 80, weight: 700, line: 1.45 }, { x: 160, y: 160, w: 1600, h: 760 })], '#141c28'),
    ] },
    { id: 'th-serif', name: '명조 · 묵상', slides: [
      S('본문', [textEl(M, { font: 'Nanum Myeongjo', size: 80, weight: 700, line: 1.6 }, { x: 180, y: 170, w: 1560, h: 740 })]),
    ] },
  ]
}

/* ───── 스테이지 레이아웃 ───── */
const lk = (type: NonNullable<El['link']>['type'], name: string, x: number, y: number, w: number, h: number, ts: Parameters<typeof textStyle>[0] = {}, link: Partial<NonNullable<El['link']>> = {}): El =>
  el({ type: 'text', name, x, y, w, h, text: '', role: null, ts: textStyle({ shadow: shadow(false), align: 'left', valign: 'middle', line: 1.28, ...ts }), link: { type, ...link } })
export const defaultLayouts = (): StageLayout[] => [
  { id: 'st-worship', name: '찬양팀 (현재 + 다음)', bg: '#000000', els: [
    lk('cur-group', '현재 그룹', 60, 40, 560, 80, { size: 44, weight: 800, valign: 'middle' }),
    lk('clock', '현재 시각', 1340, 34, 520, 90, { size: 66, weight: 700, align: 'right', color: '#ffd60a' }),
    lk('cur-text', '현재 가사', 60, 140, 1800, 470, { size: 104, weight: 800, valign: 'top' }),
    el({ type: 'shape', name: '구분선', x: 60, y: 636, w: 1800, h: 4, color: '#3a3a3a' }),
    lk('next-group', '다음 그룹', 60, 660, 560, 64, { size: 34, weight: 800 }),
    lk('next-text', '다음 가사', 60, 736, 1800, 220, { size: 66, weight: 600, color: '#9aa4b2', valign: 'top' }),
    lk('stage-message', '스테이지 메시지', 60, 968, 1800, 90, { size: 60, weight: 800, color: '#ff9f0a', align: 'center' }),
  ] },
  { id: 'st-sermon', name: '설교자 (메모 + 타이머)', bg: '#000000', els: [
    lk('timer', '설교 타이머', 60, 40, 900, 230, { size: 190, weight: 800, color: '#30d158' }, { timerId: 'tm-sermon' }),
    lk('clock', '현재 시각', 1160, 40, 700, 230, { size: 120, weight: 700, align: 'right' }),
    lk('cur-slide', '현재 화면', 60, 310, 880, 495),
    lk('cur-notes', '메모', 990, 310, 870, 620, { size: 50, weight: 500, valign: 'top', line: 1.45 }),
    lk('next-text', '다음 자막', 60, 830, 880, 120, { size: 38, weight: 500, color: '#9aa4b2' }),
    lk('stage-message', '스테이지 메시지', 60, 960, 1800, 100, { size: 64, weight: 800, color: '#ff9f0a', align: 'center' }),
  ] },
  { id: 'st-clock', name: '시계만', bg: '#000000', els: [lk('clock', '현재 시각', 60, 240, 1800, 600, { size: 320, weight: 800, align: 'center' }, { seconds: true })] },
]

export const defaultScreens = (): ScreenDef[] => [
  { id: 'sc-main', name: '본당 화면', kind: 'audience', target: 'auto', w: 1920, h: 1080, bg: '#000000' },
  { id: 'sc-cast', name: '방송 자막', kind: 'audience', target: 'network', w: 1920, h: 1080, bg: 'transparent' },
  { id: 'sc-stage', name: '스테이지', kind: 'stage', target: 'auto', w: 1920, h: 1080, bg: '#000000', layoutId: 'st-worship' },
]
export const defaultLooks = (): Look[] => {
  const all = { messages: true, props: true, announcements: true, slide: true, media: true, input: true }
  return [
    { id: 'lk-default', name: '기본', screens: { 'sc-main': { layers: { ...all }, themeId: null }, 'sc-cast': { layers: { ...all, media: false, input: false, announcements: false, props: false }, themeId: 'th-lower' } } },
    { id: 'lk-sermon', name: '설교', screens: { 'sc-main': { layers: { ...all }, themeId: null }, 'sc-cast': { layers: { ...all, media: false, input: false, announcements: false }, themeId: 'th-lower' } } },
    { id: 'lk-same', name: '모두 같게', screens: { 'sc-main': { layers: { ...all }, themeId: null }, 'sc-cast': { layers: { ...all }, themeId: null } } },
  ]
}

export const defaultKeys = (): Record<string, string> => ({
  next: 'Space', next2: 'ArrowRight', prev: 'ArrowLeft', next3: 'PageDown', prev2: 'PageUp',
  clearAll: 'F1', clearSlide: 'F2', clearMedia: 'F3', clearProps: 'F4', clearAudio: 'F5', clearMessages: 'F6', clearAnn: 'F7',
  audience: 'Mod+1', stage: 'Mod+2', show: 'Mod+Shift+1', edit: 'Mod+Shift+2', reflow: 'Mod+Shift+3', bible: 'Mod+B',
  search: 'Mod+F', newPres: 'Mod+N', import: 'Mod+I', media: 'Mod+M', settings: 'Mod+,', looks: 'Mod+L', playPause: 'Mod+P',
  undo: 'Mod+Z', redo: 'Mod+Shift+Z', copy: 'Mod+C', paste: 'Mod+V', cut: 'Mod+X', duplicate: 'Mod+D', selectAll: 'Mod+A', quickEdit: 'Enter', help: 'Mod+/',
})
export const defaultSettings = (): Settings => ({
  lang: 'ko', churchName: '', uiMode: 'expert', setup: false, lite: 'auto', slideTransition: { type: 'dissolve', ms: 300 }, mediaTransition: { type: 'dissolve', ms: 800 }, audioFade: 800,
  nextItemOnEnd: true, hideCursor: true, confirmDelete: true, keepAwake: true, skipBlank: null, audioOut: '', masterVolume: 1,
  network: { on: false, port: 8900, pin: '' }, keys: defaultKeys(),
  bible: { versions: ['krv'], perSlide: 1, showNumbers: true, refMode: 'each', showVersion: true, themeId: 'th-bible', mediaId: null, libraryId: null, maxChars: 0 },
  defaultThemeId: 'th-lyrics', linesPerSlide: 2,
})

/** 예전 버전 파일이나 일부가 빠진 파일도 열리게 채운다 */
export function migrate(d: any): Doc {
  const s = defaultSettings()
  const o: Doc = {
    version: 1, libraries: [], presentations: {}, playlists: [], media: {}, mediaPlaylists: [], audioPlaylists: [], themes: [], groups: [], labels: [],
    timers: [], messages: [], props: [], macros: [], stageLayouts: [], screens: [], looks: [], ...d,
    settings: { ...s, ...d.settings, keys: { ...s.keys, ...d.settings?.keys }, bible: { ...s.bible, ...d.settings?.bible }, network: { ...s.network, ...d.settings?.network } },
  }
  if (!o.libraries.length) o.libraries = [{ id: uid('l'), name: '기본' }]
  if (!o.screens.length) o.screens = defaultScreens()
  if (!o.looks.length) o.looks = defaultLooks()
  if (!o.stageLayouts.length) o.stageLayouts = defaultLayouts()
  if (!o.themes.length) o.themes = defaultThemes()
  if (!o.groups.length) o.groups = groupDefs()
  return o
}
export { SW, SH }
