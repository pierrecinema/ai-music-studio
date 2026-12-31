import { biquadDb } from './biquadMag'
import type { EqParams, GeqParams } from './chain'
import { GEQ_FREQS, GEQ_FREQS_34, GEQ_Q, geqFreqs } from './chain'

/** The curve (dB) of the old 7-filter equalizer at the given frequencies. */
export function eqCurveDb(p: EqParams, freqs: ArrayLike<number>, sr = 48000): number[] {
  const total = new Array<number>(freqs.length).fill(0)
  const add = (kind: Parameters<typeof biquadDb>[0], f: number, q: number, g: number): void => {
    const r = biquadDb(kind, f, q, g, freqs, sr)
    for (let i = 0; i < total.length; i++) total[i] += r[i]
  }
  if (p.lowCut > 0) add('highpass', p.lowCut, 0.7071, 0)
  add('lowshelf', p.lowF, 0.7071, p.lowG)
  add('peaking', p.p1F, p.p1Q, p.p1G); add('peaking', p.p2F, p.p2Q, p.p2G); add('peaking', p.p3F, p.p3Q, p.p3G)
  add('highshelf', p.highF, 0.7071, p.highG)
  if (p.highCut > 0) add('lowpass', Math.min(p.highCut, sr / 2 - 1), 0.7071, 0)
  return total
}

/** The curve (dB) of the equalizer with faders: its 12 or 34 bell filters in a row. */
export function geqCurveDb(p: GeqParams, freqs: ArrayLike<number>, sr = 48000): number[] {
  const total = new Array<number>(freqs.length).fill(0)
  geqFreqs(p.g).forEach((f, i) => {
    if (Math.abs(p.g[i] ?? 0) < 1e-6) return
    const r = biquadDb('peaking', f, p.q, p.g[i], freqs, sr)
    for (let k = 0; k < total.length; k++) total[k] += r[k]
  })
  return total
}

/** The fader values that give a curve (dB at the band frequencies) as closely as the bells allow: a few rounds of
 *  correcting each fader by what is still missing at its frequency (the neighbouring bells overlap). */
export function fitGeq(targetDb: (f: number) => number, q: number, range = 12, freqs = GEQ_FREQS): number[] {
  const want = freqs.map((f) => targetDb(f))
  let g = want.slice()
  for (let round = 0; round < (freqs.length > 12 ? 20 : 8); round++) {
    const cur = geqCurveDb({ g, q, outDb: 0 }, freqs)
    g = g.map((v, i) => Math.max(-range, Math.min(range, v + (want[i] - cur[i]) * (freqs.length > 12 ? 0.6 : 0.8))))
  }
  return g.map((v) => Math.round(v * 10) / 10 || 0)
}

/** the same curve with the other number of bands (from 34 to 12 only its rough shape is left) */
export function withBands(p: GeqParams, bands: 12 | 34): GeqParams {
  if (geqFreqs(p.g).length === bands) return p
  // nothing was moved since the last change: exactly the faders from before
  if (p.was && geqFreqs(p.was.g).length === bands && p.was.now.every((v, i) => v === p.g[i])) return { g: p.was.g, q: p.was.q, outDb: p.outDb, was: { g: p.g, q: p.q, now: p.was.g } }
  const q = GEQ_Q[bands], g = fitGeq((f) => geqCurveDb(p, [f])[0], q, 12, bands === 34 ? GEQ_FREQS_34 : GEQ_FREQS)
  return { g, q, outDb: p.outDb, was: { g: p.g, q: p.q, now: g } }
}

/** the equalizer with `add` (dB for each of the 12 bands) on top of what is set, whatever its number of bands */
export function addToGeq(p: GeqParams, add: number[]): number[] {
  const more = geqFreqs(p.g).length === 12 ? add : withBands({ g: add, q: GEQ_Q[12], outDb: 0 }, 34).g
  return p.g.map((v, i) => Math.round(Math.max(-12, Math.min(12, v + (more[i] ?? 0))) * 10) / 10)
}

// The presets, for the 12 bands (30 60 120 250 500 1k 2k 3.5k 6k 10k 14k 18k). Gentle on purpose: they shape a finished mix.
export const GEQ_PRESETS: Array<[string, number[]]> = [
  ['Flat', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Warm', [2, 2.5, 2, 1, 0, 0, -0.5, -1, -1.5, -2, -2.5, -3]],
  ['Bright', [-1, -1, 0, 0, 0, 0, 1, 2, 3, 3.5, 3, 2]],
  ['Vocal', [-8, -5, -2, 0, 0, 0.5, 1.5, 3, 2, 1, 0, 0]],
  ['Techno', [3, 4, 2, -1, -2.5, -1, 0, 1.5, 2.5, 3, 2, 1]],
  ['House', [2, 3.5, 2, -0.5, -1.5, -0.5, 0.5, 1, 1.5, 2.5, 2.5, 1.5]],
  ['Trance', [2, 3, 1.5, -1, -2, -0.5, 1, 1.5, 2.5, 3.5, 3, 2]],
  ['Drum & bass', [3.5, 4, 1.5, -1, -2, -1, 0.5, 2, 3, 2.5, 2, 1]],
  ['Hip-hop', [3, 4, 2.5, 0, -1, -0.5, 0.5, 1, 1, 1.5, 1.5, 1]],
  ['Rock', [1, 2.5, 2, -0.5, -1.5, -0.5, 1, 2, 2, 2, 1.5, 1]],
  ['Metal', [0.5, 2, 1.5, -1.5, -3, -1, 1, 2.5, 3, 2, 1, 0.5]],
  ['Pop', [0.5, 1.5, 1, -0.5, -1, 0, 1, 2, 1.5, 2, 2, 1.5]],
  ['Soul', [1.5, 2.5, 2, 1, 0, 0, 0.5, 0.5, 0, 0.5, 1, 1]],
  ['Funk', [0, 2, 2.5, 0, -1.5, 0, 1.5, 2.5, 1.5, 1, 1, 0.5]],
  ['Jazz', [0.5, 1, 1.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 1.5, 1]],
  ['Latin', [1, 2, 1.5, 0, -0.5, 0, 1, 1.5, 2, 2.5, 2, 1]],
  ['Reggae', [3, 3.5, 2.5, 0.5, 0, -0.5, 0, 0.5, 1, 0.5, 0, 0]],
  ['Classical', [0, 0.5, 0.5, 0, 0, 0, 0, -0.5, 0, 0.5, 1, 1]],
]
const wide = new Map<string, number[]>()
/** the fader values of a preset for 12 or 34 bands */
export function geqPreset(name: string, bands: number): number[] {
  const g = GEQ_PRESETS.find(([n]) => n === name)?.[1] ?? GEQ_PRESETS[0][1]
  if (bands !== 34) return g
  if (!wide.has(name)) wide.set(name, withBands({ g, q: GEQ_Q[12], outDb: 0 }, 34).g)
  return wide.get(name)!
}
