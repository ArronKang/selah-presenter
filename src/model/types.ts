export type ID = string
export type LayerKey = 'audio' | 'messages' | 'props' | 'announcements' | 'slide' | 'media' | 'input'
export const LAYERS: LayerKey[] = ['audio', 'messages', 'props', 'announcements', 'slide', 'media', 'input']
export const VISUAL_LAYERS: LayerKey[] = ['messages', 'props', 'announcements', 'slide', 'media', 'input']

export const SW = 1920
export const SH = 1080

/* ───────── 슬라이드 요소 ───────── */
export interface Shadow { on: boolean; color: string; opacity: number; blur: number; x: number; y: number }
export interface TextStyle {
  font: string
  size: number
  weight: number
  italic?: boolean
  underline?: boolean
  strike?: boolean
  caps?: boolean
  color: string
  align: 'left' | 'center' | 'right' | 'justify'
  valign: 'top' | 'middle' | 'bottom'
  line: number
  spacing: number
  stroke: number
  strokeColor: string
  shadow: Shadow
  /** 글줄 배경 (하단 자막 띠) */
  bar: boolean
  barColor: string
  barPad: number
  /** 글상자를 넘치면 자동으로 글자 줄이기 */
  shrink: boolean
}
export interface Mark { s: number; e: number; color?: string; bold?: boolean; italic?: boolean; underline?: boolean; scale?: number; sup?: boolean }

export type LinkType =
  | 'none' | 'clock' | 'date' | 'timer'
  | 'cur-text' | 'next-text' | 'cur-slide' | 'next-slide' | 'cur-notes' | 'next-notes'
  | 'pres-name' | 'cur-group' | 'next-group' | 'stage-message' | 'video-time' | 'slide-count'
export interface Link { type: LinkType; timerId?: ID; seconds?: boolean }

export interface El {
  id: ID
  name: string
  type: 'text' | 'shape' | 'image'
  x: number; y: number; w: number; h: number
  rot: number
  opacity: number
  locked?: boolean
  hidden?: boolean
  shape?: 'rect' | 'ellipse' | 'triangle' | 'line'
  fill: 'none' | 'solid' | 'gradient'
  color: string
  color2: string
  angle: number
  border: number
  borderColor: string
  radius: number
  boxShadow?: boolean
  src?: string
  fit?: 'contain' | 'cover' | 'fill'
  text?: string
  marks?: Mark[]
  ts?: TextStyle
  link?: Link
  /** 테마를 입힐 때 글자를 옮겨 담는 자리 */
  role?: 'main' | 'sub' | 'ref' | 'title' | null
}

export type TransitionType = 'cut' | 'dissolve' | 'black' | 'push-left' | 'push-right' | 'push-up' | 'push-down' | 'wipe' | 'zoom' | 'blur'
export interface Transition { type: TransitionType; ms: number }

export type Action =
  | { id: ID; type: 'media'; mediaId: ID }
  | { id: ID; type: 'audio'; mediaId: ID }
  | { id: ID; type: 'timer'; timerId: ID; op: 'start' | 'stop' | 'reset' | 'restart' }
  | { id: ID; type: 'message'; messageId: ID; op: 'show' | 'hide' }
  | { id: ID; type: 'prop'; propId: ID; op: 'show' | 'hide' }
  | { id: ID; type: 'clear'; layer: LayerKey | 'all' }
  | { id: ID; type: 'macro'; macroId: ID }
  | { id: ID; type: 'look'; lookId: ID }
  | { id: ID; type: 'stage'; layoutId: ID }

export interface Slide {
  id: ID
  els: El[]
  bg: string | null
  label?: { name: string; color: string } | null
  disabled?: boolean
  notes?: string
  transition?: Transition | null
  actions: Action[]
}
export interface Group { id: ID; name: string; color: string; key?: string; slides: Slide[] }
export interface Arrangement { id: ID; name: string; groupIds: ID[] }
export interface Presentation {
  id: ID
  name: string
  libraryId: ID
  groups: Group[]
  arrangements: Arrangement[]
  arrangementId: ID | null
  transition: Transition | null
  auto: { on: boolean; sec: number; loop: boolean }
  dest: 'slide' | 'announcements'
  notes?: string
  song?: { author?: string; copyright?: string; number?: string; key?: string }
  created: number
  updated: number
}

export interface Library { id: ID; name: string }
export type PlaylistItem =
  | { id: ID; type: 'header'; name: string; color: string }
  | { id: ID; type: 'pres'; presId: ID; arrangementId?: ID | null; dest?: 'slide' | 'announcements' | null }
  | { id: ID; type: 'media'; mediaId: ID }
export interface Playlist { id: ID; name: string; folder?: ID | null; isFolder?: boolean; items: PlaylistItem[] }

/* ───────── 미디어 ───────── */
export interface MediaItem {
  id: ID
  name: string
  kind: 'image' | 'video' | 'audio' | 'color'
  /** builtin:경로 | file:절대경로 | idb:키 | #색상 */
  src: string
  thumb?: string
  duration?: number
  w?: number
  h?: number
  loop: boolean
  fit: 'cover' | 'contain' | 'fill'
  volume: number
  end: 'hold' | 'clear' | 'next'
  dim?: number
  blur?: number
}
export interface MediaPlaylist { id: ID; name: string; folder?: ID | null; isFolder?: boolean; mediaIds: ID[] }

/* ───────── 테마 ───────── */
export interface ThemeSlide { id: ID; name: string; els: El[]; bg: string | null }
export interface Theme { id: ID; name: string; slides: ThemeSlide[] }

/* ───────── 부가 기능 ───────── */
export interface Timer {
  id: ID; name: string
  type: 'countdown' | 'target' | 'elapsed'
  duration: number
  /** 'HH:MM' */
  target: string
  overrun: boolean
  color?: string
  warnAt?: number
}
export interface TimerRun { running: boolean; anchor: number; acc: number }

export interface Message {
  id: ID; name: string
  /** {이름} 자리표시자를 포함한 문장 */
  text: string
  tokens: { name: string; type: 'text' | 'timer' | 'clock'; value: string; timerId?: ID }[]
  el: El
  ticker: boolean
  speed: number
  hideAfter: number
}
export interface Prop { id: ID; name: string; els: El[]; transition: Transition }
export interface Macro { id: ID; name: string; color: string; actions: Action[] }
export interface GroupDef { id: ID; name: string; color: string; key?: string }
export interface LabelDef { id: ID; name: string; color: string }
export interface StageLayout { id: ID; name: string; els: El[]; bg: string }

/* ───────── 화면 ───────── */
export interface ScreenDef {
  id: ID
  name: string
  kind: 'audience' | 'stage'
  /** 'auto' = 비어 있는 외부 모니터 자동 배정, 'window' = 창 모드, 'network' = 네트워크 전용, 그 외 = 모니터 id */
  target: string
  w: number
  h: number
  bg: string
  layoutId?: ID
  rotate?: 0 | 90 | 180 | 270
  mirror?: boolean
}
export interface LookScreen { layers: Partial<Record<LayerKey, boolean>>; themeId: ID | null }
export interface Look { id: ID; name: string; screens: Record<ID, LookScreen> }

export interface Settings {
  lang: 'ko' | 'en'
  churchName: string
  /** general: PPT처럼 쉽게, expert: 모든 기능 */
  uiMode: 'general' | 'expert'
  /** 처음 설정을 마쳤는지 */
  setup: boolean
  /** 느린 PC용 가벼운 화면. auto면 PC 사양을 보고 정한다 */
  lite: 'auto' | 'on' | 'off'
  slideTransition: Transition
  mediaTransition: Transition
  audioFade: number
  nextItemOnEnd: boolean
  hideCursor: boolean
  confirmDelete: boolean
  keepAwake: boolean
  skipBlank: 'left' | null
  audioOut: string
  masterVolume: number
  network: { on: boolean; port: number; pin: string }
  keys: Record<string, string>
  bible: {
    versions: string[]
    perSlide: number
    showNumbers: boolean
    refMode: 'each' | 'last' | 'none'
    showVersion: boolean
    themeId: ID | null
    mediaId: ID | null
    libraryId: ID | null
    maxChars: number
  }
  defaultThemeId: ID | null
  linesPerSlide: number
}

export interface Doc {
  version: 1
  libraries: Library[]
  presentations: Record<ID, Presentation>
  playlists: Playlist[]
  media: Record<ID, MediaItem>
  mediaPlaylists: MediaPlaylist[]
  audioPlaylists: MediaPlaylist[]
  themes: Theme[]
  groups: GroupDef[]
  labels: LabelDef[]
  timers: Timer[]
  messages: Message[]
  props: Prop[]
  macros: Macro[]
  stageLayouts: StageLayout[]
  screens: ScreenDef[]
  looks: Look[]
  settings: Settings
}

/* ───────── 라이브 상태 ───────── */
export interface Playback {
  key: number
  media: MediaItem
  playing: boolean
  /** 기준 시각(epoch ms)과 그때의 재생 위치(초) */
  anchor: number
  pos: number
}
export interface SlideRef {
  key: number
  presId: ID
  slideId: ID
  itemId: ID | null
  arrangementId: ID | null
  /** 배열 안에서의 순번 */
  pos: number
  at: number
}
export interface LiveInput { key: number; deviceId: string; label: string }
export interface LiveMessage { key: number; id: ID; values: Record<string, string>; at: number }
export interface LiveState {
  slide: SlideRef | null
  ann: SlideRef | null
  media: Playback | null
  annMedia: Playback | null
  audio: Playback | null
  audioList: ID[]
  input: LiveInput | null
  props: { key: number; id: ID }[]
  messages: LiveMessage[]
  timers: Record<ID, TimerRun>
  stageMessage: string
  lookId: ID
  layouts: Record<ID, ID>
  audienceOn: boolean
  stageOn: boolean
  /** 임시로 바로 송출한 슬라이드(성경 바로 송출 등) */
  adhoc: Record<ID, Presentation>
  /** 재생목록에서 미디어 항목을 지나는 중일 때의 위치 */
  cursorItem: ID | null
}

/* ───────── 출력 패킷: 모든 출력 화면이 받는 유일한 데이터 ───────── */
export interface PacketSlide {
  key: number; slide: Slide; transition: Transition
  name: string; group: string; color: string; pos: number; total: number
}
export interface Packet {
  rev: number
  now: number
  slide: PacketSlide | null
  next: PacketSlide | null
  ann: PacketSlide | null
  media: Playback | null
  annMedia: Playback | null
  mediaTransition: Transition
  input: LiveInput | null
  props: { key: number; prop: Prop }[]
  messages: { key: number; message: Message; values: Record<string, string> }[]
  timers: (Timer & { run: TimerRun })[]
  stageMessage: string
  screens: ScreenDef[]
  look: Look | null
  themes: Theme[]
  layouts: StageLayout[]
  assign: Record<ID, ID>
  audienceOn: boolean
  stageOn: boolean
  identify: number
  hideCursor: boolean
}
