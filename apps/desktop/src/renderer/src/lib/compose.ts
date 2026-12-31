// Short ways to write music for the AI assistant: chords as text ("Am F C G") become voiced notes in a playing style,
// drums and riffs are written as steps ("x---x---"), melodies as text ("A4:1 C5:0.5 -:0.5"). An AI that has to write
// every note as numbers needs many words for it and makes more mistakes.
import { DRUM, chordTones, type BandNote, type Chord } from './band'

const PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 }

/** "C4" = 60, "F#3", "Bb2", or a MIDI number */
export function pitchOf(text: string): number | null {
  const s = text.trim()
  if (/^\d{1,3}$/.test(s)) return Number(s) <= 127 ? Number(s) : null
  const m = /^([A-Ha-h])([#b♯♭]?)(-?\d)$/.exec(s)
  if (!m) return null
  const p = PC[m[1].toLowerCase()] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0) + (Number(m[3]) + 1) * 12
  return p >= 0 && p <= 127 ? p : null
}

/** "A4:1 C5:0.5 -:0.5 | E4+G4:2": note(s) and length in beats; - is a rest, | only for reading, ! after the length: louder */
export function notesFromText(text: string, velocity = 96): { notes: BandNote[]; length: number; bad: string[] } {
  const notes: BandNote[] = [], bad: string[] = []
  let beat = 0, last = 1
  for (const tok of text.replace(/\|/g, ' ').split(/[\s,]+/).filter(Boolean)) {
    const m = /^([^:]+)(?::([\d.]+))?(!?)$/.exec(tok)
    const len = m?.[2] ? Number(m[2]) : last
    if (!m || !(len > 0)) { bad.push(tok); continue }
    last = len
    if (!/^(-|r|rest)$/i.test(m[1])) for (const x of m[1].split('+')) {
      const pitch = pitchOf(x)
      if (pitch === null) bad.push(x); else notes.push({ pitch, startTime: beat, duration: len * 0.97, velocity: Math.min(127, velocity + (m[3] ? 20 : 0)) })
    }
    beat += len
  }
  return { notes, length: beat, bad }
}

const DRUM_WORDS: Record<string, number> = {
  ...DRUM, bd: DRUM.kick, bassdrum: DRUM.kick, sd: DRUM.snare, hh: DRUM.hat, hihat: DRUM.hat, closedhat: DRUM.hat, ch: DRUM.hat, oh: DRUM.open, openhat: DRUM.open,
  tom: DRUM.tomMid, lowtom: DRUM.tomLow, midtom: DRUM.tomMid, hightom: DRUM.tomHigh, cymbal: DRUM.crash, tambourine: DRUM.tamb, rimshot: DRUM.rim, floortom: DRUM.floor,
}
const drumKeys = Object.fromEntries(Object.entries(DRUM_WORDS).map(([k, v]) => [k.toLowerCase(), v])) as Record<string, number>
export const DRUM_LANES = Object.keys(DRUM)

/** steps per lane: x = hit, X = accent, o = soft, _ = hold the note, anything else = rest. A lane is a drum or a note ("C2") */
export function patternNotes(lanes: Record<string, string>, stepBeats: number, beats: number): { notes: BandNote[]; bad: string[] } {
  const notes: BandNote[] = [], bad: string[] = []
  for (const [name, raw] of Object.entries(lanes)) {
    const pitch = pitchOf(name) ?? drumKeys[name.toLowerCase().replace(/[\s_-]/g, '')]
    const steps = String(raw).replace(/[\s|]/g, '')
    if (pitch === undefined || !steps) { bad.push(name); continue }
    for (let i = 0; i * stepBeats < beats - 1e-6; i++) {
      const c = steps[i % steps.length]
      if (c !== 'x' && c !== 'X' && c !== 'o') continue
      let n = 1
      while (steps[(i + n) % steps.length] === '_' && n < steps.length) n++
      notes.push({ pitch, startTime: i * stepBeats, duration: Math.min(n * stepBeats * 0.95, beats - i * stepBeats), velocity: c === 'X' ? 120 : c === 'o' ? 62 : 98 })
    }
  }
  return { notes: notes.sort((a, b) => a.startTime - b.startTime || a.pitch - b.pitch), bad }
}

export const CHORD_RHYTHMS = ['held', 'half', 'quarters', 'eighths', 'offbeat', 'stabs', 'arp_up', 'arp_down', 'arp_updown', 'broken'] as const
export type ChordRhythm = (typeof CHORD_RHYTHMS)[number]

/** the notes of every chord close to those of the chord before it, as a pianist would play them */
export function voicings(chords: Chord[], centre = 60): number[][] {
  let prev: number[] | null = null
  return chords.map((c) => {
    const tones = chordTones(c)
    let best: number[] = [], cost = Infinity
    for (let inv = 0; inv < tones.length; inv++) for (let oct = -2; oct <= 2; oct++) {
      const order = [...tones.slice(inv), ...tones.slice(0, inv)]
      const v: number[] = []
      for (const pc of order) { let p: number = v.length ? v[v.length - 1] + 1 : Math.floor(centre / 12) * 12 + oct * 12; while (((p % 12) + 12) % 12 !== pc) p++; v.push(p) }
      const mid = v.reduce((a, x) => a + x, 0) / v.length
      const far = prev ? v.reduce((a, x) => a + Math.min(...prev!.map((y) => Math.abs(x - y))), 0) / v.length : 0
      const k = far * 1.5 + Math.abs(mid - centre) * (prev ? 0.35 : 1)
      if (k < cost && v[0] >= 24 && v[v.length - 1] <= 108) { cost = k; best = v }
    }
    prev = best
    return best
  })
}

/** the chords played in a style; `bass`: the root an octave or two below as well */
export function playChords(chords: Chord[], rhythm: ChordRhythm, o: { centre?: number; velocity?: number; bass?: boolean } = {}): BandNote[] {
  const vel = o.velocity ?? 84, out: BandNote[] = []
  const v = voicings(chords, o.centre ?? 60)
  chords.forEach((c, i) => {
    const hit = (at: number, len: number, louder = 0): void => {
      if (at >= c.length - 1e-6) return
      for (const p of v[i]) out.push({ pitch: p, startTime: c.beat + at, duration: Math.min(len, c.length - at), velocity: Math.max(1, Math.min(127, vel + louder)) })
    }
    if (o.bass) out.push({ pitch: 36 + c.root, startTime: c.beat, duration: c.length * 0.98, velocity: Math.min(127, vel + 6) })
    if (rhythm === 'held') hit(0, c.length * 0.98)
    else if (rhythm === 'half') for (let b = 0; b < c.length; b += 2) hit(b, 1.9)
    else if (rhythm === 'quarters') for (let b = 0; b < c.length; b++) hit(b, 0.85, b % 2 ? -8 : 0)
    else if (rhythm === 'eighths') for (let b = 0; b < c.length; b += 0.5) hit(b, 0.42, b % 1 ? -14 : 0)
    else if (rhythm === 'offbeat') for (let b = 0.5; b < c.length; b++) hit(b, 0.35)
    else if (rhythm === 'stabs') for (let b = 0; b < c.length; b += 4) for (const at of [0, 0.75, 1.5, 2.5, 3.25]) hit(b + at, 0.22, at === 0 ? 8 : 0)
    else {
      const up = v[i], order = rhythm === 'arp_down' ? [...up].reverse() : rhythm === 'arp_updown' ? [...up, ...up.slice(1, -1).reverse()] : rhythm === 'broken' ? [up[0], up[up.length - 1], up[1], up[up.length - 1]] : up
      const step = rhythm === 'broken' ? 0.5 : 0.25
      for (let k = 0; k * step < c.length - 1e-6; k++) out.push({ pitch: order[k % order.length], startTime: c.beat + k * step, duration: Math.min(step * 0.95, c.length - k * step), velocity: Math.max(1, vel - (k % 4 ? 10 : 0)) })
    }
  })
  return out.sort((a, b) => a.startTime - b.startTime || a.pitch - b.pitch)
}

// how well the notes fit each key (Krumhansl's profiles)
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
export function keyOfNotes(notes: Array<{ pitch: number; duration: number }>): { root: number; mode: 'major' | 'minor'; sure: number } | null {
  const w = new Array(12).fill(0) as number[]
  for (const n of notes) w[((n.pitch % 12) + 12) % 12] += Math.min(4, n.duration)
  if (w.every((x) => x === 0)) return null
  const corr = (prof: number[], r: number): number => {
    const a = w.map((_, i) => w[(i + r) % 12]), ma = a.reduce((x, y) => x + y, 0) / 12, mb = prof.reduce((x, y) => x + y, 0) / 12
    let n = 0, da = 0, db = 0
    for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (prof[i] - mb); da += (a[i] - ma) ** 2; db += (prof[i] - mb) ** 2 }
    return da > 0 ? n / Math.sqrt(da * db) : 0
  }
  const all = [...Array(12).keys()].flatMap((r) => [{ root: r, mode: 'major' as const, sure: corr(MAJOR, r) }, { root: r, mode: 'minor' as const, sure: corr(MINOR, r) }])
  return all.sort((a, b) => b.sure - a.sure)[0]
}

export const SHAPES = ['fade_in', 'fade_out', 'ramp', 'swell', 'pulse', 'wave', 'gate', 'set'] as const
export type Shape = (typeof SHAPES)[number]
/** the points of an automation shape between two beats; `every`: length of one pulse / wave / gate in beats */
export function shapePoints(shape: Shape, from: number, to: number, lo: number, hi: number, every = 1): Array<{ beat: number; value: number }> {
  const pts: Array<{ beat: number; value: number }> = []
  const len = to - from
  const ease = (a: number, b: number, n: number, f: (x: number) => number): void => { for (let i = 0; i <= n; i++) pts.push({ beat: from + (len * i) / n, value: a + (b - a) * f(i / n) }) }
  if (shape === 'set') return [{ beat: from, value: hi }, { beat: to, value: hi }]
  if (shape === 'ramp') return [{ beat: from, value: lo }, { beat: to, value: hi }]
  if (shape === 'fade_in') ease(lo, hi, 8, (x) => x * x)
  else if (shape === 'fade_out') ease(hi, lo, 8, (x) => 1 - (1 - x) * (1 - x))
  else if (shape === 'swell') { pts.push({ beat: from, value: lo }, { beat: from + len / 2, value: hi }, { beat: to, value: lo }) }
  else {
    const step = Math.max(0.125, every)
    for (let b = from; b < to - 1e-6; b += step) {
      if (shape === 'pulse') pts.push({ beat: b, value: lo }, { beat: Math.min(to, b + step * 0.6), value: hi }, { beat: Math.min(to, b + step - 0.01), value: hi })      // ducks on every beat, as a sidechain does
      else if (shape === 'gate') pts.push({ beat: b, value: hi }, { beat: Math.min(to, b + step / 2 - 0.01), value: hi }, { beat: Math.min(to, b + step / 2), value: lo }, { beat: Math.min(to, b + step - 0.01), value: lo })
      else for (let i = 0; i < 8 && b + (step * i) / 8 < to; i++) pts.push({ beat: b + (step * i) / 8, value: lo + (hi - lo) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 8)) })
    }
    if (shape === 'wave') pts.push({ beat: to, value: lo })
  }
  return pts
}
