import { memo } from 'react'
import type { MediaItem, Slide } from '../model/types'
import { Scaled, SlideView } from '../render/SlideView'
import { mediaUrl } from '../lib/media'
import { useDoc } from '../store/doc'

export const thumbUrl = (m: MediaItem) => (m.kind === 'color' ? '' : m.thumb ? (m.thumb.startsWith('data:') ? m.thumb : mediaUrl(m.thumb)) : m.kind === 'image' ? mediaUrl(m.src) : '')
/** 슬라이드 축소 그림 (배경 미디어 + 글자) */
export const Thumb = memo(function Thumb({ slide, w, bg }: { slide: Slide; w: number; bg?: string | null }) {
  const a = slide.actions.find((x) => x.type === 'media')
  const m = useDoc((s) => (a?.type === 'media' ? s.doc.media[a.mediaId] : bg && !slide.bg ? s.doc.media[bg] : undefined))
  const u = m ? thumbUrl(m) : ''
  return <Scaled w={w} className={slide.bg || m || bg !== undefined ? '' : 'ckb'} style={m ? { background: m.kind === 'color' ? m.src : `#000 url("${u}") center/${m.fit === 'contain' ? 'contain' : 'cover'} no-repeat` } : undefined}>
    <SlideView slide={slide} />
  </Scaled>
})
