// Mastering DSP: loudness measurement (ITU-R BS.1770-4 / EBU R128), true peak, and the processors of the
// mastering chain (compressor, multiband compressor, stereo / mono bass, true-peak limiter).
//
// Every processor is a "core" class that works on plain Float32Arrays. The same classes run
//  - live in an AudioWorklet while a song plays (worklets.ts builds the worklet code from their source text), and
//  - in the offline render for the export and the analysis,
// so what is heard is exactly what is written to the file. For that the classes must stay self-contained:
// no imports, no helpers outside the class, no class fields (only assignments in the constructor); everything
// they need (filter coefficients, interpolation taps) comes in through the options object.

/** Biquad coefficients [b0, b1, b2, a1, a2] (a0 = 1). */
export type Coeffs = [number, number, number, number, number]

/** The two K-weighting filters of BS.1770 for any sample rate (formulas as in libebur128). */
export function kWeighting(sr: number): [Coeffs, Coeffs] {
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196
  let K = Math.tan(Math.PI * f0 / sr)
  const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416)
  let a0 = 1 + K / Q + K * K
  const shelf: Coeffs = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0,
    2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
  f0 = 38.13547087602444; Q = 0.5003270373238773
  K = Math.tan(Math.PI * f0 / sr)
  a0 = 1 + K / Q + K * K
  const hp: Coeffs = [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
  return [shelf, hp]
}

/** 4x oversampling for the true peak: the three in-between phases, 12 taps each (windowed sinc). */
export function truePeakTaps(): number[][] {
  const taps = 12, phases = 4
  const out: number[][] = []
  for (let p = 1; p < phases; p++) {
    const row: number[] = []
    let sum = 0
    for (let t = 0; t < taps; t++) {
      const x = t - (taps / 2 - 1) - p / phases               // distance from the in-between point, in samples
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)
      const w = 0.5 + 0.5 * Math.cos(Math.PI * x / (taps / 2))  // Hann window over the 12 taps
      row.push(sinc * w); sum += sinc * w
    }
    out.push(row.map((v) => v / sum))                          // unity gain at low frequencies
  }
  return out
}

/** Linkwitz-Riley 4 crossover (two Butterworth biquads in a row) at f: [low, high] coefficients. */
export function crossover(sr: number, f: number): { low: Coeffs; high: Coeffs } {
  const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr
  const cs = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2)
  const a0 = 1 + al
  return {
    low: [(1 - cs) / 2 / a0, (1 - cs) / a0, (1 - cs) / 2 / a0, -2 * cs / a0, (1 - al) / a0],
    high: [(1 + cs) / 2 / a0, -(1 + cs) / a0, (1 + cs) / 2 / a0, -2 * cs / a0, (1 - al) / a0],
  }
}

// ── loudness meter ──────────────────────────────────────────────────────────────────────────────────────────────

export interface MeterReport {
  t: number              // seconds since the start
  momentary: number      // LUFS, 400 ms
  shortTerm: number      // LUFS, 3 s
  integrated: number     // LUFS, gated, since the start
  peak: number           // dBFS, sample peak of the last 100 ms
  truePeak: number       // dBTP, of the last 100 ms
  truePeakMax: number    // dBTP since the start
  rms: number            // dBFS, 300 ms
  correlation: number    // -1 … +1, 300 ms
  clips: number          // samples at or above 0 dBFS since the start
}

/** Measures loudness, peaks, RMS and stereo correlation of a stream; reports every 100 ms. */
export class MeterCore {
  constructor(opts: { sr: number; k: number[][]; tp: number[][]; lazyIntegrated?: number; raw?: boolean }) {
    this.sr = opts.sr
    this.raw = !!opts.raw                           // raw: tick() only records the sums of each 100 ms (see scanSegment); the gating happens elsewhere
    this.rawTicks = []
    this.lazy = opts.lazyIntegrated ?? 1             // integrated loudness is recomputed every n-th report (see integratedLufs)
    this.k = opts.k
    this.tp = opts.tp
    this.hop = Math.round(opts.sr / 10)
    this.reset()
  }

  reset(): void {
    this.z = [[0, 0, 0, 0], [0, 0, 0, 0]]          // K-filter state per channel: shelf x1 x2 y1 y2 ... (see below)
    this.z2 = [[0, 0, 0, 0], [0, 0, 0, 0]]
    this.hist = [new Float32Array(24), new Float32Array(24)]  // last 12 samples per channel (written twice, so a window never wraps), for the true peak
    this.hpos = 0
    this.acc = 0; this.n = 0
    this.sq = 0; this.ll = 0; this.rr = 0; this.lr = 0
    this.pk = 0; this.tpk = 0
    this.sub = []                                     // K-weighted power of each 100 ms
    this.rmsSub = []; this.llSub = []; this.rrSub = []; this.lrSub = []
    this.blocks = []                                  // power of every 400 ms block (100 ms apart), for the gate
    this.tpMax = 0; this.clips = 0; this.ticks = 0; this.lastInt = undefined
  }

  /** Feeds a block (1 or 2 channels); returns the reports finished in it. */
  process(ch: Float32Array[], frames: number): MeterReport[] {
    const out: MeterReport[] = []
    const two = ch.length > 1
    const L = ch[0], R = two ? ch[1] : ch[0]
    const k0 = this.k[0], k1 = this.k[1], taps = this.tp
    for (let i = 0; i < frames; i++) {
      let e = 0
      for (let c = 0; c < 2; c++) {
        const x = c === 0 ? L[i] : R[i]
        // K-weighting: two biquads (direct form I)
        const s = this.z[c], s2 = this.z2[c]
        const y1 = k0[0] * x + k0[1] * s[0] + k0[2] * s[1] - k0[3] * s[2] - k0[4] * s[3]
        s[1] = s[0]; s[0] = x; s[3] = s[2]; s[2] = y1
        const y2 = k1[0] * y1 + k1[1] * s2[0] + k1[2] * s2[1] - k1[3] * s2[2] - k1[4] * s2[3]
        s2[1] = s2[0]; s2[0] = y1; s2[3] = s2[2]; s2[2] = y2
        if (c === 1 && !two) break                    // mono: counted once below as both channels
        e += y2 * y2
        // peaks
        const a = Math.abs(x)
        if (a > this.pk) this.pk = a
        if (a >= 0.99999) this.clips++
        const h = this.hist[c]
        const hp = this.hpos
        h[hp] = x; h[hp + 12] = x
        let tpv = a
        for (let p = 0; p < 3; p++) {
          const row = taps[p]
          let v = 0
          for (let t = 0; t < 12; t++) v += row[t] * h[hp + 1 + t]
          const av = Math.abs(v)
          if (av > tpv) tpv = av
        }
        if (tpv > this.tpk) this.tpk = tpv
      }
      if (!two) e *= 2
      this.hpos = (this.hpos + 1) % 12
      const l = L[i], r = R[i]
      this.acc += e
      this.sq += (l * l + r * r) / 2
      this.ll += l * l; this.rr += r * r; this.lr += l * r
      this.n++
      if (this.n >= this.hop) out.push(this.tick())
    }
    return out
  }

  /** Integrated loudness of everything so far: absolute gate -70 LUFS, then relative gate 10 LU below the mean of what passed. */
  integratedLufs(): number {
    const lufs = (p: number): number => (p > 0 ? -0.691 + 10 * Math.log10(p) : -Infinity)
    let s1 = 0, n1 = 0
    for (const b of this.blocks) if (lufs(b) > -70) { s1 += b; n1++ }
    if (!n1) return -Infinity
    const gate = lufs(s1 / n1) - 10
    let s2 = 0, n2 = 0
    for (const b of this.blocks) if (lufs(b) > -70 && lufs(b) > gate) { s2 += b; n2++ }
    return n2 ? lufs(s2 / n2) : -Infinity
  }

  tick(): MeterReport {
    const n = this.n
    const sub = this.acc / n, rms = this.sq / n, l0 = this.ll, r0 = this.rr, x0 = this.lr
    this.acc = 0; this.sq = 0; this.ll = 0; this.rr = 0; this.lr = 0; this.n = 0
    if (this.raw) { this.rawTicks.push(sub, rms, l0, r0, x0, this.tpk); this.pk = 0; this.tpk = 0; return null as unknown as MeterReport }
    return this.commit(sub, rms, l0, r0, x0)
  }

  /** One finished 100 ms: K-weighted power, mean square, and the sums for the correlation; does the gating and builds the report. */
  commit(sub: number, rms: number, l0: number, r0: number, x0: number): MeterReport {
    this.sub.push(sub); this.rmsSub.push(rms)
    this.llSub.push(l0); this.rrSub.push(r0); this.lrSub.push(x0)
    if (this.sub.length > 30) this.sub.shift()
    if (this.rmsSub.length > 3) { this.rmsSub.shift(); this.llSub.shift(); this.rrSub.shift(); this.lrSub.shift() }
    this.ticks++
    const mean = (a: number[], k: number): number => {
      const s = a.slice(-k)
      let v = 0
      for (const x of s) v += x
      return v / Math.max(1, s.length)
    }
    const lufs = (p: number): number => (p > 0 ? -0.691 + 10 * Math.log10(p) : -Infinity)
    const mPow = mean(this.sub, 4)
    if (this.sub.length >= 4) this.blocks.push(mPow)
    // Going through every block each 100 ms is quadratic: a 2 hour song has 72000 blocks, which cost minutes. A long song
    // recomputes it every n-th report only (the analyzer asks for the exact end value with integratedLufs()).
    const integrated = this.lazy > 1 && this.ticks % this.lazy !== 0 && this.lastInt !== undefined ? this.lastInt : (this.lastInt = this.integratedLufs())
    let ll = 0, rr = 0, lr = 0
    for (let j = 0; j < this.llSub.length; j++) { ll += this.llSub[j]; rr += this.rrSub[j]; lr += this.lrSub[j] }
    const db = (v: number): number => (v > 0 ? 20 * Math.log10(v) : -Infinity)
    if (this.tpk > this.tpMax) this.tpMax = this.tpk
    const rep: MeterReport = {
      t: this.ticks / 10,
      momentary: lufs(mPow),
      shortTerm: lufs(mean(this.sub, 30)),
      integrated,
      peak: db(this.pk),
      truePeak: db(this.tpk),
      truePeakMax: db(this.tpMax),
      rms: db(Math.sqrt(mean(this.rmsSub, 3))),
      correlation: ll > 1e-12 && rr > 1e-12 ? lr / Math.sqrt(ll * rr) : 1,
      clips: this.clips,
    }
    this.pk = 0; this.tpk = 0
    return rep
  }
}

// ── processors ──────────────────────────────────────────────────────────────────────────────────────────────────

/** True-peak brickwall limiter with look-ahead: the output never goes above the ceiling (also between samples). */
export class LimiterCore {
  constructor(opts: { sr: number; channels: number; tp: number[][]; lookaheadMs?: number }) {
    this.sr = opts.sr
    this.chs = opts.channels
    this.tp = opts.tp
    this.L = Math.max(1, Math.round(opts.sr * (opts.lookaheadMs ?? 5) / 1000))
    this.D = 6                                       // the in-between peaks need 6 samples ahead
    this.size = 1
    while (this.size < this.L * 2 + 32) this.size *= 2
    this.mask = this.size - 1
    this.buf = []
    for (let c = 0; c < this.chs; c++) this.buf.push(new Float32Array(this.size))
    this.gq = new Float32Array(this.size)           // the gain each sample needs
    this.dqIdx = new Int32Array(this.size); this.dqVal = new Float32Array(this.size)
    this.dqHead = 0; this.dqTail = 0
    this.st = new Float64Array(this.size).fill(1)  // smoothed gain, per sample (1 before the start: no fade-in)
    this.sum = this.L + 1
    this.state = 1
    this.n = 0
    this.reduction = 1
    this.gc = 1                                       // the gain in use: follows `gain` smoothly (about 8 ms), a step would click
    this.gk = 1 - Math.exp(-1 / (0.008 * opts.sr))
    this.set({ gainDb: 0, ceilingDb: -1, releaseMs: 120 })
  }

  set(p: { gainDb?: number; ceilingDb?: number; releaseMs?: number }): void {
    if (p.gainDb !== undefined) { this.gain = Math.pow(10, p.gainDb / 20); if (this.n === 0) this.gc = this.gain }   // before the first sample: no ramp
    if (p.ceilingDb !== undefined) this.ceil = Math.pow(10, p.ceilingDb / 20) * 0.9995
    if (p.releaseMs !== undefined) this.rel = Math.exp(-1 / (Math.max(1, p.releaseMs) * this.sr / 1000))
  }

  /** Samples of delay between input and output. */
  latency(): number { return this.D + this.L }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const L = this.L, D = this.D, m = this.mask, taps = this.tp
    let minG = 1
    for (let i = 0; i < frames; i++) {
      const n = this.n
      this.gc += (this.gain - this.gc) * this.gk
      for (let c = 0; c < this.chs; c++) this.buf[c][n & m] = (inp[c] ? inp[c][i] : inp[0][i]) * this.gc
      // the peak of sample k = n - D: the sample itself and the three points after it (4x oversampled)
      const k = n - D
      let pk = 0
      for (let c = 0; c < this.chs; c++) {
        const b = this.buf[c]
        const a = Math.abs(b[k & m])
        if (a > pk) pk = a
        for (let p = 0; p < 3; p++) {
          const row = taps[p]
          let v = 0
          for (let t = 0; t < 12; t++) v += row[t] * b[(k - 5 + t) & m]
          const av = Math.abs(v)
          if (av > pk) pk = av
        }
      }
      const g = pk > this.ceil ? this.ceil / pk : 1
      // sliding minimum over the gains of k-L … k
      while (this.dqTail > this.dqHead && this.dqVal[(this.dqTail - 1) & m] >= g) this.dqTail--
      this.dqIdx[this.dqTail & m] = k; this.dqVal[this.dqTail & m] = g; this.dqTail++
      while (this.dqIdx[this.dqHead & m] < k - L) this.dqHead++
      const env = this.dqVal[this.dqHead & m]       // = the lowest gain needed in s … s+L, with s = k - L
      // down at once, up with the release time
      this.state = env < this.state ? env : env + (this.state - env) * this.rel
      const s = k - L
      this.sum += this.state
      this.st[s & m] = this.state
      this.sum -= this.st[(s - L - 1) & m]
      const gain = this.sum / (L + 1)               // average over s-L … s: never above what sample s needs
      for (let c = 0; c < this.chs; c++) {
        let y = s >= 0 ? this.buf[c][s & m] * gain : 0
        if (y > this.ceil) y = this.ceil; else if (y < -this.ceil) y = -this.ceil
        out[c][i] = y
      }
      if (gain < minG) minG = gain
      this.n = n + 1
      if ((this.n & 8191) === 0) {                  // re-add now and then, against rounding drift
        let t = 0
        for (let j = 0; j <= L; j++) t += this.st[(s - j) & m]
        this.sum = t
      }
    }
    if (minG < this.reduction) this.reduction = minG      // the strongest since it was last read (reset by the reader)
  }
}

/** Feed-forward compressor (peak / RMS detector, soft knee, attack, release, make-up), linked stereo. */
export class CompressorCore {
  constructor(opts: { sr: number; channels: number }) {
    this.sr = opts.sr
    this.chs = opts.channels
    this.env = 0
    this.gr = 0
    this.reduction = 0
    this.mc = 1                                       // the make-up gain in use: follows `makeup` smoothly (about 10 ms)
    this.mk = 1 - Math.exp(-1 / (0.01 * opts.sr))
    this.started = false
    this.set({ thresholdDb: -18, ratio: 2, attackMs: 20, releaseMs: 200, kneeDb: 6, makeupDb: 0 })
  }

  set(p: { thresholdDb?: number; ratio?: number; attackMs?: number; releaseMs?: number; kneeDb?: number; makeupDb?: number }): void {
    if (p.thresholdDb !== undefined) this.th = p.thresholdDb
    if (p.ratio !== undefined) this.ratio = Math.max(1, p.ratio)
    if (p.attackMs !== undefined) this.att = Math.exp(-1 / (Math.max(0.05, p.attackMs) * this.sr / 1000))
    if (p.releaseMs !== undefined) this.relc = Math.exp(-1 / (Math.max(1, p.releaseMs) * this.sr / 1000))
    if (p.kneeDb !== undefined) this.knee = Math.max(0, p.kneeDb)
    if (p.makeupDb !== undefined) { this.makeup = Math.pow(10, p.makeupDb / 20); if (!this.started) this.mc = this.makeup }
  }

  /** Gain reduction in dB for an input level in dB (soft knee). */
  curve(x: number): number {
    const t = this.th, k = this.knee, r = this.ratio
    if (2 * (x - t) < -k) return 0
    if (k > 0 && 2 * Math.abs(x - t) <= k) { const d = x - t + k / 2; return (1 / r - 1) * d * d / (2 * k) }
    return (1 / r - 1) * (x - t)
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    let most = 0
    this.started = true
    for (let i = 0; i < frames; i++) {
      this.mc += (this.makeup - this.mc) * this.mk
      let a = 0
      for (let c = 0; c < this.chs; c++) { const v = Math.abs(inp[c] ? inp[c][i] : inp[0][i]); if (v > a) a = v }
      const x = a > 1e-9 ? 20 * Math.log10(a) : -180
      const want = -this.curve(x)                   // dB of reduction wanted (positive)
      this.gr = want > this.gr ? want + (this.gr - want) * this.att : want + (this.gr - want) * this.relc
      const g = Math.pow(10, -this.gr / 20) * this.mc
      for (let c = 0; c < this.chs; c++) out[c][i] = (inp[c] ? inp[c][i] : inp[0][i]) * g
      if (this.gr > most) most = this.gr
    }
    if (most > this.reduction) this.reduction = most      // the strongest since it was last read (reset by the reader)
  }
}

/** Biquad helper for the cores below (direct form I, one state per channel and stage). */
export class BiquadBank {
  constructor(coeffs: number[], channels: number) {
    this.c = coeffs
    this.s = []
    for (let i = 0; i < channels; i++) this.s.push([0, 0, 0, 0])
  }

  run(x: number, ch: number): number {
    const c = this.c, s = this.s[ch]
    const y = c[0] * x + c[1] * s[0] + c[2] * s[1] - c[3] * s[2] - c[4] * s[3]
    s[1] = s[0]; s[0] = x; s[3] = s[2]; s[2] = y
    return y
  }
}

/** Three-band compressor: Linkwitz-Riley crossovers, a compressor and a level per band, summed again. */
export class MultibandCore {
  constructor(opts: { sr: number; channels: number; Comp: typeof CompressorCore; Bank: typeof BiquadBank; xo: number[][][] }) {
    this.chs = opts.channels
    this.sr = opts.sr
    this.Bank = opts.Bank
    this.bands = [0, 1, 2].map(() => new opts.Comp({ sr: opts.sr, channels: opts.channels }))
    this.level = [1, 1, 1]
    this.lc = [1, 1, 1]                               // the band levels in use: follow `level` smoothly
    this.started = false
    this.setXo(opts.xo)
    this.tmp = [0, 1, 2].map(() => Array.from({ length: opts.channels }, () => new Float32Array(128)))
    this.reductions = [0, 0, 0]
    this.reduction = 0
  }

  /** xo: [[low1, high1], [low2, high2]] coefficients of the two crossovers (from crossover()). */
  setXo(xo: number[][][]): void {
    const B = this.Bank, ch = this.chs
    if (this.f) {
      // the same filters get the new coefficients and keep their memory: new filter objects would start from zero and
      // click, and this runs on every change in the chain, whichever knob was turned
      const to = (banks: Array<{ c: number[] }>, c: number[]): void => { for (const b of banks) b.c = c }
      to(this.f.l1, xo[0][0]); to(this.f.h1, xo[0][1]); to(this.f.l2, xo[1][0]); to(this.f.h2, xo[1][1]); to(this.f.apL, xo[1][0]); to(this.f.apH, xo[1][1])
      return
    }
    // band 1: low of xo1 (twice = LR4); rest: high of xo1, then split by xo2. The low band also runs through an
    // all-pass of xo2 (low2 + high2) so the three bands sum flat.
    this.f = {
      l1: [new B(xo[0][0], ch), new B(xo[0][0], ch)], h1: [new B(xo[0][1], ch), new B(xo[0][1], ch)],
      l2: [new B(xo[1][0], ch), new B(xo[1][0], ch)], h2: [new B(xo[1][1], ch), new B(xo[1][1], ch)],
      apL: [new B(xo[1][0], ch), new B(xo[1][0], ch)], apH: [new B(xo[1][1], ch), new B(xo[1][1], ch)],
    }
  }

  set(band: number, p: Record<string, number>): void {
    if (p.levelDb !== undefined) { this.level[band] = Math.pow(10, p.levelDb / 20); if (!this.started) this.lc[band] = this.level[band] }
    this.bands[band].set(p)
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    if (this.tmp[0][0].length < frames) this.tmp = [0, 1, 2].map(() => Array.from({ length: this.chs }, () => new Float32Array(frames)))
    const f = this.f
    for (let c = 0; c < this.chs; c++) {
      const x = inp[c] ?? inp[0]
      for (let i = 0; i < frames; i++) {
        const v = x[i]
        let low = f.l1[1].run(f.l1[0].run(v, c), c)
        low = f.apL[1].run(f.apL[0].run(low, c), c) + f.apH[1].run(f.apH[0].run(low, c), c)
        const rest = f.h1[1].run(f.h1[0].run(v, c), c)
        this.tmp[0][c][i] = low
        this.tmp[1][c][i] = f.l2[1].run(f.l2[0].run(rest, c), c)
        this.tmp[2][c][i] = f.h2[1].run(f.h2[0].run(rest, c), c)
      }
    }
    for (let b = 0; b < 3; b++) {
      this.bands[b].process(this.tmp[b], this.tmp[b], frames)
      this.reductions[b] = this.bands[b].reduction        // each band keeps its strongest until it is read
    }
    this.reduction = Math.max(this.reductions[0], this.reductions[1], this.reductions[2])
    this.started = true
    const a = 1 - Math.exp(-frames / (0.01 * this.sr))
    const l0 = [this.lc[0], this.lc[1], this.lc[2]]
    for (let b = 0; b < 3; b++) this.lc[b] += (this.level[b] - this.lc[b]) * a
    const d = [this.lc[0] - l0[0], this.lc[1] - l0[1], this.lc[2] - l0[2]]
    for (let c = 0; c < this.chs; c++) {
      const o = out[c]
      for (let i = 0; i < frames; i++) {
        const t = (i + 1) / frames                          // level of each band: from the old to the new value across this block
        o[i] = this.tmp[0][c][i] * (l0[0] + d[0] * t) + this.tmp[1][c][i] * (l0[1] + d[1] * t) + this.tmp[2][c][i] * (l0[2] + d[2] * t)
      }
    }
  }
}

/** Stereo widener: six ways to make a sound wider. The methods, their fixed values and the ranges follow "StereoWidener",
 *  Copyright (c) 2026 Jörg Bitzer, Jade Hochschule, MIT License (https://github.com/JoergBitzer/stereo_widening), written anew here.
 *  mode 0 mid / side with a mono bass and air on the sides, 1 three bands with their own width, 2 comb (stereo from mono, the
 *  mono sum stays exactly the same), 3 phase (allpass filters), 4 room (early reflections), 5 doubler (slow chorus).
 *  0, 1 and 2 are safe in mono: the middle is never changed. */
export class WidenCore {
  constructor(opts: { sr: number; at?: number }) {
    this.sr = opts.sr
    this.set1 = { mode: 0, width: 1.2, amount: 0.4, freq: 120, airDb: 0, delayMs: 10, size: 0.5, rate: 0.3, f1: 150, f2: 800, f3: 5000, wLow: 1, wMid: 1.2, wHigh: 1.4, outDb: 0 }
    this.cur = { ...this.set1 }
    this.mode = 0
    this.fade = 1                                      // a change of the method goes through the dry sound
    this.started = false
    this.phase = 0
    this.at = opts.at || 0                             // seconds into the song: a piece of it gets the right phase of the chorus
    this.size = Math.ceil(0.06 * this.sr) + 4          // the longest delay is 52 ms
    this.line = new Float32Array(this.size)
    this.w = 0
    this.z = new Float64Array(16)                      // the memory of up to 8 filters, two values each
    this.c = []                                        // their coefficients
    this.key = ''
  }

  set(p: Record<string, number>): void {
    for (const k in this.set1) if (typeof p[k] === 'number' && isFinite(p[k])) this.set1[k] = p[k]
    if (!this.started) { this.cur = { ...this.set1 }; this.mode = Math.round(this.set1.mode) }
  }

  reset(): void { this.line.fill(0); this.z.fill(0) }

  // filters (cookbook formulas, Q 0.707): the coefficients of number i
  filter(kind: string, f: number, db: number): number[] {
    const w = 2 * Math.PI * Math.min(f, this.sr * 0.45) / this.sr, cs = Math.cos(w), al = Math.sin(w) * Math.SQRT1_2
    if (kind === 'all') { const a = 1 + al; return [(1 - al) / a, -2 * cs / a, 1, -2 * cs / a, (1 - al) / a] }
    if (kind === 'high') { const a = 1 + al; return [(1 + cs) / 2 / a, -(1 + cs) / a, (1 + cs) / 2 / a, -2 * cs / a, (1 - al) / a] }
    const A = Math.pow(10, db / 40), r = 2 * Math.sqrt(A) * al, a = (A + 1) - (A - 1) * cs + r            // a high shelf
    return [A * ((A + 1) + (A - 1) * cs + r) / a, -2 * A * ((A - 1) + (A + 1) * cs) / a, A * ((A + 1) + (A - 1) * cs - r) / a, 2 * ((A - 1) - (A + 1) * cs) / a, ((A + 1) - (A - 1) * cs - r) / a]
  }

  run(i: number, x: number): number {
    const c = this.c[i], z = this.z, k = 2 * i, y = c[0] * x + z[k]
    z[k] = c[1] * x - c[3] * y + z[k + 1]
    z[k + 1] = c[2] * x - c[4] * y
    return y
  }

  tune(): void {
    const p = this.cur, m = this.mode
    const key = m === 0 ? `${p.freq}|${p.airDb}` : m === 1 ? `${p.f1}|${p.f2}|${p.f3}|${p.wLow}|${p.wMid}|${p.wHigh}` : m === 2 ? `${p.freq}` : m === 3 ? `${p.size}` : ''
    if (key === this.key) return
    this.key = key
    if (m === 0) this.c = [this.filter('high', Math.max(20, p.freq), 0), this.filter('shelf', 10000, p.airDb)]
    else if (m === 1) {
      // three bands of the sides as one curve: shelves from band to band. No crossover that would turn the phase against the middle
      const f1 = p.f1, f2 = Math.max(p.f2, f1 * 1.05), f3 = Math.max(p.f3, f2 * 1.05), dB = (x: number): number => 20 * Math.log10(Math.max(0.06, x))
      this.c = [this.filter('high', f1, 0), this.filter('high', f1, 0), this.filter('shelf', f2, dB(p.wMid) - dB(p.wLow)), this.filter('shelf', f3, dB(p.wHigh) - dB(p.wMid))]
    } else if (m === 2) this.c = [this.filter('high', Math.max(20, p.freq), 0)]
    else if (m === 3) {
      const base = [200, 700, 2400, 8000], up = Math.pow(2, 2 * p.size)
      this.c = [...base.map((f) => this.filter('all', f, 0)), ...base.map((f) => this.filter('all', f * up, 0))]
    } else this.c = []
  }

  tap(d: number): number {                             // the middle, `d` samples ago (between two samples: a straight line)
    let r = this.w - 1 - d
    while (r < 0) r += this.size
    const i = Math.floor(r), j = i + 1 >= this.size ? 0 : i + 1, t = r - i
    return this.line[i] * (1 - t) + this.line[j] * t
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const L = inp[0], R = inp[1] ?? inp[0], sr = this.sr, STEP = 32
    if (!this.started) { this.started = true; this.phase = (2 * Math.PI * this.at * this.cur.rate) % (2 * Math.PI) }
    const leftAt = [0.06, 0.24, 0.43, 0.66, 0.9], rightAt = [0.11, 0.3, 0.52, 0.74, 0.97]
    for (let from = 0; from < frames; from += STEP) {
      const n = Math.min(STEP, frames - from), a = 1 - Math.exp(-n / (0.015 * sr)), b = this.cur, e: Record<string, number> = {}
      for (const k in b) { const d = this.set1[k] - b[k]; e[k] = Math.abs(d) < 1e-6 * (1 + Math.abs(b[k])) ? this.set1[k] : b[k] + d * a }
      const want = Math.round(this.set1.mode), f0 = this.fade
      if (want !== this.mode && f0 <= 0) { this.mode = want; this.z.fill(0) }          // the delays keep what was heard: no gap, no click
      const f1 = want !== this.mode ? Math.max(0, f0 - n / (0.008 * sr)) : Math.min(1, f0 + n / (0.008 * sr))
      this.fade = f1
      this.cur = e
      this.tune()
      const m = this.mode, g0 = Math.pow(10, b.outDb / 20), g1 = Math.pow(10, e.outDb / 20)
      const spread0 = (8 + b.size * 24) * sr / 1000, spread1 = (8 + e.size * 24) * sr / 1000, pre0 = b.delayMs * sr / 1000, pre1 = e.delayMs * sr / 1000
      const turn = 2 * Math.PI * e.rate / sr
      for (let k = 0; k < n; k++) {
        const i = from + k, t = (k + 1) / n, l = L[i], r = R[i], mid = (l + r) * 0.5, side = (l - r) * 0.5
        const width = b.width + (e.width - b.width) * t, amount = b.amount + (e.amount - b.amount) * t
        let M = mid, S = side
        this.line[this.w] = mid
        if (++this.w >= this.size) this.w = 0
        if (m === 0) {
          if (e.freq > 20) S = this.run(0, S)
          if (e.airDb !== 0 || b.airDb !== 0) S = this.run(1, S)
          S *= width
        } else if (m === 1) {
          S = Math.max(0.06, b.wLow + (e.wLow - b.wLow) * t) * this.run(3, this.run(2, this.run(1, this.run(0, side))))
        } else {
          if (m === 2) S = width * (side + amount * this.run(0, this.tap(pre0 + (pre1 - pre0) * t)))
          else {
            let yl = 0, yr = 0
            if (m === 3) {
              yl = mid; yr = mid
              for (let q = 0; q < 4; q++) { yl = this.run(q, yl); yr = this.run(4 + q, yr) }
              yl -= mid; yr -= mid
            } else if (m === 4) {
              const pre = pre0 + (pre1 - pre0) * t, sp = spread0 + (spread1 - spread0) * t
              for (let q = 0, g = 0.45; q < 5; q++, g *= 0.7) { yl += g * this.tap(pre + leftAt[q] * sp); yr += g * this.tap(pre + rightAt[q] * sp) }
            } else {
              const deep = (b.size + (e.size - b.size) * t) * 10
              yl = this.tap((15 + deep * Math.sin(this.phase)) * sr / 1000) - mid
              yr = this.tap((18 + deep * Math.cos(this.phase)) * sr / 1000) - mid
              this.phase += turn
              if (this.phase > 2 * Math.PI) this.phase -= 2 * Math.PI
            }
            M = mid + amount * (yl + yr) * 0.5
            S = width * (side + amount * (yl - yr) * 0.5)
          }
        }
        const g = g0 + (g1 - g0) * t, f = f0 + (f1 - f0) * t
        out[0][i] = l + ((M + S) * g - l) * f
        if (out[1]) out[1][i] = r + ((M - S) * g - r) * f
      }
    }
  }
}

/** Stereo width (mid / side) and mono bass: the side signal below a frequency is removed. */
export class StereoCore {
  constructor(opts: { sr: number; Bank: typeof BiquadBank; hp: number[] | null }) {
    this.Bank = opts.Bank
    this.sr = opts.sr
    this.width = 1
    this.balance = 0
    this.wc = 1                                       // width and balance in use: follow the set values smoothly
    this.bc = 0
    this.started = false
    this.setMono(opts.hp)
  }

  /** hp: high-pass coefficients for the side signal (mono below that frequency), or null (off). */
  setMono(hp: number[] | null): void {
    if (hp && this.hp) { this.hp[0].c = hp; this.hp[1].c = hp; return }       // same filters, new coefficients: no click
    this.hp = hp ? [new this.Bank(hp, 1), new this.Bank(hp, 1)] : null
  }

  set(p: { width?: number; balance?: number }): void {
    if (p.width !== undefined) this.width = Math.max(0, p.width)
    if (p.balance !== undefined) this.balance = Math.max(-1, Math.min(1, p.balance))
    if (!this.started) { this.wc = this.width; this.bc = this.balance }
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const L = inp[0], R = inp[1] ?? inp[0]
    this.started = true
    const a = 1 - Math.exp(-frames / (0.01 * this.sr))
    const w0 = this.wc, b0 = this.bc
    this.wc += (this.width - this.wc) * a
    this.bc += (this.balance - this.bc) * a
    const dw = this.wc - w0, db = this.bc - b0
    for (let i = 0; i < frames; i++) {
      const t = (i + 1) / frames, w = w0 + dw * t, bal = b0 + db * t
      const gl = bal > 0 ? 1 - bal : 1, gr = bal < 0 ? 1 + bal : 1
      const mid = (L[i] + R[i]) * 0.5
      let side = (L[i] - R[i]) * 0.5 * w
      if (this.hp) side = this.hp[1].run(this.hp[0].run(side, 0), 0)
      out[0][i] = (mid + side) * gl
      if (out[1]) out[1][i] = (mid - side) * gr
    }
  }
}

/** Dynamic EQ, one band: a bell filter that only turns its frequency down while that band is too loud (harsh highs,
 *  booming bass), by up to `rangeDb`. The level is measured in the band itself (band-pass on the mid signal). */
export class DynEqCore {
  constructor(opts: { sr: number; channels: number }) {
    this.sr = opts.sr
    this.chs = opts.channels
    this.env = 0
    this.gr = 0
    this.reduction = 0
    this.det = [0, 0, 0, 0]
    this.st = []
    for (let c = 0; c < this.chs; c++) this.st.push([0, 0, 0, 0])
    this.count = 0
    this.set({ freq: 3500, q: 1.5, thresholdDb: -24, ratio: 3, rangeDb: 6, attackMs: 5, releaseMs: 120 })
  }

  set(p: { freq?: number; q?: number; thresholdDb?: number; ratio?: number; rangeDb?: number; attackMs?: number; releaseMs?: number }): void {
    if (p.freq !== undefined) this.freq = Math.max(20, Math.min(p.freq, this.sr * 0.45))
    if (p.q !== undefined) this.q = Math.max(0.2, p.q)
    if (p.thresholdDb !== undefined) this.th = p.thresholdDb
    if (p.ratio !== undefined) this.ratio = Math.max(1, p.ratio)
    if (p.rangeDb !== undefined) this.range = Math.max(0, p.rangeDb)
    if (p.attackMs !== undefined) this.att = Math.exp(-1 / (Math.max(0.1, p.attackMs) * this.sr / 1000))
    if (p.releaseMs !== undefined) this.rel = Math.exp(-1 / (Math.max(1, p.releaseMs) * this.sr / 1000))
    // band-pass for the detector (RBJ, 0 dB at the centre)
    const w = 2 * Math.PI * this.freq / this.sr, al = Math.sin(w) / (2 * this.q), a0 = 1 + al
    this.bp = [al / a0, 0, -al / a0, -2 * Math.cos(w) / a0, (1 - al) / a0]
    this.peak(-this.gr)
  }

  /** bell filter coefficients for a gain in dB (RBJ peaking EQ) */
  peak(db: number): void {
    const A = Math.pow(10, db / 40), w = 2 * Math.PI * this.freq / this.sr, al = Math.sin(w) / (2 * this.q), cs = Math.cos(w)
    const a0 = 1 + al / A
    this.k = [(1 + al * A) / a0, -2 * cs / a0, (1 - al * A) / a0, -2 * cs / a0, (1 - al / A) / a0]
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const b = this.bp, d = this.det
    let most = 0
    for (let i = 0; i < frames; i++) {
      const L = inp[0][i], R = inp[1] ? inp[1][i] : L
      const x = (L + R) * 0.5
      const y = b[0] * x + b[1] * d[0] + b[2] * d[1] - b[3] * d[2] - b[4] * d[3]
      d[1] = d[0]; d[0] = x; d[3] = d[2]; d[2] = y
      const a = Math.abs(y)
      this.env = a > this.env ? a + (this.env - a) * this.att : a + (this.env - a) * this.rel
      if ((this.count++ & 31) === 0) {                        // new filter every 32 samples
        const lvl = this.env > 1e-9 ? 20 * Math.log10(this.env) : -180
        const over = lvl - this.th
        this.gr = over > 0 ? Math.min(this.range, over * (1 - 1 / this.ratio)) : 0
        this.peak(-this.gr)
        if (this.gr > most) most = this.gr
      }
      const k = this.k
      for (let c = 0; c < this.chs; c++) {
        const s = this.st[c], v = c === 0 ? L : R
        const o = k[0] * v + k[1] * s[0] + k[2] * s[1] - k[3] * s[2] - k[4] * s[3]
        s[1] = s[0]; s[0] = v; s[3] = s[2]; s[2] = o
        out[c][i] = o
      }
    }
    if (most > this.reduction) this.reduction = most
  }
}

/** Saturation and exciter: soft tape-like clipping (tanh) mixed with the dry sound, and harmonics added above a
 *  frequency for "air" and presence. Peaks stay where they were (the curve is scaled to 0 dBFS). */
export class SaturationCore {
  constructor(opts: { sr: number; channels: number }) {
    this.sr = opts.sr
    this.chs = opts.channels
    this.hp = []
    for (let c = 0; c < this.chs; c++) this.hp.push([0, 0, 0, 0])
    this.started = false
    this.set({ driveDb: 6, mix: 0.5, exciteFreq: 6000, excite: 0, outDb: 0 })
  }

  set(p: { driveDb?: number; mix?: number; exciteFreq?: number; excite?: number; outDb?: number }): void {
    if (p.driveDb !== undefined) { this.drive = Math.pow(10, p.driveDb / 20); this.norm = 1 / Math.tanh(this.drive) }
    if (p.mix !== undefined) this.mix = Math.max(0, Math.min(1, p.mix))
    if (p.excite !== undefined) this.excite = Math.max(0, Math.min(1, p.excite))
    if (p.outDb !== undefined) this.out = Math.pow(10, p.outDb / 20)
    if (p.exciteFreq !== undefined) {
      const w = 2 * Math.PI * Math.min(p.exciteFreq, this.sr * 0.45) / this.sr, cs = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al
      this.k = [(1 + cs) / 2 / a0, -(1 + cs) / a0, (1 + cs) / 2 / a0, -2 * cs / a0, (1 - al) / a0]
    }
    if (!this.started) this.cur = [this.drive, this.norm, this.mix, this.excite, this.out]      // the values in use start where they are set
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const k = this.k
    this.started = true
    const tg = [this.drive, this.norm, this.mix, this.excite, this.out]
    const a = 1 - Math.exp(-frames / (0.01 * this.sr))
    const c0 = this.cur.slice()                           // knob changes move smoothly across the block (no step = no click)
    for (let j = 0; j < 5; j++) this.cur[j] += (tg[j] - this.cur[j]) * a
    const dd = [this.cur[0] - c0[0], this.cur[1] - c0[1], this.cur[2] - c0[2], this.cur[3] - c0[3], this.cur[4] - c0[4]]
    for (let c = 0; c < this.chs; c++) {
      const x = inp[c] ?? inp[0], o = out[c], s = this.hp[c]
      for (let i = 0; i < frames; i++) {
        const t = (i + 1) / frames
        const dr = c0[0] + dd[0] * t, nm = c0[1] + dd[1] * t, mx = c0[2] + dd[2] * t, ex = c0[3] + dd[3] * t, g = c0[4] + dd[4] * t
        const v = x[i]
        let y = v * (1 - mx) + Math.tanh(v * dr) * nm * mx
        if (ex > 0) {
          const h = k[0] * v + k[1] * s[0] + k[2] * s[1] - k[3] * s[2] - k[4] * s[3]
          s[1] = s[0]; s[0] = v; s[3] = s[2]; s[2] = h
          y += Math.tanh(h * 4) * 0.25 * ex                   // new harmonics of the highs only
        }
        o[i] = y * g
      }
    }
  }
}

// ── whole-file analysis ─────────────────────────────────────────────────────────────────────────────────────────

export interface Analysis {
  duration: number
  integrated: number       // LUFS
  range: number            // LU (loudness range, EBU Tech 3342)
  truePeak: number         // dBTP
  samplePeak: number       // dBFS
  rms: number              // dBFS
  crest: number            // dB (peak to RMS)
  shortTermMax: number     // LUFS
  momentaryMax: number     // LUFS
  correlation: number      // average
  history: number[]        // short-term loudness every 0.5 s (LUFS)
  clips: number[]          // seconds where the waveform reaches 0 dBFS (up to 400)
}

/** Measures a song piece by piece (a 3 hour song never has to be in memory at once): push() the pieces in order, result() at the end. */
export function createAnalyzer(sr: number): {
  push: (channels: Float32Array[], len: number) => void
  pushTicks: (t: Float64Array, st: { frames: number; sq: number; peak: number; clips: number[] }) => void
  result: () => Analysis
} {
  const meter = new MeterCore({ sr, k: kWeighting(sr), tp: truePeakTaps(), lazyIntegrated: 50 })
  const st: number[] = [], history: number[] = []
  let last: MeterReport | null = null, mMax = -Infinity, sMax = -Infinity, sq = 0, peak = 0, corr = 0, nCorr = 0
  const clips: number[] = []
  const lastClip = [-1, -1]
  let n = 0, nch = 1
  const push = (channels: Float32Array[], len: number): void => {
    nch = Math.min(2, channels.length)
    const chunk = 4096
    for (let o = 0; o < len; o += chunk) {
      const l = Math.min(chunk, len - o)
      const part = channels.slice(0, 2).map((c) => c.subarray(o, o + l))
      for (const r of meter.process(part, l)) {
        last = r
        if (r.momentary > mMax) mMax = r.momentary
        if (r.t >= 3) { st.push(r.shortTerm); if (r.shortTerm > sMax) sMax = r.shortTerm }
        if (Math.round(r.t * 10) % 5 === 0) history.push(r.shortTerm)
        if (r.rms > -60) { corr += r.correlation; nCorr++ }
      }
    }
    for (let c = 0; c < nch; c++) {
      const d = channels[c]
      let lc = lastClip[c]
      for (let i = 0; i < len; i++) {
        const a = Math.abs(d[i])
        sq += d[i] * d[i]
        if (a > peak) peak = a
        if (a >= 0.99999 && n + i - lc > sr * 0.05 && clips.length < 400) { clips.push((n + i) / sr); lc = n + i }
      }
      lastClip[c] = lc
    }
    n += len
  }
  // the same, from the sums a worker made for a stretch of the song (6 numbers per 100 ms, see scanSegment)
  const pushTicks = (t: Float64Array, stats: { frames: number; sq: number; peak: number; clips: number[] }): void => {
    nch = 2
    for (let i = 0; i + 5 < t.length; i += 6) {
      meter.tpk = t[i + 5]
      const r = meter.commit(t[i], t[i + 1], t[i + 2], t[i + 3], t[i + 4])
      last = r
      if (r.momentary > mMax) mMax = r.momentary
      if (r.t >= 3) { st.push(r.shortTerm); if (r.shortTerm > sMax) sMax = r.shortTerm }
      if (Math.round(r.t * 10) % 5 === 0) history.push(r.shortTerm)
      if (r.rms > -60) { corr += r.correlation; nCorr++ }
    }
    sq += stats.sq
    if (stats.peak > peak) peak = stats.peak
    for (const c of stats.clips) if (clips.length < 400) clips.push((n + c) / sr)
    n += stats.frames
  }
  const result = (): Analysis => {
  const db = (v: number): number => (v > 0 ? 20 * Math.log10(v) : -Infinity)
  const rms = db(Math.sqrt(sq / Math.max(1, n * nch)))
  // loudness range: short-term values above -70 LUFS and above (their energy mean - 20 LU), 10th to 95th percentile
  const pow = (l: number): number => Math.pow(10, (l + 0.691) / 10)
  const abs = st.filter((v) => v > -70)
  let range = 0
  if (abs.length > 1) {
    const meanL = -0.691 + 10 * Math.log10(abs.reduce((s, v) => s + pow(v), 0) / abs.length)
    const rel = abs.filter((v) => v > meanL - 20).sort((a, b) => a - b)
    if (rel.length > 1) {
      const q = (p: number): number => rel[Math.min(rel.length - 1, Math.max(0, Math.round(p * (rel.length - 1))))]
      range = q(0.95) - q(0.1)
    }
  }
  clips.sort((a, b) => a - b)
  return {
    duration: n / sr,
    integrated: last ? meter.integratedLufs() : -Infinity,
    range,
    truePeak: last ? last.truePeakMax : -Infinity,
    samplePeak: db(peak),
    rms,
    crest: db(peak) - rms,
    shortTermMax: sMax,
    momentaryMax: mMax,
    correlation: nCorr ? corr / nCorr : 1,
    history,
    clips,
  }
  }
  return { push, pushTicks, result }
}

/** Measures a whole file the way the live meter does (same code), plus the loudness range. */
export function analyze(channels: Float32Array[], sr: number): Analysis {
  const a = createAnalyzer(sr)
  a.push(channels, channels[0].length)
  return a.result()
}

// Fields the classes above set in their constructors (declared here so TypeScript knows them; no class fields,
// which would add helper code the worklet does not have).
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface MeterCore { [k: string]: any }
export interface LimiterCore { [k: string]: any }
export interface CompressorCore { [k: string]: any }
export interface BiquadBank { [k: string]: any }
export interface MultibandCore { [k: string]: any }
export interface StereoCore { [k: string]: any }
export interface WidenCore { [k: string]: any }
export interface DynEqCore { [k: string]: any }
export interface SaturationCore { [k: string]: any }
