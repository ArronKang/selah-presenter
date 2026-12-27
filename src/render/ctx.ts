import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import type { Packet } from '../model/types'

/** 타이머·시계·스테이지 글자에 필요한 라이브 정보 */
export const PacketCtx = createContext<Packet | null>(null)
export const usePacket = () => useContext(PacketCtx)

/** 네트워크 출력의 시계 오차 보정(ms) */
let skew = 0
export const setSkew = (v: number) => { skew = v }
export const now = () => Date.now() + skew

export function useNow(interval = 250, on = true) {
  const [t, set] = useState(now)
  useEffect(() => {
    if (!on) return
    set(now())
    const id = setInterval(() => set(now()), interval)
    return () => clearInterval(id)
  }, [interval, on])
  return t
}

/** 폰트가 늦게 로드되면 글자 맞춤을 다시 계산한다 */
let fontVer = 0
const subs = new Set<() => void>()
export const bumpFonts = () => { fontVer++; subs.forEach((f) => f()) }
if (typeof document !== 'undefined' && document.fonts) {
  document.fonts.addEventListener?.('loadingdone', () => bumpFonts())
}
export const useFontVersion = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => fontVer)
/** 저사양 PC의 미리보기: 반복 배경 영상을 정지 그림으로 보여 준다 */
export const StillCtx = createContext(false)
