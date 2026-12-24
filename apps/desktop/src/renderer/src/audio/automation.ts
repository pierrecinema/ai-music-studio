// Automation lanes: breakpoints with straight lines in between (like Ableton and Cubase).
import type { AutoParam, AutoPoint, Track } from '../types'

export const rangeOf = (param: AutoParam): [number, number] => (param === 'pan' ? [-1, 1] : [0, 1])

export function sortedPoints(points: AutoPoint[] | undefined): AutoPoint[] {
  return [...(points ?? [])].sort((a, b) => a.beat - b.beat)
}

// the value of the lane at `beat` (before the first point: the first value; after the last: the last value)
export function valueAt(points: AutoPoint[] | undefined, beat: number, fallback: number): number {
  const pts = sortedPoints(points)
  if (!pts.length) return fallback
  if (beat <= pts[0].beat) return pts[0].value
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (beat <= b.beat) {
      const span = b.beat - a.beat
      return span <= 0 ? b.value : a.value + ((b.value - a.value) * (beat - a.beat)) / span
    }
  }
  return pts[pts.length - 1].value
}

export const hasAutomation = (t: Track, param: AutoParam): boolean => (t.automation?.[param]?.length ?? 0) > 0

// Write the lane into an AudioParam, from `fromBeat` on. `toTime(beat)` gives the context time of a beat;
// `scale` multiplies every value (mute/solo).
export function scheduleLane(
  param: AudioParam, points: AutoPoint[] | undefined, fromBeat: number, toTime: (beat: number) => number,
  scale = 1, fallback = 0
): void {
  const pts = sortedPoints(points)
  const t0 = Math.max(0, toTime(fromBeat))
  param.cancelScheduledValues(0)
  param.setValueAtTime(valueAt(pts, fromBeat, fallback) * scale, t0)
  for (const p of pts) {
    if (p.beat <= fromBeat) continue
    param.linearRampToValueAtTime(p.value * scale, toTime(p.beat))
  }
}

/** a lane of a plugin parameter: `fx:<insert id>:<parameter index>` */
export function fxParamOf(param: AutoParam): { fxId: string; index: number; key: string } | null {
  if (!param.startsWith('fx:')) return null
  const k = param.lastIndexOf(':')
  const key = param.slice(k + 1)
  return { fxId: param.slice(3, k), index: Number(key), key }    // index: a VST parameter; key: a built-in effect's setting
}

export const AUTO_LABEL = (param: AutoParam, returnName?: (id: string) => string, track?: Track): string => {
  if (param === 'volume') return 'Volume'
  if (param === 'pan') return 'Pan'
  const fp = fxParamOf(param)
  if (fp) {
    const fx = [...(track?.fx ?? []), ...(track?.instrument ? [track.instrument] : [])].find((f) => f.id === fp.fxId)
    return `${fx?.vst?.name ?? fx?.paramNames?.$ ?? 'Effect'}: ${fx?.paramNames?.[fp.key] ?? `#${fp.key}`}`
  }
  return `Send ${returnName?.(param.slice(5)) ?? ''}`.trim()
}

/** automation of a plugin parameter as events for the plugin host: [context time, 0xF4, index, value], a point every
 *  `step` seconds along ramps (and one at each breakpoint), from `fromBeat` to `toBeat` */
export function paramEvents(points: AutoPoint[] | undefined, index: number | string, fromBeat: number, toBeat: number,
  toTime: (beat: number) => number, step = 0.01): Array<[number, number, number | string, number]> {
  const pts = sortedPoints(points)
  if (!pts.length) return []
  const out: Array<[number, number, number | string, number]> = []
  const put = (beat: number): void => { out.push([toTime(beat), 0xf4, index, Math.max(0, Math.min(1, valueAt(pts, beat, 0)))]) }
  put(fromBeat)
  let prev = fromBeat
  const marks = pts.map((p) => p.beat).filter((b) => b > fromBeat && b < toBeat)
  for (const m of [...marks, toBeat]) {
    const a = valueAt(pts, prev, 0), b = valueAt(pts, m, 0)
    if (Math.abs(a - b) > 1e-6) {
      const t0 = toTime(prev), t1 = toTime(m)
      const n = Math.min(4000, Math.max(1, Math.ceil((t1 - t0) / step)))
      for (let k = 1; k < n; k++) put(prev + ((m - prev) * k) / n)
    }
    if (m < toBeat || marks.length === 0 || m === toBeat) put(Math.min(m, toBeat))
    prev = m
  }
  // one event per moment, in time order
  const seen = new Set<string>()
  return out.filter((e) => { const k = e[0].toFixed(6); if (seen.has(k)) return false; seen.add(k); return true }).sort((x, y) => x[0] - y[0])
}

/** fewer points for the same line: leaves out every point that lies within `tol` of the line between its neighbours */
export function thinPoints(points: AutoPoint[], tol: number): AutoPoint[] {
  if (points.length < 3) return points
  const keep = new Set([0, points.length - 1])
  const parts: Array<[number, number]> = [[0, points.length - 1]]
  while (parts.length) {
    const [i, j] = parts.pop()!
    const a = points[i], b = points[j], span = b.beat - a.beat
    let far = tol, at = -1
    for (let k = i + 1; k < j; k++) {
      const line = span > 0 ? a.value + ((b.value - a.value) * (points[k].beat - a.beat)) / span : a.value
      const d = Math.abs(points[k].value - line)
      if (d > far) { far = d; at = k }
    }
    if (at > 0) { keep.add(at); parts.push([i, at], [at, j]) }
  }
  return points.filter((_, k) => keep.has(k))
}

const JUMP = 0.01             // beats between the two points of a jump

/** a lane with the part `from` … `to` replaced by a drawn or recorded line; outside of it the lane sounds as before
 *  (`fallback`: the value of the fader where the lane had no points yet) */
export function replacePart(lane: AutoPoint[] | undefined, part: AutoPoint[], from: number, to: number, fallback: number, tol: number): AutoPoint[] {
  const old = sortedPoints(lane)
  const line = thinPoints(sortedPoints(part), tol)
  if (!line.length) return old
  const first = line[0], last = line[line.length - 1]
  const a = Math.max(0, from), b = Math.max(a, to)
  const out = old.filter((p) => p.beat < a - JUMP)
  const before = valueAt(old, a, fallback), after = valueAt(old, b, fallback)
  if (a > JUMP && (out.length || Math.abs(before - first.value) > tol)) out.push({ beat: a - JUMP, value: before })
  if (first.beat > a) out.push({ beat: a, value: first.value })
  out.push(...line)
  if (last.beat < b) out.push({ beat: b, value: last.value })
  const rest = old.filter((p) => p.beat > b + JUMP)
  if (rest.length || Math.abs(after - last.value) > tol) out.push({ beat: b + JUMP, value: after })
  return [...out, ...rest]
}
