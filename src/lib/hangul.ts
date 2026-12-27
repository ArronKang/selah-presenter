const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
export const chosung = (s: string) => [...s].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c }).join('')
export const norm = (s: string) => s.toLowerCase().normalize('NFC').replace(/\s+/g, '')
/** 일반 검색 + 초성 검색(ㄴㄱㅇ → 나 같은) */
export function match(hay: string, needle: string): boolean {
  const n = norm(needle)
  if (!n) return true
  const h = norm(hay)
  if (h.includes(n)) return true
  return /^[ㄱ-ㅎ]+$/.test(n) && chosung(h).includes(n)
}
