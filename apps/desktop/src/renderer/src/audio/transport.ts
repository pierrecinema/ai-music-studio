// Small pure helpers of the transport and the ruler (no DOM, so the unit tests can load them).
import type { LoopRange } from '../types'

/** minutes:seconds of a time in seconds: 75 → "1:15" */
export function mmss(sec: number): string {
  const s = Math.max(0, Math.floor(sec + 1e-6))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** What Stop does with the playhead (right-click on Stop):
 *  start: back to the start of the song; stay: it stays where it is; from: back to where Play was pressed;
 *  clip: back to the start of the clip before the one that is playing. Pressing Stop again while stopped goes to the
 *  start of the song ("clip": one clip further back). */
export type StopMode = 'start' | 'stay' | 'from' | 'clip'

export function stopTarget(mode: StopMode, playing: boolean, beat: number, playedFrom: number, clips: Array<[start: number, end: number]>): number {
  if (mode === 'clip') {
    // the clip the playhead is in (or stands at the start of) is the current one: go to the one before it. Between
    // two clips the one that has just ended is the previous one.
    const begun = clips.filter(([a]) => a <= beat + 0.01)
    const starts = [...new Set(begun.map(([a]) => a))].sort((a, b) => a - b)
    const last = starts[starts.length - 1]
    const inside = begun.some(([a, b]) => a === last && b > beat + 0.01)
    return Math.max(0, starts[starts.length - (inside ? 2 : 1)] ?? 0)
  }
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

/** a way was chosen by hand (before that, the space bar stops in place as it always has) */
export function stopModeChosen(): boolean {
  try { return localStorage.getItem('ams-stop-mode') !== null || localStorage.getItem('ams-stop-stays') !== null } catch { return false }
}

export function setStopMode(m: StopMode): void {
  try { localStorage.setItem('ams-stop-mode', m) } catch { /* no storage */ }
}

/** The ruler shows the time next to a bar number when the bars it shows are at least this wide (px) */
export const RULER_TIME_MIN_PX = 74

/** Punch in / out switched on: punch in puts the start of the range at the playhead, punch out its end. A loop that is
 *  switched on keeps its range (it is being played); a range on the wrong side of the playhead moves there with its
 *  length. With the playhead at the very start there is nothing before it that could end there: the range stays. */
export function punchRange(loop: LoopRange | undefined, beat: number, which: 'punchIn' | 'punchOut' = 'punchIn'): LoopRange {
  if (loop?.enabled) return loop
  const at = Math.max(0, beat)
  const length = loop && loop.end > loop.start ? loop.end - loop.start : 16
  if (which === 'punchIn') return { start: at, end: loop && loop.end > at + 0.01 ? loop.end : at + length, enabled: false }
  if (at < 0.01) return loop ?? { start: 0, end: length, enabled: false }
  return { start: loop && loop.start < at - 0.01 ? loop.start : Math.max(0, at - length), end: at, enabled: false }
}

/** Where a zoomed view starts afterwards (px), so that the playhead keeps its place on the screen. `width`: the
 *  visible width of the music; `mouse`: the mouse in it, for a playhead that is out of sight (without a mouse the
 *  playhead comes to the middle). `from` / `to`: px per beat before and after. */
export function zoomScroll(o: { scroll: number; width: number; beat: number; from: number; to: number; mouse?: number }): number {
  const x = o.beat * o.from - o.scroll
  if (x >= 0 && x <= o.width) return Math.max(0, o.beat * o.to - x)
  if (o.mouse !== undefined) return Math.max(0, ((o.scroll + o.mouse) / o.from) * o.to - o.mouse)
  return Math.max(0, o.beat * o.to - o.width / 2)
}

/** The part of a song (or clip) a waveform strip shows: `from` and `span` in beats, inside 0..total */
export interface StripView { from: number; span: number }
const STRIP_MIN = 1                                       // zoomed in as far as one beat

export function stripFit(v: StripView, total: number): StripView {
  const span = Math.min(Math.max(1e-6, total), Math.max(Math.min(STRIP_MIN, total), v.span))
  return { span, from: Math.max(0, Math.min(total - span, v.from)) }
}

/** zoom by `factor` (> 1: closer) around the playhead; around `mouse` (a beat) when the playhead is out of sight */
export function stripZoom(v: StripView, total: number, factor: number, playhead: number, mouse?: number): StripView {
  const seen = playhead >= v.from && playhead <= v.from + v.span
  const at = seen ? playhead : mouse ?? playhead
  const inView = seen || mouse !== undefined
  const share = inView ? (at - v.from) / v.span : 0.5
  const span = stripFit({ from: 0, span: v.span / factor }, total).span
  return stripFit({ from: at - share * span, span }, total)
}

/** while the song plays: the view turns the page when the playhead leaves it */
export function stripFollow(v: StripView, total: number, playhead: number): StripView {
  if (playhead < 0 || playhead > total) return v
  if (playhead >= v.from && playhead <= v.from + v.span * 0.97) return v
  if (v.from + v.span >= total - 1e-6 && playhead >= v.from) return v
  return stripFit({ from: playhead - v.span * 0.1, span: v.span }, total)
}
