import { create } from 'zustand'
import type { ID } from '../model/types'

export type Mode = 'show' | 'edit' | 'reflow' | 'bible'
export type EditTarget =
  | { type: 'slide'; presId: ID; slideId: ID }
  | { type: 'theme'; themeId: ID; slideId: ID }
  | { type: 'prop'; propId: ID }
  | { type: 'stage'; layoutId: ID }
  | { type: 'message'; messageId: ID }
export type Panel = 'audio' | 'stage' | 'timers' | 'messages' | 'props' | 'macros'
export interface Toast { id: number; text: string; kind: 'info' | 'error' | 'ok' }

export interface UIState {
  mode: Mode
  source: { type: 'library' | 'playlist'; id: ID }
  itemId: ID | null
  presId: ID | null
  /** 선택한 슬라이드 id 목록 */
  sel: ID[]
  anchor: ID | null
  target: EditTarget | null
  panel: Panel
  mediaOpen: boolean
  mediaPl: ID
  audioPl: ID
  view: 'grid' | 'easy' | 'table'
  thumb: number
  mediaThumb: number
  leftW: number
  rightW: number
  mediaH: number
  libH: number
  previewScreen: ID
  transportTab: 'slide' | 'announcements' | 'audio'
  modal: { type: string; props?: any } | null
  popover: { type: string; at: DOMRect; props?: any } | null
  identify: number
  toasts: Toast[]
  editing: ID | null
  lastBible: string
  scrollTo: { presId: ID; itemId: ID | null; n: number } | null
  net: { running: boolean; port: number; addresses: string[]; clients: number; error?: string }
  displays: { id: string; name: string; x: number; y: number; w: number; h: number; scale: number; primary: boolean; internal: boolean }[]
  floatOut: boolean
  update: import('../lib/bridge').UpdateInfo | null
}
const saved = (() => { try { return JSON.parse(localStorage.getItem('selah-ui') ?? '{}') } catch { return {} } })()
export const useUI = create<UIState>(() => ({
  mode: 'show', source: { type: 'playlist', id: 'pl-sun' }, itemId: null, presId: null, sel: [], anchor: null, target: null, panel: 'timers',
  mediaOpen: true, mediaPl: 'mp-flow', audioPl: 'ap-pad', view: 'grid', thumb: 208, mediaThumb: 178, leftW: 220, rightW: 430, mediaH: 270, libH: 250,
  previewScreen: 'sc-main', transportTab: 'slide', modal: null, popover: null, identify: 0, toasts: [], editing: null, lastBible: '', scrollTo: null,
  net: { running: false, port: 0, addresses: [], clients: 0 }, displays: [], floatOut: true, update: null,
  ...saved,
}))
const KEEP: (keyof UIState)[] = ['source', 'panel', 'mediaOpen', 'mediaPl', 'audioPl', 'view', 'thumb', 'mediaThumb', 'leftW', 'rightW', 'mediaH', 'libH', 'previewScreen']
useUI.subscribe((s) => { try { localStorage.setItem('selah-ui', JSON.stringify(Object.fromEntries(KEEP.map((k) => [k, s[k]])))) } catch { /* 저장 불가 환경 */ } })
export const ui = () => useUI.getState()
export const setUI = (p: Partial<UIState>) => useUI.setState(p)

let tn = 0
export function toast(text: string, kind: Toast['kind'] = 'info') {
  const id = ++tn
  setUI({ toasts: [...ui().toasts.slice(-3), { id, text, kind }] })
  setTimeout(() => setUI({ toasts: ui().toasts.filter((t) => t.id !== id) }), kind === 'error' ? 6000 : 3200)
}
export const openModal = (type: string, props?: any) => setUI({ modal: { type, props }, popover: null })
export const closeModal = () => setUI({ modal: null })
export { layerName } from './names'
