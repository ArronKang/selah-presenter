import { editPres, doc, edit } from './doc'
import { builtinMedia } from '../model/sample'
import { uid } from '../model/make'
import { thumbUrl } from '../ui/Thumb'
import type { ID, MediaItem } from '../model/types'
import { L } from '../lib/i18n'

export const mediaUrlThumb = (m: MediaItem) => (m.kind === 'color' ? m.src : `#000 url("${thumbUrl(m)}") center/cover`)
/** 슬라이드 배경을 바꾼다. ids가 null이면 모든 슬라이드 */
export function setBackground(presId: ID, ids: ID[] | null, mediaId: ID) {
  if (!doc().media[mediaId]) { const m = builtinMedia()[mediaId]; if (!m) return; edit('', (d) => { d.media[mediaId] = m }, { undo: false }) }
  editPres(L('배경 바꾸기', 'Change background'), presId, (p) => p.groups.forEach((g) => g.slides.forEach((s) => {
    if (ids && !ids.includes(s.id)) return
    s.bg = null; s.actions = [...s.actions.filter((a) => a.type !== 'media'), { id: uid('a'), type: 'media', mediaId }]
  })))
}
