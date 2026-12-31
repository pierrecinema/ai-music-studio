// Mastering units with one common pattern: a processor class, a list of knobs and the texts. The chain, the export, the
// worklet, the rack and the Studio's effects take everything they need from here, so a new unit is one entry in UNITS and
// one class in UNIT_CORES.
// What they do follows open-source mastering tools: master_me by Klaus Scheuermann (GPL-3) for the leveler, the gate, the
// tilt and side equalizer and the compressor with eight bands in mid and side; LSP Plugins (LGPL-3) and ZL Audio (AGPL-3) for
// the ideas of the clipper and of treating transients apart from the rest. Written anew here.
// Like the classes in dsp.ts these are copied into the worklet as source text: no class fields, nothing from outside.

export type UnitType = 'gate' | 'leveler' | 'tilt' | 'bands8' | 'transient' | 'clip'
export interface UnitKnob { key: string; label: string; min: number; max: number; step: number; def: number; unit?: string; log?: boolean; off?: number }   // off: at this value the function is switched off
export interface UnitDef { label: string; title: string; note: string; knobs: UnitKnob[]; meter?: 'cut' | 'gain' | 'bands' }

export const UNITS: Record<UnitType, UnitDef> = {
  gate: {
    label: 'Noise gate', title: 'NOISE GATE', meter: 'cut',
    note: 'Turns the sound down in the pauses, so that hiss, hum and room noise disappear. For recordings, voices and old tapes; a finished song usually does not need it.',
    knobs: [
      { key: 'thresholdDb', label: 'Threshold', min: -90, max: -10, step: 1, def: -55, unit: 'dB' },
      { key: 'rangeDb', label: 'Max. cut', min: 0, max: 80, step: 1, def: 24, unit: 'dB' },
      { key: 'attackMs', label: 'Attack', min: 0.5, max: 100, step: 0.5, def: 3, unit: 'ms', log: true },
      { key: 'holdMs', label: 'Hold', min: 5, max: 500, step: 5, def: 80, unit: 'ms', log: true },
      { key: 'releaseMs', label: 'Release', min: 20, max: 3000, step: 10, def: 300, unit: 'ms', log: true },
    ],
  },
  leveler: {
    label: 'Leveler (even loudness)', title: 'LEVELER', meter: 'gain',
    note: 'Rides the volume like a hand on the fader: quiet parts come up slowly, loud ones go down. For songs whose verse is much quieter than the chorus, and for mixes from several sources. In very quiet moments it waits, so breaks stay breaks.',
    knobs: [
      { key: 'targetLufs', label: 'Target', min: -36, max: -8, step: 0.5, def: -16, unit: 'LUFS' },
      { key: 'upDb', label: 'Raise at most', min: 0, max: 15, step: 0.5, def: 4, unit: 'dB' },
      { key: 'downDb', label: 'Lower at most', min: 0, max: 15, step: 0.5, def: 4, unit: 'dB' },
      { key: 'timeS', label: 'Reaction', min: 1, max: 20, step: 0.5, def: 8, unit: 's' },
      { key: 'waitLufs', label: 'Waits below', min: -60, max: -20, step: 1, def: -36, unit: 'LUFS' },
    ],
  },
  tilt: {
    label: 'Tilt EQ and sides', title: 'TILT EQ · SIDES',
    note: 'One knob for the whole tone: to the right brighter and slimmer, to the left warmer and fuller. Low cut takes the rumble away, and Sides lifts guitars, pads and room at the edges of the stereo picture without touching voice and bass in the middle.',
    knobs: [
      { key: 'tiltDb', label: 'Tilt', min: -6, max: 6, step: 0.25, def: 0, unit: 'dB' },
      { key: 'pivot', label: 'Turning point', min: 200, max: 2000, step: 10, def: 630, unit: 'Hz', log: true },
      { key: 'lowCut', label: 'Low cut', min: 10, max: 200, step: 1, def: 10, unit: 'Hz', log: true, off: 10 },
      { key: 'sideDb', label: 'Sides', min: -12, max: 12, step: 0.5, def: 0, unit: 'dB' },
      { key: 'sideFreq', label: 'Sides around', min: 200, max: 8000, step: 10, def: 1200, unit: 'Hz', log: true },
      { key: 'sideOct', label: 'Sides width', min: 0.5, max: 6, step: 0.25, def: 3, unit: 'oct' },
    ],
  },
  bands8: {
    label: 'Compressor with 8 bands (mid / side)', title: '8 BANDS · MID / SIDE', meter: 'bands',
    note: 'Evens out eight frequency ranges on their own, the middle and the sides apart: a boomy bass, a harsh voice or sharp cymbals are held only while they stick out. While nothing is too loud, the sound passes unchanged. The settings run from the lows to the highs.',
    knobs: [
      { key: 'strengthLow', label: 'Strength lows', min: 0, max: 100, step: 1, def: 20, unit: '%' },
      { key: 'strengthHigh', label: 'Strength highs', min: 0, max: 100, step: 1, def: 20, unit: '%' },
      { key: 'threshLow', label: 'Threshold lows', min: -50, max: 0, step: 0.5, def: -22, unit: 'dB' },
      { key: 'threshHigh', label: 'Threshold highs', min: -60, max: 0, step: 0.5, def: -34, unit: 'dB' },
      { key: 'speed', label: 'Reaction', min: 0.25, max: 4, step: 0.05, def: 1, unit: '×', log: true },
      { key: 'link', label: 'Mid and side together', min: 0, max: 100, step: 1, def: 50, unit: '%' },
      { key: 'split1', label: 'Lowest split', min: 40, max: 300, step: 1, def: 60, unit: 'Hz', log: true },
      { key: 'split7', label: 'Highest split', min: 4000, max: 14000, step: 50, def: 8000, unit: 'Hz', log: true },
      { key: 'outDb', label: 'Output', min: -6, max: 12, step: 0.5, def: 0, unit: 'dB' },
    ],
  },
  transient: {
    label: 'Transient shaper', title: 'TRANSIENT SHAPER',
    note: 'More or less punch: Attack makes the beginning of every hit stronger or softer, Sustain the time after it. For drums that lack punch, for a flat mix, or to dry up too much room. It works at every volume, without a threshold.',
    knobs: [
      { key: 'attackDb', label: 'Attack', min: -12, max: 12, step: 0.5, def: 3, unit: 'dB' },
      { key: 'sustainDb', label: 'Sustain', min: -12, max: 12, step: 0.5, def: 0, unit: 'dB' },
      { key: 'lengthMs', label: 'Length', min: 5, max: 80, step: 1, def: 25, unit: 'ms', log: true },
      { key: 'outDb', label: 'Output', min: -12, max: 6, step: 0.5, def: 0, unit: 'dB' },
    ],
  },
  clip: {
    label: 'Soft clipper', title: 'SOFT CLIPPER', meter: 'cut',
    note: 'Cuts only the very tips of the drums, so short that you do not hear it. The limiter after it then has less to do, and the song gets louder without pumping. Everything below the tips stays untouched. For techno, house, hip-hop and rock.',
    knobs: [
      { key: 'driveDb', label: 'Drive', min: 0, max: 12, step: 0.5, def: 2, unit: 'dB' },
      { key: 'ceilingDb', label: 'Ceiling', min: -12, max: 0, step: 0.1, def: -1, unit: 'dB' },
      { key: 'soft', label: 'Softness', min: 0, max: 100, step: 1, def: 40, unit: '%' },
      { key: 'outDb', label: 'Output', min: -12, max: 6, step: 0.5, def: 0, unit: 'dB' },
    ],
  },
}
export const UNIT_TYPES = Object.keys(UNITS) as UnitType[]
export const isUnit = (t: string): t is UnitType => t in UNITS
export const unitDefaults = (t: UnitType): Record<string, number> => Object.fromEntries(UNITS[t].knobs.map((k) => [k.key, k.def]))

/** Noise gate, both channels together: opens in `attackMs`, stays open for `holdMs`, closes with `releaseMs` by `rangeDb`. */
export class GateCore {
  constructor(opts: { sr: number }) {
    this.sr = opts.sr
    this.p = { thresholdDb: -55, rangeDb: 24, attackMs: 3, holdMs: 80, releaseMs: 300 }
    this.db = 0                                        // the cut in use, dB (0 = open)
    this.held = 0
    this.reduction = 0
    this.set({})
  }

  set(p: Record<string, number>): void {
    for (const k in this.p) if (typeof p[k] === 'number' && isFinite(p[k])) this.p[k] = p[k]
    this.open = Math.pow(10, this.p.thresholdDb / 20)
    this.shut = this.open * 0.7                        // it closes 3 dB lower than it opens, or it flutters at the threshold
    this.up = 1 - Math.exp(-1 / (Math.max(0.05, this.p.attackMs) * this.sr / 1000))
    this.down = 1 - Math.exp(-1 / (Math.max(1, this.p.releaseMs) * this.sr / 1000))
    this.hold = Math.round(this.p.holdMs * this.sr / 1000)
  }

  reset(): void { this.db = 0; this.held = 0 }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const L = inp[0], R = inp[1] || inp[0], range = this.p.rangeDb
    let most = 0
    for (let i = 0; i < frames; i++) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i]))
      if (a >= this.open || (this.held > 0 && a >= this.shut)) this.held = this.hold + 1
      else if (this.held > 0) this.held--
      const want = this.held > 0 ? 0 : range
      this.db += (want - this.db) * (want < this.db ? this.up : this.down)
      const g = this.db < 1e-4 ? 1 : Math.pow(10, -this.db / 20)
      const l = L[i], r = R[i]
      out[0][i] = l * g; out[1][i] = r * g
      if (this.db > most) most = this.db
    }
    if (most > this.reduction) this.reduction = most
  }
}

/** Slow loudness rider: the K-weighted loudness of the last 3 seconds is led to the target, within limits; it waits in quiet moments. */
export class LevelerCore {
  constructor(opts: { sr: number }) {
    const sr = this.sr = opts.sr
    this.p = { targetLufs: -16, upDb: 4, downDb: 4, timeS: 8, waitLufs: -36 }
    // K weighting (ITU-R BS.1770)
    let K = Math.tan(Math.PI * 1681.974450955533 / sr), Q = 0.7071752369554196
    const Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416)
    let a0 = 1 + K / Q + K * K
    this.k1 = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
    K = Math.tan(Math.PI * 38.13547087602444 / sr); Q = 0.5003270373238773
    a0 = 1 + K / Q + K * K
    this.k2 = [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
    this.hop = Math.max(1, Math.round(sr * 0.02))      // a new value every 20 ms
    this.ring = new Float64Array(150)                  // 3 s
    this.reset()
  }

  set(p: Record<string, number>): void {
    for (const k in this.p) if (typeof p[k] === 'number' && isFinite(p[k])) this.p[k] = p[k]
  }

  reset(): void {
    this.z = new Float64Array(16)
    this.ring.fill(0); this.n = 0                      // hops so far
    this.e = 0; this.i = 0                             // energy and samples of the running hop
    this.db = 0; this.g0 = 1; this.g1 = 1              // the gain now, and the ends of the ramp of this hop
    this.reduction = 0
  }

  loud(hops: number): number {
    const m = Math.min(hops, this.n)
    let s = 0
    for (let j = 1; j <= m; j++) s += this.ring[(this.n - j) % 150]
    return s > 0 ? -0.691 + 10 * Math.log10(s / (m * this.hop)) : -120
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const z = this.z, a = this.k1, b = this.k2
    for (let i = 0; i < frames; i++) {
      const g = this.g0 + (this.g1 - this.g0) * (this.i / this.hop)
      for (let c = 0; c < 2; c++) {
        const x = (inp[c] || inp[0])[i], o = c * 8
        const y = a[0] * x + a[1] * z[o] + a[2] * z[o + 1] - a[3] * z[o + 2] - a[4] * z[o + 3]
        z[o + 1] = z[o]; z[o] = x; z[o + 3] = z[o + 2]; z[o + 2] = y
        const w = b[0] * y + b[1] * z[o + 4] + b[2] * z[o + 5] - b[3] * z[o + 6] - b[4] * z[o + 7]
        z[o + 5] = z[o + 4]; z[o + 4] = y; z[o + 7] = z[o + 6]; z[o + 6] = w
        this.e += w * w
        out[c][i] = x * g
      }
      if (++this.i >= this.hop) {
        this.ring[this.n % 150] = this.e
        this.n++; this.e = 0; this.i = 0
        const p = this.p
        const want = Math.max(-p.downDb, Math.min(p.upDb, p.targetLufs - this.loud(150)))
        const awake = Math.max(0, Math.min(1, (this.loud(20) - p.waitLufs + 6) / 6))      // 0 when the last 0.4 s are quiet
        this.db += (want - this.db) * (1 - Math.exp(-0.02 / Math.max(0.2, p.timeS))) * awake
        this.g0 = this.g1; this.g1 = Math.pow(10, this.db / 20)
      }
    }
    this.reduction = -this.db                          // below 0: it raises
  }
}

/** Tilt (one slope over the whole range), low cut, and a wide lift or cut of the sides. */
export class TiltCore {
  constructor(opts: { sr: number }) {
    this.sr = opts.sr
    this.p = { tiltDb: 0, pivot: 630, lowCut: 10, sideDb: 0, sideFreq: 1200, sideOct: 3 }
    this.cur = { ...this.p }
    this.started = false
    this.reset()
  }

  set(p: Record<string, number>): void {
    for (const k in this.p) if (typeof p[k] === 'number' && isFinite(p[k])) this.p[k] = p[k]
    if (!this.started) this.cur = { ...this.p }
  }

  reset(): void { this.lp = [0, 0]; this.hp = [0, 0, 0, 0]; this.sv = [0, 0, 0, 0] }

  // low shelf as a state variable filter: may change while it runs
  shelf(f: number, db: number): number[] {
    const A = Math.pow(10, db / 40), k = Math.SQRT2, g = Math.tan(Math.PI * Math.min(f, this.sr * 0.45) / this.sr) / Math.sqrt(A)
    const a1 = 1 / (1 + g * (g + k))
    return [a1, g * a1, g * g * a1, k * (A - 1), A * A - 1]
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    this.started = true
    const c = this.cur, q = 1 - Math.exp(-frames / (0.02 * this.sr))
    for (const k in c) c[k] += (this.p[k] - c[k]) * q
    const lo = Math.pow(10, -c.tiltDb / 20), hi = Math.pow(10, c.tiltDb / 20)
    const w = 1 - Math.exp(-2 * Math.PI * c.pivot * hi / this.sr)      // this corner puts the unchanged point exactly at the pivot
    const cut = c.lowCut > 10.5, tilt = Math.abs(c.tiltDb) > 1e-3, side = Math.abs(c.sideDb) > 1e-3
    const hg = Math.tan(Math.PI * c.lowCut / this.sr), h1 = 1 / (1 + hg * (hg + Math.SQRT2)), h2 = hg * h1, h3 = hg * h2
    const s1 = this.shelf(c.sideFreq * Math.pow(2, -c.sideOct / 2), -c.sideDb), s2 = this.shelf(c.sideFreq * Math.pow(2, c.sideOct / 2), c.sideDb)
    const lp = this.lp, hp = this.hp, sv = this.sv
    const run = (x: number, f: number[], o: number): number => {
      const v3 = x - sv[o + 1], v1 = f[0] * sv[o] + f[1] * v3, v2 = sv[o + 1] + f[1] * sv[o] + f[2] * v3
      sv[o] = 2 * v1 - sv[o]; sv[o + 1] = 2 * v2 - sv[o + 1]
      return x + f[3] * v1 + f[4] * v2
    }
    for (let i = 0; i < frames; i++) {
      let l = inp[0][i], r = (inp[1] || inp[0])[i]
      for (let ch = 0; ch < 2; ch++) {
        let x = ch ? r : l
        const v3 = x - hp[ch * 2 + 1], v1 = h1 * hp[ch * 2] + h2 * v3, v2 = hp[ch * 2 + 1] + h2 * hp[ch * 2] + h3 * v3
        hp[ch * 2] = 2 * v1 - hp[ch * 2]; hp[ch * 2 + 1] = 2 * v2 - hp[ch * 2 + 1]
        if (cut) x = x - Math.SQRT2 * v1 - v2
        lp[ch] += (x - lp[ch]) * w
        if (tilt) x = lp[ch] * lo + (x - lp[ch]) * hi
        if (ch) r = x; else l = x
      }
      const m = (l + r) / 2, d = (l - r) / 2
      const s = run(run(d, s1, 0), s2, 2)
      out[0][i] = side ? m + s : l; out[1][i] = side ? m - s : r
    }
  }
}

/** Eight bands, middle and sides apart. The level of every band is measured behind filters; the sound itself only passes a row of
 *  shelves that follow the gains, so it is exactly the input while nothing is reduced (no phase shift from band splitting). */
export class Bands8Core {
  constructor(opts: { sr: number }) {
    this.sr = opts.sr
    this.p = { strengthLow: 20, strengthHigh: 20, threshLow: -22, threshHigh: -34, speed: 1, link: 50, split1: 60, split7: 8000, outDb: 0 }
    this.C = 16                                        // the gains are worked out every 16 samples
    this.reductions = new Array(8).fill(0)
    this.reduction = 0
    this.reset()
    this.set({})
  }

  set(p: Record<string, number>): void {
    for (const k in this.p) if (typeof p[k] === 'number' && isFinite(p[k])) this.p[k] = p[k]
    const q = this.p, sr = this.sr, part = (a: number, b: number, i: number): number => a + (b - a) * i / 7, log = (a: number, b: number, i: number): number => a * Math.pow(b / a, i / 7)
    this.str = []; this.th = []; this.att = []; this.rel = []
    for (let i = 0; i < 8; i++) {
      this.str.push(part(q.strengthLow, q.strengthHigh, i) / 100)
      this.th.push(part(q.threshLow, q.threshHigh, i))
      this.att.push(1 - Math.exp(-this.C / (log(15, 3, i) / q.speed * sr / 1000)))
      this.rel.push(1 - Math.exp(-this.C / (log(150, 30, i) / q.speed * sr / 1000)))
    }
    this.tan = new Float64Array(7); this.sp = new Float64Array(21)
    for (let i = 0; i < 7; i++) {
      const g = this.tan[i] = Math.tan(Math.PI * Math.min(q.split1 * Math.pow(q.split7 / q.split1, i / 6), sr * 0.45) / sr), a1 = 1 / (1 + g * (g + Math.SQRT2))
      this.sp[i * 3] = a1; this.sp[i * 3 + 1] = g * a1; this.sp[i * 3 + 2] = g * g * a1
    }
    this.out = Math.pow(10, q.outDb / 20)
    if (this.og === undefined) this.og = this.out
  }

  reset(): void {
    this.dz = new Float64Array(2 * 7 * 6)              // measuring filters: channel, split, three of them (both, low, high) with two values each
    this.sz = new Float64Array(2 * 7 * 2 * 2)          // shelves: channel, split, section, memory
    this.sc = new Float64Array(2 * 7 * 2 * 5)          // and their coefficients
    for (let i = 0; i < this.sc.length; i += 5) this.sc[i] = 1
    this.pk = new Float64Array(16)                     // peak of each band since the gains were last worked out
    this.gr = new Float64Array(16)                     // reduction of each band in dB (>= 0)
    this.top = [1, 1]                                  // gain of the highest band
    this.i = 0
  }

  gains(): void {
    const K = 6, sc = this.sc, Q = [1.847759, 0.765367]                 // half the soft knee; 1/Q of the two sections: a steep shelf
    for (let b = 0; b < 8; b++) {
      const w = [0, 0]
      for (let c = 0; c < 2; c++) {
        const a = this.pk[c * 8 + b], over = (a > 1e-9 ? 20 * Math.log10(a) : -180) - this.th[b]
        w[c] = this.str[b] * (over <= -K ? 0 : over >= K ? over : (over + K) * (over + K) / (4 * K))
        this.pk[c * 8 + b] = 0
      }
      const most = Math.max(w[0], w[1]), l = this.p.link / 100
      for (let c = 0; c < 2; c++) {
        const want = w[c] + (most - w[c]) * l, j = c * 8 + b
        this.gr[j] += (want - this.gr[j]) * (want > this.gr[j] ? this.att[b] : this.rel[b])
        if (this.gr[j] < 1e-5) this.gr[j] = 0
      }
      const g = Math.max(this.gr[b], this.gr[8 + b])
      if (g > this.reductions[b]) this.reductions[b] = g
      if (g > this.reduction) this.reduction = g
    }
    for (let c = 0; c < 2; c++) {
      for (let s = 0; s < 7; s++) {
        const d = this.gr[c * 8 + s + 1] - this.gr[c * 8 + s]              // the gain below this split against the one above it
        const A = Math.pow(10, d / 80), g = this.tan[s] / Math.sqrt(A)
        for (let n = 0; n < 2; n++) {
          const k = Q[n], a1 = 1 / (1 + g * (g + k)), o = ((c * 7 + s) * 2 + n) * 5
          sc[o] = a1; sc[o + 1] = g * a1; sc[o + 2] = g * g * a1; sc[o + 3] = k * (A - 1); sc[o + 4] = A * A - 1
        }
      }
      this.top[c] = Math.pow(10, -this.gr[c * 8 + 7] / 20)
    }
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const dz = this.dz, sz = this.sz, sc = this.sc, pk = this.pk, sp = this.sp, ms = [0, 0], q = 1 - Math.exp(-1 / (0.01 * this.sr))
    for (let i = 0; i < frames; i++) {
      const l = inp[0][i], r = (inp[1] || inp[0])[i]
      ms[0] = (l + r) / 2; ms[1] = (l - r) / 2
      for (let c = 0; c < 2; c++) {
        let rest = ms[c]
        for (let n = 0, z = c * 42; n < 7; n++, z += 6) {
          const a1 = sp[n * 3], a2 = sp[n * 3 + 1], a3 = sp[n * 3 + 2]
          let v3 = rest - dz[z + 1], v1 = a1 * dz[z] + a2 * v3, v2 = dz[z + 1] + a2 * dz[z] + a3 * v3
          dz[z] = 2 * v1 - dz[z]; dz[z + 1] = 2 * v2 - dz[z + 1]
          const low = v2, high = rest - Math.SQRT2 * v1 - v2
          v3 = low - dz[z + 3]; v1 = a1 * dz[z + 2] + a2 * v3; v2 = dz[z + 3] + a2 * dz[z + 2] + a3 * v3
          dz[z + 2] = 2 * v1 - dz[z + 2]; dz[z + 3] = 2 * v2 - dz[z + 3]
          const a = Math.abs(v2)
          if (a > pk[c * 8 + n]) pk[c * 8 + n] = a
          v3 = high - dz[z + 5]; v1 = a1 * dz[z + 4] + a2 * v3; v2 = dz[z + 5] + a2 * dz[z + 4] + a3 * v3
          dz[z + 4] = 2 * v1 - dz[z + 4]; dz[z + 5] = 2 * v2 - dz[z + 5]
          rest = high - Math.SQRT2 * v1 - v2
        }
        const a = Math.abs(rest)
        if (a > pk[c * 8 + 7]) pk[c * 8 + 7] = a
      }
      if (++this.i >= this.C) { this.i = 0; this.gains() }
      this.og += (this.out - this.og) * q
      for (let c = 0; c < 2; c++) {
        let x = ms[c]
        for (let n = 0, o = c * 14 * 5, z = c * 28; n < 14; n++, o += 5, z += 2) {
          const v3 = x - sz[z + 1], v1 = sc[o] * sz[z] + sc[o + 1] * v3, v2 = sz[z + 1] + sc[o + 1] * sz[z] + sc[o + 2] * v3
          sz[z] = 2 * v1 - sz[z]; sz[z + 1] = 2 * v2 - sz[z + 1]
          x += sc[o + 3] * v1 + sc[o + 4] * v2
        }
        ms[c] = x * this.top[c] * this.og
      }
      out[0][i] = ms[0] + ms[1]; out[1][i] = ms[0] - ms[1]
    }
  }
}

/** Punch: compares a quick and a slow level. Where the quick one is ahead a hit begins (Attack), where it falls behind it rings out (Sustain). */
export class TransientCore {
  constructor(opts: { sr: number }) {
    this.sr = opts.sr
    this.p = { attackDb: 3, sustainDb: 0, lengthMs: 25, outDb: 0 }
    this.fall = Math.exp(-1 / (0.08 * this.sr))
    this.ring = Math.exp(-1 / (0.6 * this.sr))
    this.soft = 1 - Math.exp(-1 / (0.0007 * this.sr))
    this.reset()
    this.set({})
  }

  set(p: Record<string, number>): void {
    for (const k in this.p) if (typeof p[k] === 'number' && isFinite(p[k])) this.p[k] = p[k]
    this.rise = 1 - Math.exp(-1 / (Math.max(1, this.p.lengthMs) * this.sr / 1000))
  }

  reset(): void { this.a = 0; this.b = 0; this.c = 0; this.db = 0 }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    const p = this.p, idle = p.attackDb === 0 && p.sustainDb === 0
    for (let i = 0; i < frames; i++) {
      const l = inp[0][i], r = (inp[1] || inp[0])[i]
      const x = Math.max(Math.abs(l), Math.abs(r), 1e-7)
      this.a = Math.max(x, this.a * this.fall)                         // quick: at once up, 80 ms down
      this.b = this.a > this.b ? this.b + (this.a - this.b) * this.rise : this.a
      this.c = Math.max(this.a, this.c * this.ring)                    // rings on for 600 ms
      let want = p.outDb
      if (!idle) {
        const lvl = 20 * Math.log10(this.a), quiet = Math.max(0, Math.min(1, (lvl + 70) / 20))      // noise in the pauses is left alone
        const hit = Math.min(1, Math.max(0, lvl - 20 * Math.log10(this.b + 1e-7) - 1.5) / 9), tail = Math.min(1, Math.max(0, 20 * Math.log10(this.c) - lvl - 1.5) / 12)
        want += (p.attackDb * hit + p.sustainDb * tail) * quiet
      }
      this.db += (want - this.db) * this.soft
      const g = Math.abs(this.db) < 1e-5 ? 1 : Math.pow(10, this.db / 20)
      out[0][i] = l * g; out[1][i] = r * g
    }
  }
}

/** Soft clipper. What it takes away is worked out at four times the sample rate and filtered, so the cutting adds no false tones
 *  (aliasing); below the bend the sound passes exactly as it is, 19 samples later. */
export class ClipCore {
  constructor(opts: { sr: number }) {
    this.sr = opts.sr
    this.p = { driveDb: 2, ceilingDb: -1, soft: 40, outDb: 0 }
    this.reduction = 0
    this.started = false
    // low pass for both ways (up to four times the rate and back): windowed sinc, 20 points per phase
    const T = this.T = 20, N = 4 * T, I0 = (x: number): number => { let v = 1, t = 1; for (let k = 1; k < 25; k++) { t *= (x / (2 * k)) * (x / (2 * k)); v += t } return v }
    const h = this.h = new Float64Array(N)
    let sum = 0
    for (let i = 0; i < N; i++) {
      const t = i - (N - 1) / 2, x = 2 * 0.115 * t
      h[i] = Math.sin(Math.PI * x) / (Math.PI * x) * I0(7 * Math.sqrt(Math.max(0, 1 - (2 * t / N) * (2 * t / N))))
      sum += h[i]
    }
    for (let i = 0; i < N; i++) h[i] /= sum
    this.reset()
    this.set({})
  }

  latency(): number { return this.T - 1 }

  set(p: Record<string, number>): void {
    for (const k in this.p) if (typeof p[k] === 'number' && isFinite(p[k])) this.p[k] = p[k]
    const c = Math.pow(10, this.p.ceilingDb / 20)
    this.to = [Math.pow(10, this.p.driveDb / 20) / c, c * Math.pow(10, this.p.outDb / 20), Math.max(0.001, this.p.soft / 100)]
    if (!this.started) this.cur = this.to.slice()
  }

  reset(): void {
    this.x = [new Float64Array(64), new Float64Array(64)]                    // the last samples
    this.y = [new Float64Array(256), new Float64Array(256)]                  // what was taken away, four values per sample
    this.n = 0
    this.near = [0, 0]                                                       // samples until nothing above the bend is left in the filters
  }

  // what is taken away at a level x (1 = ceiling, s = softness: the bend goes from 1-s to 1+s)
  cut(x: number, s: number): number {
    const a = Math.abs(x), t = a - 1 + s
    const y = t <= 0 ? 0 : t >= 2 * s ? 1 - a : -t * t / (4 * s)
    return x < 0 ? -y : y
  }

  process(inp: Float32Array[], out: Float32Array[], frames: number): void {
    this.started = true
    const c = this.cur, q = 1 - Math.exp(-1 / (0.01 * this.sr)), T = this.T, h = this.h
    let most = 0
    for (let i = 0; i < frames; i++) {
      for (let k = 0; k < 3; k++) c[k] += (this.to[k] - c[k]) * q
      const n = this.n++, s = c[2]
      for (let ch = 0; ch < 2; ch++) {
        const X = this.x[ch], Y = this.y[ch], x = X[n & 63] = (inp[ch] || inp[0])[i] * c[0]
        if (Math.abs(x) > (1 - s) * 0.7) this.near[ch] = 2 * T                // between two samples the sound can be higher than on them
        let y = 0
        if (this.near[ch] > 0) {
          this.near[ch]--
          for (let p = 0; p < 4; p++) {
            let v = 0
            for (let t = 0; t < T; t++) v += h[4 * t + p] * X[(n - t) & 63]
            Y[(4 * n + p) & 255] = this.cut(v * 4, s)
          }
          for (let k = 0; k < 4 * T; k++) y += h[k] * Y[(4 * n + 3 - k) & 255]
        } else for (let p = 0; p < 4; p++) Y[(4 * n + p) & 255] = 0
        const d = X[(n - T + 1) & 63], v = d + y, a = Math.abs(d)
        out[ch][i] = v * c[1]
        if (a > 0.5 && a - Math.abs(v) > most * a) most = 1 - Math.abs(v) / a
      }
    }
    const db = most > 0 ? -20 * Math.log10(1 - most) : 0
    if (db > this.reduction) this.reduction = db
  }
}

export const UNIT_CORES = { gate: GateCore, leveler: LevelerCore, tilt: TiltCore, bands8: Bands8Core, transient: TransientCore, clip: ClipCore }

// Fields the classes set in their constructors (see the end of dsp.ts)
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface GateCore { [k: string]: any }
export interface LevelerCore { [k: string]: any }
export interface TiltCore { [k: string]: any }
export interface Bands8Core { [k: string]: any }
export interface TransientCore { [k: string]: any }
export interface ClipCore { [k: string]: any }
