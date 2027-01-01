// "Check the song" on the Mastering page (#428): finds the spots where something may be wrong and says where and how
// much. It never changes anything by itself: every spot carries a proposal (an edit step for just that spot) that the
// user can set and apply, or leave. Pure functions on Float32Arrays; runs in the audio worker.
import { kWeighting, truePeakTaps, type Coeffs } from './dsp'
import type { EditOp } from './edit'

export type SpotKind = 'tone' | 'bass' | 'phase' | 'level' | 'peak' | 'click'

export interface Spot {
  id: string
  kind: SpotKind
  start: number                 // seconds
  end: number
  level: 1 | 2                  // 1 = listen here, 2 = should be put right
  value: number                 // tone: dB too much; bass: dB lost in mono; phase: correlation; level: LU; peak: dBTP
  hz?: number                   // tone
  show?: [number, number]       // many moments in one entry: the one to show and to hear
  count?: number                // peaks and clicks: how many in this spot
  graph: { x: 'hz' | 'time'; here: number[]; usual?: number[]; from: number; to: number }
}

/** the setting of a spot's proposal: its range and the value to start with */
export interface Setting { min: number; max: number; step: number; value: number; unit: 'dB' | '%' }
const half = (v: number): number => Math.round(v * 2) / 2
export function setting(s: Spot): Setting | null {
  switch (s.kind) {
    case 'tone': return { min: -9, max: 0, step: 0.5, unit: 'dB', value: -Math.min(6, half(s.value * 0.7)) }
    case 'bass': return { min: 0, max: 100, step: 5, unit: '%', value: 0 }            // width of the bass that is left
    case 'phase': return { min: 0, max: 100, step: 5, unit: '%', value: 50 }          // width that is left
    case 'level': return { min: 0, max: 6, step: 0.5, unit: 'dB', value: Math.min(6, half(-s.value)) }
    case 'peak': return { min: -3, max: 0, step: 0.5, unit: 'dB', value: -1 }         // the highest peak allowed
    default: return null
  }
}
export function repair(s: Spot, v: number): EditOp {
  const at = { start: s.start, end: s.end }
  switch (s.kind) {
    case 'tone': return { type: 'eq', ...at, hz: s.hz ?? 1000, q: 1.8, db: v }
    case 'bass': return { type: 'width', ...at, below: 120, amount: v / 100 }
    case 'phase': return { type: 'width', ...at, below: null, amount: v / 100 }
    case 'level': return { type: 'gain', ...at, db: v, soft: 0.15 }
    case 'peak': return { type: 'peaks', ...at, ceilingDb: v }
    case 'click': return { type: 'declick', ...at }
  }
}

const db = (p: number): number => 10 * Math.log10(p + 1e-12)
const median = (v: ArrayLike<number>): number => { const s = Array.from(v).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0 }

/** parts of a list of seconds where `hit` holds for at least `min` seconds (holes of `gap` seconds are closed) */
function runs(n: number, hit: (i: number) => boolean, min: number, gap = 1): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let i = 0; i < n; i++) {
    if (!hit(i)) continue
    const last = out[out.length - 1]
    if (last && i - last[1] <= gap) last[1] = i + 1
    else out.push([i, i + 1])
  }
  return out.filter(([a, b]) => b - a >= min)
}

// ── the power spectrum per second in third-octave bands ─────────────────────────────────────────────────────

const N = 8192
const THIRDS = Array.from({ length: 28 }, (_, i) => 31.5 * 2 ** (i / 3))          // 31.5 Hz … 16 kHz

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1
    for (; j & b; b >>= 1) j ^= b
    j ^= b
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, h = len >> 1
    const c = new Float64Array(h), s = new Float64Array(h)
    for (let k = 0; k < h; k++) { c[k] = Math.cos(a * k); s[k] = Math.sin(a * k) }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
      const p = i + k, q = p + h, x = re[q] * c[k] - im[q] * s[k], y = re[q] * s[k] + im[q] * c[k]
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y
    }
  }
}

/** rows[second][band] in dB */
function thirds(L: Float32Array, R: Float32Array, sr: number): Float32Array[] {
  const secs = Math.floor(L.length / sr), win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
  const re = new Float64Array(N), im = new Float64Array(N), rows: Float32Array[] = []
  const edge = THIRDS.map((f) => [Math.max(1, Math.round((f * 2 ** (-1 / 6) * N) / sr)), Math.min(N / 2 - 1, Math.round((f * 2 ** (1 / 6) * N) / sr))])
  for (let t = 0; t < secs; t++) {
    const sum = new Float64Array(THIRDS.length)
    for (let k = 0; k < 4; k++) {
      const a = Math.min(L.length - N, Math.round((t + k / 4) * sr))
      if (a < 0) break
      for (let i = 0; i < N; i++) { re[i] = (L[a + i] + R[a + i]) * 0.5 * win[i]; im[i] = 0 }
      fft(re, im)
      for (let b = 0; b < edge.length; b++) {
        let e = 0
        for (let i = edge[b][0]; i <= Math.max(edge[b][0], edge[b][1]); i++) e += re[i] * re[i] + im[i] * im[i]
        sum[b] += e
      }
    }
    rows.push(Float32Array.from(sum, (v) => db(v / (N * N))))
  }
  return rows
}

/** how far each band stands out above its neighbours within an octave and a half */
function standsOut(row: ArrayLike<number>): Float32Array {
  const out = new Float32Array(row.length)
  for (let b = 0; b < row.length; b++) {
    let s = 0, c = 0
    for (let k = b - 5; k <= b + 5; k++) if (k >= 0 && k < row.length && Math.abs(k - b) > 1) { s += row[k]; c++ }
    out[b] = row[b] - s / c
  }
  return out
}

function toneSpots(L: Float32Array, R: Float32Array, sr: number): Spot[] {
  const rows = thirds(L, R, sr), n = rows.length
  if (n < 8) return []
  // 3 seconds together: a single note or a drum hit is not a problem of the sound
  const sm = rows.map((_, t) => Float32Array.from(THIRDS, (_f, b) => { let s = 0, c = 0; for (let k = Math.max(0, t - 1); k <= Math.min(n - 1, t + 1); k++) { s += 10 ** (rows[k][b] / 10); c++ } return db(s / c) }))
  const loud = sm.map((r) => db(r.reduce((a, v) => a + 10 ** (v / 10), 0))), gate = median(loud) - 15
  const out = sm.map(standsOut)
  const usual = THIRDS.map((_, b) => median(out.filter((_r, t) => loud[t] > gate).map((r) => r[b])))
  const typical = THIRDS.map((_, b) => median(sm.filter((_r, t) => loud[t] > gate).map((r) => r[b])))
  const found: Spot[] = []
  for (let b = 0; b < THIRDS.length; b++) {
    if (THIRDS[b] < 150 || THIRDS[b] > 11000) continue
    // clearly more than around it, more than usual in this song, and louder than this band usually is
    const over = (t: number): number => Math.min(out[t][b] - Math.max(0, usual[b]), sm[t][b] - typical[b])
    for (const [a, e] of runs(n, (t) => loud[t] > gate && over(t) > 6, 3)) {
      let v = 0
      for (let t = a; t < e; t++) v += over(t) / (e - a)
      const mean = THIRDS.map((_, k) => { let s = 0; for (let t = a; t < e; t++) s += sm[t][k] / (e - a); return s })
      found.push({ id: `tone-${b}-${a}`, kind: 'tone', start: a, end: e, level: v > 9 ? 2 : 1, value: v, hz: THIRDS[b],
        graph: { x: 'hz', here: mean, usual: typical, from: THIRDS[0], to: THIRDS[THIRDS.length - 1] } })
    }
  }
  // the same spot seen in neighbouring bands counts once; the strongest four are enough to work with
  found.sort((p, q) => q.value - p.value)
  const keep: Spot[] = []
  for (const s of found) if (!keep.some((k) => s.start < k.end && s.end > k.start && Math.abs(Math.log2(s.hz! / k.hz!)) < 0.8)) keep.push(s)
  return keep.slice(0, 4)
}

// ── bass in mono, phase above it ────────────────────────────────────────────────────────────────────────────

function stereoSpots(L: Float32Array, R: Float32Array, sr: number): Spot[] {
  const secs = Math.floor(L.length / sr)
  const co = new Float32Array(secs), cu = new Float32Array(secs), loss = new Float32Array(secs), lowDb = new Float32Array(secs), hiDb = new Float32Array(secs)
  const a = 1 - Math.exp((-2 * Math.PI * 120) / sr), h = 1 - Math.exp((-2 * Math.PI * 250) / sr)
  let l1 = 0, l2 = 0, r1 = 0, r2 = 0, p1 = 0, p2 = 0, q1 = 0, q2 = 0
  for (let t = 0; t < secs; t++) {
    let ll = 0, rr = 0, lr = 0, hl = 0, hr = 0, hx = 0
    for (let i = t * sr | 0, e = (t + 1) * sr | 0; i < e; i++) {
      l1 += a * (L[i] - l1); l2 += a * (l1 - l2); r1 += a * (R[i] - r1); r2 += a * (r1 - r2)
      ll += l2 * l2; rr += r2 * r2; lr += l2 * r2
      p1 += h * (L[i] - p1); q1 += h * (R[i] - q1)                       // above 250 Hz: two high passes, so the bass does not count
      p2 += h * (L[i] - p1 - p2); q2 += h * (R[i] - q1 - q2)
      const x = L[i] - p1 - p2, y = R[i] - q1 - q2
      hl += x * x; hr += y * y; hx += x * y
    }
    co[t] = lr / Math.sqrt(ll * rr + 1e-12); cu[t] = hx / Math.sqrt(hl * hr + 1e-12)
    loss[t] = db((ll + rr) / 2) - db((ll + rr + 2 * lr) / 4); lowDb[t] = db((ll + rr) / 2 / sr); hiDb[t] = db((hl + hr) / 2 / sr)
  }
  const out: Spot[] = [], top = (v: Float32Array): number => Array.from(v).sort((p, q) => q - p)[Math.floor(v.length * 0.1)] ?? -99
  const lowGate = Math.max(-50, top(lowDb) - 15), hiGate = Math.max(-50, top(hiDb) - 20)
  const mean = (v: Float32Array, [p, q]: [number, number]): number => { let s = 0; for (let i = p; i < q; i++) s += v[i]; return s / (q - p) }
  const pic = (v: Float32Array): Spot['graph'] => ({ x: 'time', here: Array.from(v), from: 0, to: secs })
  for (const r of runs(secs, (t) => lowDb[t] > lowGate && loss[t] > 1.5, 2, 2)) {
    const v = mean(loss, r)
    out.push({ id: `bass-${r[0]}`, kind: 'bass', start: r[0], end: r[1], level: v > 3 ? 2 : 1, value: v, graph: pic(co) })
  }
  for (const r of runs(secs, (t) => hiDb[t] > hiGate && cu[t] < -0.1, 2, 2)) {
    const v = mean(cu, r)
    out.push({ id: `phase-${r[0]}`, kind: 'phase', start: r[0], end: r[1], level: v < -0.3 ? 2 : 1, value: v, graph: pic(cu) })
  }
  return out
}

// ── loud parts that are quieter than the loudest one ────────────────────────────────────────────────────────

function biquad(x: Float32Array, c: Coeffs): Float32Array {
  const y = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) { const v = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v }
  return y
}

function levelSpots(L: Float32Array, R: Float32Array, sr: number): Spot[] {
  const [k1, k2] = kWeighting(sr), secs = Math.floor(L.length / sr), p = new Float64Array(secs)
  for (const ch of [L, R]) { const y = biquad(biquad(ch, k1), k2); for (let t = 0; t < secs; t++) for (let i = t * sr | 0, e = (t + 1) * sr | 0; i < e; i++) p[t] += (y[i] * y[i]) / sr }
  const st = Array.from(p, (_, t) => { let s = 0, c = 0; for (let k = Math.max(0, t - 1); k <= Math.min(secs - 1, t + 1); k++) { s += p[k]; c++ } return -0.691 + db(s / c) })
  if (secs < 30) return []
  const high = [...st].sort((a, b) => b - a)[Math.floor(secs * 0.1)]
  const parts = runs(secs, (t) => st[t] > high - 4.5, 12, 2).map(([a, b]) => { let s = 0; for (let t = a; t < b; t++) s += p[t]; return { a, b, l: -0.691 + db(s / (b - a)) } })
  const best = Math.max(...parts.map((x) => x.l))
  return parts.filter((x) => best - x.l >= 1.5).map((x): Spot => ({ id: `level-${x.a}`, kind: 'level', start: x.a, end: x.b, level: 1, value: x.l - best,
    graph: { x: 'time', here: st.map((v) => Math.max(-40, v)), from: 0, to: secs } }))
}

// ── peaks above 0 dB between the samples ────────────────────────────────────────────────────────────────────

/** the true peak of each block of 1024 samples (the larger of both channels) */
export function blockPeaks(ch: Float32Array[], from = 0, to = ch[0].length): Float32Array {
  const taps = truePeakTaps(), T = taps[0].length, B = 1024, out = new Float32Array(Math.ceil((to - from) / B))
  for (const x of ch) for (let b = 0; b < out.length; b++) {
    const a = from + b * B, e = Math.min(to, a + B)
    let m = 0
    for (let i = a; i < e; i++) { const v = Math.abs(x[i]); if (v > m) m = v }
    if (m > 0.5) for (let i = a; i < e; i++) {                     // the filters only where they can matter
      if (Math.abs(x[i]) < m * 0.6) continue
      for (const h of taps) { let v = 0; for (let k = 0; k < T; k++) v += h[k] * (x[i + (T >> 1) - k] ?? 0); v = Math.abs(v); if (v > m) m = v }
    }
    if (m > out[b]) out[b] = m
  }
  return out
}

function peakSpots(L: Float32Array, R: Float32Array, sr: number): Spot[] {
  const pk = blockPeaks([L, R]), s = 1024 / sr, out: Spot[] = []
  for (const [a, b] of runs(pk.length, (i) => pk[i] > 1.0, 1, Math.round(1 / s))) {
    let m = 0, c = 0
    for (let i = a; i < b; i++) { if (pk[i] > m) m = pk[i]; if (pk[i] > 1) c++ }
    const v = 20 * Math.log10(m)
    out.push({ id: `peak-${a}`, kind: 'peak', start: Math.max(0, a * s - 0.05), end: Math.min(L.length / sr, b * s + 0.05), level: v > 0.5 ? 2 : 1, value: v, count: c, graph: wavePic(L, sr, a * s + s / 2, 0.03) })
  }
  if (out.length <= 3) return out
  // everywhere: one entry for all of them, not a list of a hundred
  const max = out.reduce((p, q) => (q.value > p.value ? q : p))
  return [{ ...max, id: 'peak-all', show: [max.start, max.end], start: out[0].start, end: out[out.length - 1].end, count: out.reduce((n, x) => n + x.count!, 0) }]
}

function wavePic(x: Float32Array, sr: number, t: number, w: number): Spot['graph'] {
  const a = Math.max(0, Math.round((t - w / 2) * sr)), n = Math.round(w * sr)
  return { x: 'time', here: Array.from(x.subarray(a, a + n)), from: a / sr, to: (a + n) / sr }
}

// ── clicks ──────────────────────────────────────────────────────────────────────────────────────────────────

/** single clicks: a jump of a few samples that has nothing to do with the sound around it (a drum hit rings on) */
export function findClicks(x: Float32Array, sr: number, from = 2, to = x.length): number[] {
  const W = Math.round(sr * 0.004), G = Math.round(sr * 0.0006), out: number[] = []
  const d = (i: number): number => (i < 3 || i >= x.length ? 0 : Math.abs(x[i] - 3 * x[i - 1] + 3 * x[i - 2] - x[i - 3]))
  for (let a = Math.max(3, from); a < to; a += W) {
    let m = 0, at = 0
    for (let i = a, e = Math.min(to, a + W); i < e; i++) { const v = d(i); if (v > m) { m = v; at = i } }
    if (m < 0.1) continue
    let before = 0, after = 0
    for (let k = G; k < W; k++) { before = Math.max(before, d(at - k)); after = Math.max(after, d(at + k)) }
    if (m > 20 * Math.max(before, after, 1e-4) && (!out.length || at - out[out.length - 1] > W)) out.push(at)
  }
  return out
}

function clickSpots(L: Float32Array, R: Float32Array, sr: number): Spot[] {
  const at = [...findClicks(L, sr).map((i) => ({ i, x: L })), ...findClicks(R, sr).map((i) => ({ i, x: R }))].sort((a, b) => a.i - b.i)
  const out: Spot[] = []
  for (const { i, x } of at) {
    const t = i / sr, last = out[out.length - 1]
    if (last && t - last.end < 0.5) { if (t - last.end > -0.09) last.count!++; last.end = t + 0.1; continue }
    out.push({ id: `click-${i}`, kind: 'click', start: Math.max(0, t - 0.1), end: t + 0.1, level: 2, value: 1, count: 1, graph: wavePic(x, sr, t, 0.02) })
  }
  // many of them belong to the sound (vinyl crackle, glitch effects)
  return out.length > 12 ? [] : out
}

/** all spots of a song, in the order of time */
export function checkSong(ch: Float32Array[], sr: number): Spot[] {
  const L = ch[0], R = ch[1] ?? ch[0]
  return [...toneSpots(L, R, sr), ...stereoSpots(L, R, sr), ...levelSpots(L, R, sr), ...peakSpots(L, R, sr), ...clickSpots(L, R, sr)]
    .sort((a, b) => (a.show?.[0] ?? a.start) - (b.show?.[0] ?? b.start) || a.end - b.end)
}
