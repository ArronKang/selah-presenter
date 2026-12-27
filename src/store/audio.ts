import { useLive, type Deck } from './live'
import { doc, useDoc } from './doc'
import { mediaUrl } from '../lib/media'
import { playPos } from '../lib/time'
import type { Playback } from '../model/types'

/** 소리는 운영자 창 한 곳에서만 낸다(출력 창 영상은 음소거). */
class DeckPlayer {
  el: HTMLAudioElement | null = null
  gain: GainNode | null = null
  pb: Playback | null = null
  constructor(readonly name: Deck) {}
}
let ctx: AudioContext | null = null
let master: GainNode | null = null
const an: AnalyserNode[] = []
const decks = [new DeckPlayer('media'), new DeckPlayer('annMedia'), new DeckPlayer('audio')]

function graph() {
  if (ctx) return ctx
  try {
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = doc().settings.masterVolume
    const sp = ctx.createChannelSplitter(2); master.connect(sp); master.connect(ctx.destination)
    for (let i = 0; i < 2; i++) { const a = ctx.createAnalyser(); a.fftSize = 512; sp.connect(a, i); an.push(a) }
    setSink(doc().settings.audioOut)
  } catch { ctx = null }
  return ctx
}
export function setSink(id: string) { (ctx as any)?.setSinkId?.(id || '').catch(() => {}) }

function release(el: HTMLAudioElement, g: GainNode | null, fade: number) {
  if (g && ctx) { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade / 1000) }
  setTimeout(() => { el.pause(); el.removeAttribute('src'); el.load(); g?.disconnect() }, fade + 50)
}
function sync(d: DeckPlayer, pb: Playback | null) {
  const fade = doc().settings.audioFade
  const audible = pb && (pb.media.kind === 'audio' || (pb.media.kind === 'video' && pb.media.volume > 0)) ? pb : null
  if (d.pb?.key !== audible?.key) {
    if (d.el) release(d.el, d.gain, fade)
    d.el = null; d.gain = null
    if (audible) {
      const c = graph(); c?.resume().catch(() => {})
      const el = new Audio(); el.preload = 'auto'; el.src = mediaUrl(audible.media.src); d.el = el
      if (c && master) { const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(audible.media.volume, c.currentTime + Math.min(fade, 400) / 1000); c.createMediaElementSource(el).connect(g).connect(master); d.gain = g } else el.volume = audible.media.volume
    }
  }
  d.pb = audible
  if (!d.el || !audible) return
  const el = d.el
  el.loop = audible.media.loop
  if (d.gain && ctx) d.gain.gain.setTargetAtTime(audible.media.volume, ctx.currentTime + 0.4, 0.05)
  const apply = () => {
    const want = playPos(audible, Date.now())
    if (Math.abs(el.currentTime - want) > 0.12) el.currentTime = want
    if (audible.playing) el.play().catch(() => {}); else el.pause()
  }
  if (el.readyState >= 1) apply(); else el.addEventListener('loadedmetadata', apply, { once: true })
}
export function startAudio() {
  useLive.subscribe((s, p) => { decks.forEach((d) => { if (s[d.name] !== p[d.name]) sync(d, s[d.name]) }) })
  useDoc.subscribe((s, p) => {
    if (s.doc.settings.masterVolume !== p.doc.settings.masterVolume && master) master.gain.value = s.doc.settings.masterVolume
    if (s.doc.settings.audioOut !== p.doc.settings.audioOut) setSink(s.doc.settings.audioOut)
  })
  // 영상과 소리가 어긋나면 천천히 맞춘다
  setInterval(() => decks.forEach((d) => {
    if (!d.el || !d.pb?.playing || d.el.readyState < 2) return
    const want = playPos(d.pb, Date.now()), D = d.pb.media.duration
    let diff = Math.abs(d.el.currentTime - want)
    if (d.pb.media.loop && D) diff = Math.min(diff, D - diff)
    if (diff > 0.35) d.el.currentTime = want
  }), 3000)
}
const buf = new Float32Array(512)
/** 좌우 음량(0~1) */
export function levels(): [number, number] {
  return [0, 1].map((i) => {
    const a = an[i]
    if (!a) return 0
    a.getFloatTimeDomainData(buf)
    let m = 0
    for (let j = 0; j < buf.length; j++) m = Math.max(m, Math.abs(buf[j]))
    return m < 0.001 ? 0 : Math.max(0, Math.min(1, 1 + (20 * Math.log10(m)) / 54))
  }) as [number, number]
}
