// Small pure helpers of the transport and the ruler (no DOM, so the unit tests can load them).

/** minutes:seconds of a time in seconds: 75 → "1:15" */
export function mmss(sec: number): string {
  const s = Math.max(0, Math.floor(sec + 1e-6))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** What Stop does with the playhead (right-click on Stop):
 *  start: back to the start of the song; stay: it stays where it is; from: back to where Play was pressed;
 *  clip: back to the start of the clip before the playhead. Pressing Stop again while stopped goes to the start of
 *  the song ("clip": to the clip before that one). */
export type StopMode = 'start' | 'stay' | 'from' | 'clip'

export function stopTarget(mode: StopMode, playing: boolean, beat: number, playedFrom: number, clipStarts: number[]): number {
  if (mode === 'clip') return Math.max(0, ...clipStarts.filter((b) => b < beat - 0.01))
  if (!playing || mode === 'start') return 0
  return mode === 'stay' ? beat : Math.max(0, playedFrom)
}

export function stopMode(): StopMode {
  try {
    const m = localStorage.getItem('ams-stop-mode')
    if (m === 'start' || m === 'stay' || m === 'from' || m === 'clip') return m
    return localStorage.getItem('ams-stop-stays') === '1' ? 'stay' : 'start'      // the switch up to 1.0.186
  } catch { return 'start' }
}

export function setStopMode(m: StopMode): void {
  try { localStorage.setItem('ams-stop-mode', m) } catch { /* no storage */ }
}

/** The ruler shows the time next to a bar number when the bars it shows are at least this wide (px) */
export const RULER_TIME_MIN_PX = 74
