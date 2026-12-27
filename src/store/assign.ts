import type { DisplayInfo, OutputWindow } from '../lib/bridge'
import type { ScreenDef } from '../model/types'

/** 화면 → 모니터 배정. 'auto'는 남는 외부 모니터를 차례로 가져간다. */
export function assignDisplays(screens: ScreenDef[], displays: DisplayInfo[], on: { audience: boolean; stage: boolean }): OutputWindow[] {
  const used = new Set<string>(), out: OutputWindow[] = []
  const act = screens.filter((s) => s.target !== 'network')
  for (const s of act) if (displays.some((d) => d.id === s.target)) used.add(s.target)
  const free = displays.filter((d) => !d.primary && !used.has(d.id))
  for (const s of act) {
    const live = s.kind === 'audience' ? on.audience : on.stage
    const fixed = displays.find((d) => d.id === s.target)
    // 배정된 모니터가 빠져 있으면 자동 배정으로 물러난다
    const d = fixed ?? (s.target === 'window' ? undefined : free.shift())
    if (live) out.push(d ? { screenId: s.id, displayId: d.id, mode: 'full' } : { screenId: s.id, displayId: null, mode: 'window' })
  }
  return out
}
