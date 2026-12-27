import type { Doc, Group, MediaItem, Presentation, Slide, Action, El } from './types'
import { defaultLayouts, defaultLooks, defaultScreens, defaultSettings, defaultThemes, groupDefs, labelDefs, GROUPS } from './defaults'
import { applyTheme, el, group, presentation, shadow, slide, textEl, uid } from './make'

const BG: [string, string, string][] = [
  ['marble-violet', '바이올렛 플로우', 'webm'], ['marble-ocean', '딥 오션', 'webm'], ['marble-aqua', '아쿠아 플로우', 'webm'], ['marble-graphite', '그래파이트', 'webm'],
  ['marble-magenta', '마젠타 플로우', 'webm'], ['marble-ember', '엠버 플로우', 'webm'], ['frosted-glass', '프로스트 글라스', 'webm'], ['bokeh-gold', '골드 보케', 'webm'],
  ['light-rays', '빛줄기', 'webm'], ['snowfall', '눈 내리는 밤', 'webm'], ['dawn-hills', '새벽 능선', 'jpg'], ['misty-mountains', '안개 산', 'jpg'], ['night-hills', '달밤', 'jpg'],
]
export const builtinMedia = (): Record<string, MediaItem> => {
  const out: Record<string, MediaItem> = {}
  for (const [f, name, ext] of BG) {
    const v = ext === 'webm'
    out['bg-' + f] = { id: 'bg-' + f, name, kind: v ? 'video' : 'image', src: `builtin:backgrounds/${f}.${ext}`, thumb: `builtin:backgrounds/${f}.thumb.jpg`, w: 1920, h: 1080, loop: v, fit: 'cover', volume: 0, end: 'hold', ...(v ? { duration: 8 } : {}) }
  }
  for (const [f, name] of [['pad-c', '기도 패드 C'], ['pad-d', '기도 패드 D'], ['pad-e', '기도 패드 E'], ['pad-g', '기도 패드 G'], ['pad-a', '기도 패드 A']])
    out[f] = { id: f, name, kind: 'audio', src: `builtin:audio/${f}.mp3`, duration: 24, loop: true, fit: 'cover', volume: 0.8, end: 'hold' }
  for (const [c, name] of [['#000000', '검정'], ['#0b2545', '남색'], ['#ffffff', '흰색'], ['#00b140', '크로마키 녹색']])
    out['color-' + c.slice(1)] = { id: 'color-' + c.slice(1), name, kind: 'color', src: c, loop: false, fit: 'cover', volume: 0, end: 'hold' }
  return out
}

export const G = (name: string) => GROUPS.find((g) => g[0] === name) ?? ['그룹', '#464646']
const act = (mediaId: string): Action => ({ id: uid('a'), type: 'media', mediaId })

export function sampleDoc(): Doc {
  const themes = defaultThemes()
  const th = (id: string) => themes.find((t) => t.id === id)!
  const ly = (t: string, sub?: string, theme = 'th-lyrics'): Slide =>
    applyTheme(slide([textEl(t), ...(sub ? [textEl(sub, {}, { role: 'sub', name: '보조 자막' })] : [])]), th(theme))
  const gr = (name: string, slides: Slide[], key?: string): Group => { const g = G(name); return group(name, g[1]!, slides, key ?? g[2]) }
  const blank = (bg: string) => gr('빈 화면', [slide([], { actions: [act(bg)] })])
  const song = (name: string, bg: string, parts: [string, (string | [string, string])[]][], theme = 'th-lyrics', o: Partial<Presentation> = {}) =>
    presentation(name, 'lib-song', [blank(bg), ...parts.map(([g, ts]) => gr(g, ts.map((t) => (Array.isArray(t) ? ly(t[0], t[1], theme) : ly(t, undefined, theme)))))], o)

  const amazing = song('나 같은 죄인 살리신', 'bg-frosted-glass', [
    ['1절', [['나 같은 죄인 살리신\n주 은혜 놀라워', 'Amazing grace! how sweet the sound\nThat saved a wretch like me!'], ['잃었던 생명 찾았고\n광명을 얻었네', 'I once was lost, but now am found,\nWas blind, but now I see.']]],
    ['2절', [['큰 죄악에서 건지신\n주 은혜 고마워', '’Twas grace that taught my heart to fear,\nAnd grace my fears relieved;'], ['나 처음 믿은 그 시간\n귀하고 귀하다', 'How precious did that grace appear\nThe hour I first believed!']]],
    ['3절', ['이제껏 내가 산 것도\n주님의 은혜라', '또 나를 장차 본향에\n인도해 주시리']],
    ['4절', ['거기서 우리 영원히\n주님의 은혜로', '해처럼 밝게 살면서\n주 찬양 하리라']],
  ], 'th-lyrics', { song: { author: 'John Newton (1779)', number: '새찬송가 305장', copyright: '공유 저작물', key: 'G' } })
  const jesusLoves = song('예수 사랑하심은', 'bg-marble-ocean', [
    ['1절', ['예수 사랑하심은\n거룩하신 말일세', '우리들은 약하나\n예수 권세 많도다']],
    ['후렴', ['날 사랑하심\n날 사랑하심', '날 사랑하심\n성경에 쓰였네']],
    ['2절', ['나를 사랑하시고\n나의 죄를 다 씻어', '하늘 문을 여시고\n들어가게 하시네']],
    ['3절', ['내가 연약할수록\n더욱 귀히 여기사', '높은 보좌 위에서\n낮은 나를 보시네']],
  ], 'th-bar', { song: { author: 'A. B. Warner (1860)', number: '새찬송가 563장', copyright: '공유 저작물', key: 'C' } })
  const ch = jesusLoves.groups.find((g) => g.name === '후렴')!, at = (n: string) => jesusLoves.groups.find((g) => g.name === n)!.id
  jesusLoves.arrangements = [{ id: uid('ar'), name: '주일 배열', groupIds: [at('빈 화면'), at('1절'), ch.id, at('2절'), ch.id, at('3절'), ch.id] }]
  jesusLoves.arrangementId = jesusLoves.arrangements[0].id
  const nearer = song('내 주를 가까이', 'bg-dawn-hills', [
    ['1절', ['내 주를 가까이\n하게 함은', '십자가 짐 같은\n고생이나', '내 일생 소원은\n늘 찬송하면서', '주께 더 나가기\n원합니다']],
    ['2절', ['내 고생하는 것\n옛 야곱이', '돌베개 베고 잠\n같습니다', '꿈에도 소원이\n늘 찬송하면서', '주께 더 나가기\n원합니다']],
  ], 'th-lyrics', { song: { author: 'S. F. Adams (1841)', number: '새찬송가 338장', copyright: '공유 저작물', key: 'F' } })
  const friend = song('죄짐 맡은 우리 구주', 'bg-marble-violet', [
    ['1절', ['죄짐 맡은 우리 구주\n어찌 좋은 친군지', '걱정 근심 무거운 짐\n우리 주께 맡기세', '주께 고함 없는 고로\n복을 받지 못하네', '사람들이 어찌하여\n아뢸 줄을 모를까']],
  ], 'th-lyrics', { song: { author: 'J. Scriven (1855)', number: '새찬송가 369장', copyright: '공유 저작물' } })
  const dox = song('만복의 근원 하나님', 'bg-light-rays', [['1절', ['만복의 근원 하나님\n온 백성 찬송 드리고', '저 천사여 찬송하세\n찬송 성부 성자 성령 아멘']]], 'th-lyrics', { song: { author: 'Thomas Ken (1674)', number: '새찬송가 1장', copyright: '공유 저작물' } })
  const holy = song('Holy, Holy, Holy', 'bg-marble-graphite', [
    ['1절', ['Holy, holy, holy!\nLord God Almighty!', 'Early in the morning\nour song shall rise to Thee', 'Holy, holy, holy!\nMerciful and mighty!', 'God in three Persons,\nblessed Trinity!']],
  ], 'th-lyrics', { song: { author: 'Reginald Heber (1826)', copyright: 'Public Domain' } })
  const joy = song('기쁘다 구주 오셨네', 'bg-snowfall', [['1절', ['기쁘다 구주 오셨네\n만백성 맞으라', '온 교회여 다 일어나\n다 찬양하여라']]], 'th-lyrics', { song: { author: 'Isaac Watts (1719)', number: '새찬송가 115장', copyright: '공유 저작물' } })

  /* 예배 전 공지 */
  const T = (t: string, x: number, y: number, w: number, h: number, ts = {}, o: Partial<El> = {}) => textEl(t, { shadow: shadow(false), ...ts }, { x, y, w, h, role: 'main', ...o })
  const R = (x: number, y: number, w: number, h: number, color: string, o: Partial<El> = {}) => el({ type: 'shape', x, y, w, h, color, ...o })
  const notice = presentation('예배 전 공지', 'lib-order', [gr('공지', [
    slide([
      R(0, 0, 1920, 1080, '#07131f', { fill: 'gradient', color2: '#123a5a', angle: 125, name: '배경' }),
      R(-160, 760, 1300, 620, '#1a5f8a', { shape: 'ellipse', opacity: 0.35, name: '장식' }), R(1180, -420, 1100, 900, '#2d8a9e', { shape: 'ellipse', opacity: 0.25, name: '장식' }),
      T('환영합니다', 160, 330, 1600, 240, { size: 190, weight: 900, spacing: -2 }), R(860, 600, 200, 8, '#f5a623'),
      T('주일 1부 예배에 오신 것을 환영합니다', 160, 650, 1600, 90, { size: 52, weight: 500, color: '#cfe3f2' }, { role: 'sub' }),
    ]),
    slide([
      R(0, 0, 1920, 1080, '#5a12c9', { fill: 'gradient', color2: '#8d2bff', angle: 100, name: '배경' }),
      T('휴대전화는\n무음으로 바꿔 주세요', 150, 300, 1000, 440, { size: 104, weight: 900, align: 'left', line: 1.28 }),
      R(1320, 190, 360, 700, '#1b0b3a', { radius: 56, border: 14, borderColor: '#ffffff', rot: 10, name: '휴대전화' }), R(1352, 270, 296, 540, '#22c7a9', { fill: 'gradient', color2: '#2277e8', angle: 150, radius: 22, rot: 10 }),
      T('무음', 1352, 270, 296, 540, { size: 84, weight: 900 }, { rot: 10, role: null }),
    ]),
    slide([
      R(0, 0, 1920, 1080, '#f4efe6', { name: '배경' }), R(0, 0, 640, 1080, '#c2410c'),
      T('이번 주\n모임', 70, 340, 500, 400, { size: 128, weight: 900, align: 'left', line: 1.18 }),
      T('수요 예배   수요일 오후 7시 30분\n금요 기도회   금요일 오후 9시\n새벽 기도회   매일 오전 5시 30분\n청년부 모임   주일 오후 2시', 730, 250, 1100, 580, { size: 60, weight: 700, align: 'left', color: '#2a1d14', line: 1.85 }),
    ]),
    slide([
      R(0, 0, 1920, 1080, '#101418', { name: '배경' }), R(130, 130, 660, 820, '#ffffff', { radius: 24 }),
      T('사진\n촬영\n안내', 130, 130, 660, 820, { size: 168, weight: 900, color: '#101418', line: 1.16 }),
      T('예배 실황은 교회 채널로\n중계됩니다', 880, 330, 920, 250, { size: 74, weight: 800, align: 'left', line: 1.35 }), T('촬영을 원하지 않으시면 안내 위원에게\n말씀해 주세요', 880, 620, 920, 200, { size: 46, weight: 500, align: 'left', color: '#a9b4bf', line: 1.5 }, { role: 'sub' }),
    ]),
  ], '')], { auto: { on: true, sec: 5, loop: true } })
  const countdown = presentation('카운트다운', 'lib-order', [gr('타이머', [
    slide([
      textEl('', { size: 330, weight: 900, spacing: -2, line: 1.05 }, { x: 160, y: 330, w: 1600, h: 380, name: '타이머', role: null, link: { type: 'timer', timerId: 'tm-pre' } }),
      textEl('잠시 후 예배가 시작됩니다', { size: 58, weight: 600 }, { x: 160, y: 740, w: 1600, h: 100, role: 'sub', name: '안내' }),
    ], { actions: [act('bg-bokeh-gold'), { id: uid('a'), type: 'timer', timerId: 'tm-pre', op: 'restart' }] }),
  ], '')])
  const lord = presentation('주기도문', 'lib-order', [gr('성경', [
    '하늘에 계신 우리 아버지여\n이름이 거룩히 여김을 받으시오며\n나라이 임하옵시며', '뜻이 하늘에서 이룬 것 같이\n땅에서도 이루어지이다\n오늘날 우리에게 일용할 양식을 주옵시고',
    '우리가 우리에게 죄 지은 자를\n사하여 준 것 같이\n우리 죄를 사하여 주옵시고', '우리를 시험에 들게 하지 마옵시고\n다만 악에서 구하옵소서', '나라와 권세와 영광이\n아버지께 영원히 있사옵나이다 아멘',
  ].map((t) => ly(t, undefined, 'th-serif')))])
  lord.groups[0].slides[0].actions = [act('bg-night-hills')]
  const sm = (title: string, body: string, notes: string) => { const s = applyTheme(slide([textEl(title, {}, { role: 'title', name: '제목' }), textEl(body)]), th('th-sermon')); s.notes = notes; return s }
  const sermon = presentation('설교 요점', 'lib-order', [gr('설교', [
    sm('빛으로 오신 예수', '본문  요한복음 1장 1–5절', '인사와 기도\n본문 봉독은 함께'),
    sm('1. 말씀이 하나님이시니라', '태초부터 계신 분\n창조의 근원이신 분', '창 1:1과 비교해서 설명'),
    sm('2. 생명은 사람들의 빛이라', '어두움을 물러가게 하시는 빛', '예화: 등대 이야기 (2분)'),
    sm('적용', '이번 한 주\n빛을 전할 한 사람을 정합시다', '마무리 기도 후 찬송 338장'),
  ])])
  const john = presentation('요한복음 1:1-5', 'lib-bible', [group('요한복음 1장', '#2d6a4f', ([
    ['태초에 말씀이 계시니라 이 말씀이 하나님과 함께 계셨으니 이 말씀은 곧 하나님이시니라', '1'], ['그가 태초에 하나님과 함께 계셨고', '2'], ['만물이 그로 말미암아 지은 바 되었으니 지은 것이 하나도 그가 없이는 된 것이 없느니라', '3'],
    ['그 안에 생명이 있었으니 이 생명은 사람들의 빛이라', '4'], ['빛이 어두움에 비취되 어두움이 깨닫지 못하더라', '5'],
  ] as const).map(([t, n]) => applyTheme(slide([textEl(`${n} ${t}`, {}, { marks: [{ s: 0, e: n.length, sup: true, color: '#ffcf70' }] }), textEl(`요한복음 1:${n} (개역한글)`, {}, { role: 'ref', name: '구절 표시' })]), th('th-bible'))))])
  john.groups[0].slides[0].actions = [act('bg-marble-aqua')]

  const all = [amazing, jesusLoves, nearer, friend, dox, holy, joy, notice, countdown, lord, sermon, john]
  const media = builtinMedia()
  const H = (name: string, color: string) => ({ id: uid('i'), type: 'header' as const, name, color })
  const P = (p: Presentation) => ({ id: uid('i'), type: 'pres' as const, presId: p.id })
  const msgEl = textEl('', { size: 44, weight: 700, shadow: shadow(false) }, { x: 0, y: 984, w: 1920, h: 96, fill: 'solid', color: 'rgba(0,0,0,.78)', role: null, name: '메시지' })

  return {
    version: 1,
    libraries: [{ id: 'lib-song', name: '찬양' }, { id: 'lib-bible', name: '성경' }, { id: 'lib-order', name: '예배 순서' }],
    presentations: Object.fromEntries(all.map((p) => [p.id, p])),
    playlists: [
      { id: 'pl-sun', name: '주일 1부 예배', items: [H('예배 전', '#3b4d33'), P(notice), P(countdown), H('찬양', '#34454f'), P(jesusLoves), P(amazing), P(nearer), P(dox), H('말씀', '#594834'), P(lord), P(john), P(sermon), H('예배 후', '#4a3550'), P(joy)] },
      { id: 'pl-wed', name: '수요 예배', items: [H('찬양', '#34454f'), P(friend), P(holy), H('말씀', '#594834'), P(john)] },
      { id: 'pl-youth', name: '청년부 모임', items: [] },
    ],
    media,
    mediaPlaylists: [
      { id: 'mp-flow', name: '모션 배경', mediaIds: BG.filter((b) => b[2] === 'webm').map((b) => 'bg-' + b[0]) },
      { id: 'mp-still', name: '풍경', mediaIds: BG.filter((b) => b[2] === 'jpg').map((b) => 'bg-' + b[0]) },
      { id: 'mp-color', name: '단색', mediaIds: Object.keys(media).filter((k) => k.startsWith('color-')) },
    ],
    audioPlaylists: [{ id: 'ap-pad', name: '기도 패드', mediaIds: ['pad-c', 'pad-d', 'pad-e', 'pad-g', 'pad-a'] }],
    themes, groups: groupDefs(), labels: labelDefs(),
    timers: [
      { id: 'tm-sermon', name: '설교', type: 'countdown', duration: 1500, target: '12:00', overrun: true, warnAt: 180 },
      { id: 'tm-pre', name: '예배 전 카운트다운', type: 'countdown', duration: 300, target: '11:00', overrun: false },
      { id: 'tm-start', name: '예배 시작까지', type: 'target', duration: 0, target: '11:00', overrun: false },
      { id: 'tm-count', name: '경과 시간', type: 'elapsed', duration: 0, target: '12:00', overrun: true },
    ],
    messages: [
      { id: 'ms-car', name: '차량 이동', text: '{차량번호} 차주님은 차량을 이동해 주시기 바랍니다', tokens: [{ name: '차량번호', type: 'text', value: '12가 3456' }], el: msgEl, ticker: false, speed: 160, hideAfter: 30 },
      { id: 'ms-kid', name: '유아실 호출', text: '{번호}번 보호자님은 유아실로 와 주세요', tokens: [{ name: '번호', type: 'text', value: '12' }], el: { ...structuredClone(msgEl), id: uid('e'), x: 1240, y: 40, w: 640, h: 84, radius: 14, ts: { ...msgEl.ts!, size: 32 } }, ticker: false, speed: 160, hideAfter: 20 },
      { id: 'ms-crawl', name: '흐르는 자막', text: '오늘 예배 후 1층 친교실에서 점심 식사를 함께합니다. 새가족은 안내석으로 와 주세요.', tokens: [], el: { ...structuredClone(msgEl), id: uid('e') }, ticker: true, speed: 180, hideAfter: 0 },
    ],
    props: [
      { id: 'pr-live', name: 'LIVE 표시', transition: { type: 'dissolve', ms: 400 }, els: [
        el({ type: 'shape', name: '바탕', x: 60, y: 54, w: 190, h: 72, color: '#d92d20', radius: 12 }),
        textEl('LIVE', { size: 44, weight: 900, shadow: shadow(false), spacing: 4 }, { x: 60, y: 54, w: 190, h: 72, role: null }),
      ] },
      { id: 'pr-clock', name: '현재 시각', transition: { type: 'dissolve', ms: 400 }, els: [textEl('', { size: 52, weight: 700, align: 'right' }, { x: 1360, y: 40, w: 500, h: 90, role: null, name: '시계', link: { type: 'clock' } })] },
    ],
    macros: [
      { id: 'mc-pray', name: '기도 시간', color: '#2b8a3e', actions: [{ id: uid('a'), type: 'clear', layer: 'slide' }, { id: uid('a'), type: 'media', mediaId: 'bg-night-hills' }, { id: uid('a'), type: 'audio', mediaId: 'pad-c' }] },
      { id: 'mc-sermon', name: '설교 시작', color: '#b45309', actions: [{ id: uid('a'), type: 'clear', layer: 'all' }, { id: uid('a'), type: 'look', lookId: 'lk-sermon' }, { id: uid('a'), type: 'stage', layoutId: 'st-sermon' }, { id: uid('a'), type: 'timer', timerId: 'tm-sermon', op: 'restart' }] },
      { id: 'mc-worship', name: '찬양 시작', color: '#1971c2', actions: [{ id: uid('a'), type: 'look', lookId: 'lk-default' }, { id: uid('a'), type: 'stage', layoutId: 'st-worship' }, { id: uid('a'), type: 'clear', layer: 'announcements' }] },
    ],
    stageLayouts: defaultLayouts(), screens: defaultScreens(), looks: defaultLooks(), settings: defaultSettings(),
  }
}
