import { L } from './i18n'
export const BUNDLED: [string, string][] = [['Pretendard Variable', '프리텐다드'], ['Nanum Gothic', '나눔고딕'], ['Nanum Myeongjo', '나눔명조'], ['Noto Serif KR', '본명조'], ['Gowun Batang', '고운바탕'], ['Gowun Dodum', '고운돋움'], ['Black Han Sans', '검은고딕'], ['Do Hyeon', '도현'], ['Jua', '주아']]
let cache: Promise<{ v: string; l: string; g?: string }[]> | null = null
/** 내장 글꼴 + 컴퓨터에 설치된 글꼴 */
export const fontList = () => (cache ??= (async () => {
  const own = BUNDLED.map(([v, l]) => ({ v, l: `${l} (${v.replace(' Variable', '')})`, g: L('내장 글꼴', 'Bundled') }))
  try {
    const sys = [...new Set((await window.queryLocalFonts!()).map((f) => f.family))].filter((f) => !BUNDLED.some((b) => b[0] === f) && !f.startsWith('.')).sort((a, b) => Number(/[가-힣]/.test(b)) - Number(/[가-힣]/.test(a)) || a.localeCompare(b, 'ko'))
    return [...own, ...sys.map((v) => ({ v, l: v, g: L('설치된 글꼴', 'Installed') }))]
  } catch { return [...own, ...['Arial', 'Georgia', 'Helvetica', 'Times New Roman', 'Malgun Gothic', 'Apple SD Gothic Neo'].map((v) => ({ v, l: v, g: L('시스템 글꼴', 'System') }))] }
})())
