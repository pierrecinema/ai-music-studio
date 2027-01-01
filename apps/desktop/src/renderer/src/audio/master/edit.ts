// Editing the song on the Mastering page: cut, copy, paste, delete, crop, silence, fades, gain, normalise, DC offset
// and trimming silence. The original file is never changed: the page keeps a list of these steps and applies them to
// the decoded original (undo = drop the last step). Pure functions on Float32Arrays, so they can be tested.
import { analyze } from './dsp'
import { offloadAnalyze } from '../dsp/offload'
import { blockPeaks, findClicks } from './check'

export type FadeCurve = 'linear' | 'smooth' | 'log'

export type EditOp =
  | { type: 'delete'; start: number; end: number }                       // seconds; also "cut"
  | { type: 'crop'; start: number; end: number }                         // keep only this part
  | { type: 'paste'; at: number; clip: Float32Array[] }                  // insert audio at a position
  | { type: 'silence'; start: number; end: number }                      // make a part silent
  | { type: 'insertSilence'; at: number; seconds: number }
  | { type: 'fade'; start: number; end: number; dir: 'in' | 'out'; curve: FadeCurve }
  | { type: 'gain'; start: number; end: number; db: number; soft?: number }   // soft: seconds the change takes at both ends
  // proposals of "Check the song" (check.ts), each for one spot, with a short soft change at both ends
  | { type: 'eq'; start: number; end: number; hz: number; q: number; db: number }
  | { type: 'width'; start: number; end: number; below: number | null; amount: number }   // stereo width (0..1) below a frequency, or of everything
  | { type: 'peaks'; start: number; end: number; ceilingDb: number }
  | { type: 'declick'; start: number; end: number }
  | { type: 'normalize'; start: number; end: number; mode: 'peak' | 'lufs'; target: number }
  | { type: 'level'; start: number; end: number; amount: number }          // even out slow loudness differences (0..1)
  | { type: 'dc' }
  | { type: 'trim'; thresholdDb: number }                                  // remove silence at the start and the end

export const OP_LABEL = (op: EditOp): string => {
  const t = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`
  switch (op.type) {
    case 'delete': return `Cut ${t(op.start)}–${t(op.end)}`
    case 'crop': return `Crop to ${t(op.start)}–${t(op.end)}`
    case 'paste': return `Paste ${(op.clip[0].length / 48000).toFixed(2)} s at ${t(op.at)}`
    case 'silence': return `Silence ${t(op.start)}–${t(op.end)}`
    case 'insertSilence': return `Insert ${op.seconds.toFixed(2)} s silence at ${t(op.at)}`
    case 'fade': return `Fade ${op.dir} ${t(op.start)}–${t(op.end)} (${op.curve})`
    case 'gain': return `Gain ${op.db > 0 ? '+' : ''}${op.db} dB ${t(op.start)}–${t(op.end)}`
    case 'eq': return `EQ ${Math.round(op.hz)} Hz ${op.db} dB ${t(op.start)}–${t(op.end)}`
    case 'width': return `Width ${Math.round(op.amount * 100)} % ${t(op.start)}–${t(op.end)}`
    case 'peaks': return `Peaks to ${op.ceilingDb} dB ${t(op.start)}–${t(op.end)}`
    case 'declick': return `Remove clicks ${t(op.start)}–${t(op.end)}`
    case 'normalize': return `Normalise to ${op.target} ${op.mode === 'peak' ? 'dBFS' : 'LUFS'}`
    case 'level': return `Level out ${Math.round(op.amount * 100)} % ${t(op.start)}–${t(op.end)}`
    case 'dc': return 'Remove DC offset'
    case 'trim': return 'Trim silence at start and end'
  }
}

type Chans = Float32Array[]

const idx = (sec: number, sr: number, n: number): number => Math.max(0, Math.min(n, Math.round(sec * sr)))

function concat(parts: Chans[]): Chans {
  const chs = parts[0].length
  const len = parts.reduce((s, p) => s + p[0].length, 0)
  const out = Array.from({ length: chs }, () => new Float32Array(len))
  let o = 0
  for (const p of parts) { for (let c = 0; c < chs; c++) out[c].set(p[c] ?? p[0], o); o += p[0].length }
  return out
}

const slice = (ch: Chans, a: number, b: number): Chans => ch.map((x) => x.slice(a, b))

/** The fade shape for a position 0 … 1 (fade in; a fade out uses 1 − t). */
export function fadeShape(t: number, curve: FadeCurve): number {
  if (curve === 'linear') return t
  if (curve === 'smooth') return 0.5 - 0.5 * Math.cos(Math.PI * t)          // S-curve
  return t <= 0 ? 0 : Math.pow(10, (t - 1) * 3)                               // log: like a volume knob, −60 dB at the start
}

/** The gain curve (dB per 1 s block) that evens out slow loudness changes: a quiet start that grows louder, a break, a louder
 *  second half. Each second is measured, the loudness is smoothed over about 20 s (beats and short breaks do not move it) and every
 *  block is pulled toward the typical loudness of the song by `amount` (0..1). Silence keeps the gain of its neighbour; the
 *  gain is limited to +12 / −9 dB. Slow enough to be inaudible as a "compressor", the dynamics inside a section stay. */
export function levelGains(ch: Chans, sr: number, amount: number): Float32Array {
  const blk = Math.max(1, Math.round(sr)), n = ch[0].length, blocks = Math.max(1, Math.ceil(n / blk))
  const lvl = new Float32Array(blocks).fill(-120)
  for (let b = 0; b < blocks; b++) {
    const a = b * blk, e = Math.min(n, a + blk)
    let sum = 0
    for (const x of ch) for (let i = a; i < e; i++) sum += x[i] * x[i]
    lvl[b] = 10 * Math.log10(sum / Math.max(1, (e - a) * ch.length) + 1e-12)
  }
  const loud = Array.from(lvl).filter((v) => v > -55).sort((p, q) => p - q)
  const gains = new Float32Array(blocks)
  if (!loud.length) return gains
  const target = loud[Math.floor(loud.length * 0.7)]                      // a loud-ish typical section, not the peak
  // smoothed loudness: average (in power) of the blocks above the gate within ±10 s
  const W = 10
  const pw = Array.from(lvl, (v) => (v > -55 ? Math.pow(10, v / 10) : 0)), ok = Array.from(lvl, (v) => (v > -55 ? 1 : 0))
  const cp = new Float64Array(blocks + 1), co = new Float64Array(blocks + 1)
  for (let i = 0; i < blocks; i++) { cp[i + 1] = cp[i] + pw[i]; co[i + 1] = co[i] + ok[i] }
  let last = 0
  for (let b = 0; b < blocks; b++) {
    const a = Math.max(0, b - W), e = Math.min(blocks, b + W + 1)
    const cnt = co[e] - co[a]
    if (cnt >= 3) last = Math.max(-9, Math.min(12, (target - 10 * Math.log10((cp[e] - cp[a]) / cnt)) * amount))
    gains[b] = last
  }
  // one more smoothing pass so the gain never steps
  const sm = new Float32Array(blocks)
  for (let b = 0; b < blocks; b++) { let t = 0, c = 0; for (let k = Math.max(0, b - 5); k <= Math.min(blocks - 1, b + 5); k++) { t += gains[k]; c++ } sm[b] = t / c }
  return sm
}

/** 0..1: how much of a change is heard at sample i of a spot; no soft change where the song itself begins or ends */
const share = (i: number, a: number, b: number, n: number, r: number): number =>
  (r ? Math.min(a === 0 ? 1 : Math.min(1, (i - a) / r), b === n ? 1 : Math.min(1, (b - 1 - i) / r)) : 1)

/** low pass forwards and backwards: no shift in time, so it can be taken away from the signal */
function lowBoth(x: Float32Array, hz: number, sr: number): Float32Array {
  const w = (2 * Math.PI * hz) / sr, al = Math.sin(w) / Math.SQRT2, cs = Math.cos(w), a0 = 1 + al
  const k = [(1 - cs) / 2 / a0, (1 - cs) / a0, (1 - cs) / 2 / a0, (-2 * cs) / a0, (1 - al) / a0]
  const y = Float32Array.from(x), n = y.length
  for (const back of [false, true]) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    for (let j = 0; j < n; j++) { const i = back ? n - 1 - j : j, v = y[i], o = k[0] * v + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o }
  }
  return y
}

/** writes new samples into from..to (a click) so that they continue the sound around them: the values that fit best to a
 *  linear prediction learned from the samples before and after */
export function fillGap(x: Float32Array, from: number, to: number): void {
  const P = 32, M = 800
  const s = Math.max(0, from - M), e = Math.min(x.length, to + 1 + M), n = e - s, g0 = from - s, g1 = to - s, g = g1 - g0 + 1
  if (g0 < P + 1 || g1 > n - P - 2) return
  const y = Float64Array.from(x.subarray(s, e))
  for (let i = g0; i <= g1; i++) y[i] = y[g0 - 1] + ((y[g1 + 1] - y[g0 - 1]) * (i - g0 + 1)) / (g + 1)
  const ac = new Float64Array(P + 1)
  for (let k = 0; k <= P; k++) for (let i = k; i < n; i++) ac[k] += y[i] * y[i - k]
  ac[0] = ac[0] * 1.00001 + 1e-9
  const c = new Float64Array(P + 1); c[0] = 1                       // Levinson-Durbin
  let err = ac[0]
  for (let i = 1; i <= P; i++) {
    let r = ac[i]
    for (let j = 1; j < i; j++) r += c[j] * ac[i - j]
    const k = -r / err, old = Float64Array.from(c)
    for (let j = 1; j < i; j++) c[j] = old[j] + k * old[i - j]
    c[i] = k; err *= 1 - k * k
  }
  // least squares: the prediction error of every sample that touches the gap is as small as possible
  const m = Array.from({ length: g }, () => new Float64Array(g + 1))
  for (let i = g0; i <= g1 + P; i++) {
    let known = 0
    const row = new Float64Array(g)
    for (let k = 0; k <= P; k++) { const j = i - k; if (j >= g0 && j <= g1) row[j - g0] = c[k]; else known += c[k] * y[j] }
    for (let p = 0; p < g; p++) if (row[p]) { for (let q = 0; q < g; q++) m[p][q] += row[p] * row[q]; m[p][g] -= row[p] * known }
  }
  for (let p = 0; p < g; p++) {
    let top = p
    for (let q = p + 1; q < g; q++) if (Math.abs(m[q][p]) > Math.abs(m[top][p])) top = q
    ;[m[p], m[top]] = [m[top], m[p]]
    if (Math.abs(m[p][p]) < 1e-12) return
    for (let q = p + 1; q < g; q++) { const f = m[q][p] / m[p][p]; if (f) for (let k = p; k <= g; k++) m[q][k] -= f * m[p][k] }
  }
  for (let p = g - 1; p >= 0; p--) { let v = m[p][g]; for (let q = p + 1; q < g; q++) v -= m[p][q] * m[q][g]; m[p][g] = v / m[p][p] }
  for (let p = 0; p < g; p++) x[from + p] = m[p][g]
}

/** One step applied to the audio; returns new arrays (the input is not changed).
 *
 *  Asynchronous because normalising to a loudness has to measure the whole file first, and that measurement costs
 *  about 1.7 s for a five minute song: done here on the interface thread it froze the window on every apply. */
export async function applyOp(ch: Chans, sr: number, op: EditOp): Promise<Chans> {
  const n = ch[0].length
  switch (op.type) {
    case 'delete': {
      const a = idx(op.start, sr, n), b = idx(op.end, sr, n)
      return b > a ? concat([slice(ch, 0, a), slice(ch, b, n)]) : ch.map((x) => x.slice())
    }
    case 'crop': {
      const a = idx(op.start, sr, n), b = idx(op.end, sr, n)
      return b > a ? slice(ch, a, b) : ch.map((x) => x.slice())
    }
    case 'paste': {
      const a = idx(op.at, sr, n)
      return concat([slice(ch, 0, a), op.clip, slice(ch, a, n)])
    }
    case 'insertSilence': {
      const a = idx(op.at, sr, n), len = Math.max(0, Math.round(op.seconds * sr))
      return concat([slice(ch, 0, a), ch.map(() => new Float32Array(len)), slice(ch, a, n)])
    }
    case 'trim': {
      const thr = Math.pow(10, op.thresholdDb / 20)
      let a = 0, b = n
      const loud = (i: number): boolean => ch.some((x) => Math.abs(x[i]) > thr)
      while (a < n && !loud(a)) a++
      while (b > a && !loud(b - 1)) b--
      // keep a few milliseconds so the first transient is not clipped
      a = Math.max(0, a - Math.round(sr * 0.005)); b = Math.min(n, b + Math.round(sr * 0.05))
      return slice(ch, a, b)
    }
    default: {
      const out = ch.map((x) => x.slice())
      if (op.type === 'dc') {
        for (const x of out) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= Math.max(1, x.length); for (let i = 0; i < x.length; i++) x[i] -= m }
        return out
      }
      const a = idx(op.start, sr, n), b = idx(op.end, sr, n)
      if (b <= a) return out
      if (op.type === 'silence') { for (const x of out) x.fill(0, a, b); return out }
      if (op.type === 'gain') {
        const g = Math.pow(10, op.db / 20)
        const r = Math.round((op.soft ?? 0) * sr)
        for (const x of out) for (let i = a; i < b; i++) x[i] *= 1 + (g - 1) * share(i, a, b, n, r)
        return out
      }
      if (op.type === 'eq') {
        // a bell filter, run a little before the spot so that it has settled, and mixed in over 60 ms
        const w = (2 * Math.PI * Math.min(op.hz, sr * 0.45)) / sr, A = Math.pow(10, op.db / 40), al = Math.sin(w) / (2 * op.q), c = -2 * Math.cos(w), a0 = 1 + al / A
        const k = [(1 + al * A) / a0, c / a0, (1 - al * A) / a0, c / a0, (1 - al / A) / a0], r = Math.round(0.06 * sr)
        for (const x of out) {
          let x1 = 0, x2 = 0, y1 = 0, y2 = 0
          for (let i = Math.max(0, a - r); i < b; i++) {
            const v = x[i], y = k[0] * v + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2
            x2 = x1; x1 = v; y2 = y1; y1 = y
            if (i >= a) x[i] = v + (y - v) * share(i, a, b, n, r)
          }
        }
        return out
      }
      if (op.type === 'width') {
        if (out.length < 2) return out
        const [L, R] = out, r = Math.round(0.06 * sr), side = new Float32Array(b - a)
        for (let i = a; i < b; i++) side[i - a] = (L[i] - R[i]) * 0.5
        const part = op.below == null ? side : lowBoth(side, op.below, sr)       // the part of the side signal that is turned down
        for (let i = a; i < b; i++) { const d = part[i - a] * (1 - op.amount) * share(i, a, b, n, r); L[i] -= d; R[i] += d }
        return out
      }
      if (op.type === 'peaks') {
        // only the moments above the ceiling are turned down, over about 60 ms
        const pk = blockPeaks(out, a, b), lim = Math.pow(10, op.ceilingDb / 20)
        const need = Array.from(pk, (v) => (v > lim ? lim / v : 1))
        const low = need.map((_, i) => Math.min(...need.slice(Math.max(0, i - 2), i + 3)))
        const sm = low.map((_, i) => (low[Math.max(0, i - 1)] + low[i] * 2 + low[Math.min(low.length - 1, i + 1)]) / 4)
        for (const x of out) for (let i = a; i < b; i++) {
          const pos = (i - a) / 1024 - 0.5, j = Math.max(0, Math.min(sm.length - 1, Math.floor(pos))), f = Math.max(0, Math.min(1, pos - j))
          x[i] *= sm[j] + (sm[Math.min(sm.length - 1, j + 1)] - sm[j]) * f
        }
        return out
      }
      if (op.type === 'declick') {
        for (const x of out) for (const at of findClicks(x, sr, a, b)) fillGap(x, at - Math.round(sr * 0.0003), at + Math.round(sr * 0.0005))
        return out
      }
      if (op.type === 'level') {
        const part = out.map((x) => x.subarray(a, b))
        const g = levelGains(part, sr, Math.max(0, Math.min(1, op.amount)))
        const blk = Math.max(1, Math.round(sr))
        for (const x of part) for (let i = 0; i < x.length; i++) {
          const pos = (i - blk / 2) / blk, k = Math.max(0, Math.min(g.length - 1, Math.floor(pos))), f = Math.max(0, Math.min(1, pos - k))
          x[i] *= Math.pow(10, (g[k] + (g[Math.min(g.length - 1, k + 1)] - g[k]) * f) / 20)           // linear between block centres
        }
        return out
      }
      if (op.type === 'fade') {
        const len = b - a
        for (const x of out) for (let i = a; i < b; i++) {
          const t = (i - a) / Math.max(1, len - 1)
          x[i] *= fadeShape(op.dir === 'in' ? t : 1 - t, op.curve)
        }
        return out
      }
      // normalise the part (or the whole song) to a peak or a loudness
      const part = out.map((x) => x.subarray(a, b))
      let g = 1
      if (op.mode === 'peak') {
        let pk = 0
        for (const x of part) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > pk) pk = v }
        if (pk > 0) g = Math.pow(10, op.target / 20) / pk
      } else {
        const l = (await offloadAnalyze(part.length > 1 ? part : [part[0], part[0]], sr)).integrated
        if (Number.isFinite(l)) g = Math.pow(10, (op.target - l) / 20)
      }
      for (const x of part) for (let i = 0; i < x.length; i++) x[i] *= g
      return out
    }
  }
}

/** All steps in order, on a copy of the original. */
export async function applyEdits(original: Chans, sr: number, ops: EditOp[]): Promise<Chans> {
  let ch = original
  for (const op of ops) ch = await applyOp(ch, sr, op)
  return ch === original ? original.map((x) => x.slice()) : ch
}

/** The audio of a part (for copy / cut). */
export function copyPart(ch: Chans, sr: number, start: number, end: number): Chans {
  const n = ch[0].length
  return slice(ch, idx(start, sr, n), idx(end, sr, n))
}
