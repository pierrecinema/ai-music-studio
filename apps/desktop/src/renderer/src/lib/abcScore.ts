// Scores in ABC notation, as ACE Music v1 Flash writes and follows them: read into notes (beats = quarter notes) and written back after
// the notes were edited in the Studio. Understood: voices, bars, changes of metre and key, ties, chords, triplets, dotted pairs, rests,
// chord names and part names ("% verse"). Repeats are played once. Written back on a grid of sixteenths, the grid of the model.

export interface ScoreNote { pitch: number; startTime: number; duration: number }
export interface ScoreVoice { id: string; name: string; notes: ScoreNote[]; spec?: string }      // spec: its V: line as written
export interface ScoreChord { beat: number; name: string }
export interface AbcScore {
  bpm: number
  key: string                                   // as written: "Bb", "F#m"
  bars: number[]                                // where each bar starts, and the end of the last one
  metres: Array<{ beat: number; text: string }>
  parts: Array<{ beat: number; text: string }>
  voices: ScoreVoice[]
  chords: ScoreChord[]
  chordVoice: string                            // the voice that carries the chord names
  length: number                                // beats
}

const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const ACC: Record<string, number> = { __: -2, _: -1, '=': 0, '^': 1, '^^': 2 }
const MODES: Record<string, number> = { '': 0, maj: 0, ion: 0, m: -3, min: -3, aeo: -3, dor: -2, phr: -4, lyd: 1, mix: -1, loc: -5 }
const FIFTHS: Record<string, number> = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 }

/** the sharps (+) or flats (-) of a key */
export function keyFifths(key: string): number {
  const m = /^\s*([A-G])([#b♯♭]?)\s*([A-Za-z]*)/.exec(key)
  if (!m) return 0
  const mode = m[3] === 'm' ? 'm' : m[3].toLowerCase().slice(0, 3)
  return FIFTHS[m[1]] + (m[2] === '#' || m[2] === '♯' ? 7 : m[2] ? -7 : 0) + (MODES[mode] ?? 0)
}

function signature(key: string): Record<string, number> {
  const n = keyFifths(key), out: Record<string, number> = {}
  for (let i = 0; i < Math.min(7, Math.abs(n)); i++) out[n > 0 ? 'FCGDAEB'[i] : 'BEADGCF'[i]] = n > 0 ? 1 : -1
  return out
}

const fraction = (s: string): number => { const m = /^\s*(\d+)\s*\/\s*(\d+)/.exec(s); return m ? Number(m[1]) / Number(m[2]) : 0 }

/** the beats of a bar: "4/4" -> 4, "6/8" -> 3 */
export function metreBeats(text: string): number {
  const t = text.trim()
  return t === 'C' || t === 'C|' ? 4 : fraction(t) * 4 || 4
}

function lengthOf(s: string): number {
  const m = /^(\d*)(\/*)(\d*)$/.exec(s)
  if (!m) return 1
  const n = m[1] ? Number(m[1]) : 1
  return m[2] ? n / (m[3] ? Number(m[3]) : 2 ** m[2].length) : n
}

function tempo(s: string): number {
  const m = /(\d+\s*\/\s*\d+)\s*=\s*([\d.]+)/.exec(s)
  if (m) return Number(m[2]) * fraction(m[1]) * 4
  const n = /([\d.]+)/.exec(s)
  return n ? Number(n[1]) : 0
}

interface Voice extends ScoreVoice { t: number; bars: number[]; beats: number; key: Record<string, number>; bar: Record<string, number>; ties: Array<{ at: string; note: ScoreNote }> }

const TOKEN = new RegExp([
  '"(?<text>[^"]*)"', '(?<skip>![^!]*!|\\{[^}]*\\})', '\\[(?<field>[A-Za-z]):(?<value>[^\\]]*)\\]', '\\((?<tuplet>\\d)(?::(?<in>\\d*))?(?::(?<of>\\d*))?',
  '\\[(?<chord>(?:[_^=]*[A-Ga-g][,\']*[\\d/]*-?)+)\\](?<clen>[\\d/]*)(?<ctie>-?)', '(?<acc>[_^=]*)(?<letter>[A-Ga-g])(?<marks>[,\']*)(?<len>[\\d/]*)(?<tie>-?)',
  '(?<rest>[zx])(?<rlen>[\\d/]*)', '(?<long>[ZX])(?<count>\\d*)', '(?<barline>\\[?\\|[|\\]:]*\\d*|:+\\|?:*)', '(?<broken>>+|<+)',
].join('|'), 'g')

export function parseAbc(source: string): AbcScore {
  const voices = new Map<string, Voice>()
  const metres: AbcScore['metres'] = [], parts: AbcScore['parts'] = [], chords: ScoreChord[] = []
  let bpm = 0, unit = 1 / 8, key = 'C', body = false, metre = '4/4', chordVoice = ''
  let v: Voice | null = null
  const voice = (spec: string): Voice => {
    const id = /^\s*(\S+)/.exec(spec)?.[1] ?? '1'
    let x = voices.get(id)
    if (!x) {
      x = { id, name: id, notes: [], t: 0, bars: [0], beats: metreBeats(metre), key: signature(key), bar: {}, ties: [] }
      voices.set(id, x)
    }
    const name = /name="([^"]*)"/.exec(spec)?.[1]
    if (name) { x.name = name; x.spec ??= spec.trim() }
    return x
  }
  const cur = (): Voice => (v ??= voices.values().next().value ?? voice('1'))
  const endBar = (x: Voice): void => { if (x.t > x.bars[x.bars.length - 1] + 1e-6) x.bars.push(x.t); x.bar = {} }
  const field = (name: string, value: string): void => {
    if (name === 'V') { v = voice(value); return }
    if (name === 'L') unit = fraction(value) || unit
    else if (name === 'Q') { if (!bpm) bpm = tempo(value) }
    else if (name === 'K') {
      if (!body) { key = value.trim(); for (const x of voices.values()) x.key = signature(key) } else { const x = cur(); x.key = signature(value); x.bar = {} }
    } else if (name === 'M') {
      if (!body) { metre = value.trim(); for (const x of voices.values()) x.beats = metreBeats(metre) } else {
        const x = cur()
        x.beats = metreBeats(value)
        if (!metres.some((m) => Math.abs(m.beat - x.t) < 1e-6)) metres.push({ beat: x.t, text: value.trim() })
      }
    }
  }
  const pitchOf = (x: Voice, acc: string, letter: string, marks: string): number => {
    const up = letter.toUpperCase()
    let octave = letter === up ? 0 : 1
    for (const c of marks) octave += c === "'" ? 1 : -1
    const at = up + octave
    if (acc) x.bar[at] = ACC[acc] ?? 0
    const tied = acc ? [] : x.ties.filter((k) => k.at === at)          // a tie carries its sign over the bar line
    return tied.length === 1 ? tied[0].note.pitch : 60 + 12 * octave + NATURAL[up] + (x.bar[at] ?? x.key[up] ?? 0)
  }

  for (const raw of source.split(/\r?\n/)) {
    if (/^\s*%[^%]/.test(raw) && body) {
      const text = raw.trim().slice(1).trim()
      if (text) parts.push({ beat: Math.max(0, ...[...voices.values()].map((x) => x.t)), text })
      continue
    }
    const line = raw.replace(/%.*$/, '')
    const head = /^\s*([A-Za-z]):(.*)$/.exec(line)
    if (head) {
      if (head[1] !== 'w' && head[1] !== 'W') field(head[1], head[2])
      if (head[1] === 'K' && !body) { body = true; v = null; metres.unshift({ beat: 0, text: metre }) }
      continue
    }
    if (!body) continue
    let tupletLeft = 0, tupletBy = 1, broken = 0
    let last: { voice: Voice; notes: ScoreNote[]; start: number; length: number } | null = null
    TOKEN.lastIndex = 0
    for (const m of line.matchAll(TOKEN)) {
      const g = m.groups!
      if (g.field) { field(g.field, g.value); last = null; continue }
      const x = cur()
      if (g.text !== undefined) {
        if (/^[A-G]/.test(g.text)) {
          chordVoice ||= x.id
          if (!chords.some((c) => Math.abs(c.beat - x.t) < 1e-6)) chords.push({ beat: x.t, name: g.text })
        }
      } else if (g.tuplet) {
        const n = Number(g.tuplet), into = Number(g.in) || ({ 2: 3, 3: 2, 4: 3, 6: 2, 8: 3 } as Record<number, number>)[n] || 2
        tupletLeft = Number(g.of) || n; tupletBy = into / n
      } else if (g.broken) {
        // a>b: the first one is longer by half, the second one shorter by half
        if (!last) continue
        const k = 2 ** -g.broken.length, by = g.broken[0] === '>' ? 2 - k : k
        const d = last.length * (by - 1)
        for (const n of last.notes) n.duration += d
        last.voice.t += d; broken = 2 - by; last = null
      } else if (g.barline) {
        endBar(x); last = null
      } else if (g.long) {
        for (let i = 0; i < (Number(g.count) || 1); i++) { x.t += x.beats; endBar(x) }
        last = null
      } else if (g.letter || g.chord || g.rest) {
        let length = lengthOf(g.letter ? g.len : g.chord ? g.clen : g.rlen) * unit * 4
        if (tupletLeft > 0) { length *= tupletBy; tupletLeft-- }
        if (broken) { length *= broken; broken = 0 }
        const heads = g.letter ? [[g.acc, g.letter, g.marks, '', g.tie]]
          : g.chord ? [...g.chord.matchAll(/([_^=]*)([A-Ga-g])([,']*)([\d/]*)(-?)/g)].map((c) => [c[1], c[2], c[3], c[4], c[5] || g.ctie]) : []
        const made: ScoreNote[] = [], ties: Voice['ties'] = []
        for (const [acc, letter, marks, own, tie] of heads) {
          const pitch = pitchOf(x, acc, letter, marks)
          const d = own ? length * lengthOf(own) : length
          const held = x.ties.find(({ note: n }) => n.pitch === pitch && Math.abs(n.startTime + n.duration - x.t) < 1e-6)?.note
          const note = held ?? { pitch, startTime: x.t, duration: 0 }
          note.duration += d
          if (!held) x.notes.push(note)
          made.push(note)
          if (tie) { const up = letter.toUpperCase(); let o = letter === up ? 0 : 1; for (const c of marks) o += c === "'" ? 1 : -1; ties.push({ at: up + o, note }) }
        }
        x.ties = ties
        last = { voice: x, notes: made, start: x.t, length }
        x.t += length
      }
    }
  }
  const all = [...voices.values()]
  for (const x of all) endBar(x)
  const bars = all.reduce<number[]>((a, x) => (x.bars.length > a.length ? x.bars : a), [0])
  return {
    bpm: bpm || 120, key, bars, metres, parts, chords: chords.sort((a, b) => a.beat - b.beat), chordVoice: chordVoice || (all[0]?.id ?? ''),
    voices: all.map(({ id, name, notes, spec }) => ({ id, name, notes, spec })), length: bars[bars.length - 1],
  }
}

// ── writing ──────────────────────────────────────────────────────────────────

const SIZES = [16, 12, 8, 6, 4, 3, 2, 1]          // lengths a single note or rest can have, in sixteenths

function spell(pitch: number, sig: Record<string, number>, flats: boolean): [string, number, number] {
  const pc = ((pitch % 12) + 12) % 12
  let best: [string, number] | null = null
  for (const [l, n] of Object.entries(NATURAL)) if ((n + (sig[l] ?? 0) + 12) % 12 === pc) best = [l, sig[l] ?? 0]
  if (!best) for (const [l, n] of Object.entries(NATURAL)) if (n === pc) best = [l, 0]
  if (!best) for (const [l, n] of Object.entries(NATURAL)) if ((n + (flats ? 11 : 1)) % 12 === pc) best = [l, flats ? -1 : 1]
  const [letter, acc] = best!
  return [letter, acc, Math.round((pitch - 60 - NATURAL[letter] - acc) / 12)]
}

/** The score as ABC again. Every voice may hold chords; notes are put on sixteenths. sheet: to be drawn, with a rest in every empty bar. */
export function writeAbc(s: AbcScore, sheet = false): string {
  const sig = signature(s.key), flats = keyFifths(s.key) < 0
  const q = (beat: number): number => Math.round(beat * 4)
  // bars: those of the score, and more of the same size when the notes go on
  const bars = s.bars.map(q)
  const end = Math.max(0, ...s.voices.flatMap((v) => v.notes.map((n) => q(n.startTime + n.duration))))
  const size = Math.max(1, q(metreBeats(s.metres[s.metres.length - 1]?.text ?? '4/4')))
  while (bars[bars.length - 1] < end || bars.length < 2) bars.push(bars[bars.length - 1] + size)
  const metreAt = new Map(s.metres.map((m) => [q(m.beat), m.text])), partAt = new Map(s.parts.map((p) => [q(p.beat), p.text]))
  const chordAt = new Map(s.chords.map((c) => [q(c.beat), c.name]))
  const first = s.metres[0]?.text ?? '4/4'

  let metre = first
  const full = bars.map((b) => q(metreBeats(metre = metreAt.get(b) ?? metre)))
  const voiceBars = s.voices.map((v) => {
    const notes = v.notes.map((n) => ({ pitch: n.pitch, a: q(n.startTime), b: Math.max(q(n.startTime) + 1, q(n.startTime + n.duration)) }))
      .sort((x, y) => x.a - y.a || x.pitch - y.pitch)
    // the same key struck again ends the note before it
    const open = new Map<number, { a: number; b: number }>()
    for (const n of notes) { const o = open.get(n.pitch); if (o && o.b > n.a) o.b = n.a; open.set(n.pitch, n) }
    const real = notes.filter((n) => n.b > n.a)
    let held: string[] = []          // notes tied into what comes next: another note on the same line then needs its sign
    return bars.slice(0, -1).map((from, i) => {
      const to = bars[i + 1], acc: Record<string, number> = {}
      const carried = held.map((h) => h.split(' ')[0])          // some readers forget the sign of a note tied into the bar
      const here = real.filter((n) => n.a < to && n.b > from)
      const names = v.id === s.chordVoice ? [...chordAt.keys()].filter((c) => c >= from && c < to) : []
      if (!here.length && !names.length && to - from === full[i]) return sheet ? `z${to - from}` : 'Z'      // a whole bar of rest
      const cuts = [...new Set([from, to, ...names, ...here.flatMap((n) => [n.a, n.b])])].filter((c) => c >= from && c <= to).sort((a, b) => a - b)
      let out = ''
      for (let k = 0; k + 1 < cuts.length; k++) {
        let at = cuts[k]
        const sounding = here.filter((n) => n.a <= at && n.b > at)
        if (names.includes(at)) out += `"${chordAt.get(at)}"`
        for (let left = cuts[k + 1] - at; left > 0;) {
          const len = SIZES.find((x) => x <= left)!
          left -= len; at += len
          const num = len === 1 ? '' : String(len)
          const before = held
          held = []
          const heads = sounding.map((n) => {
            const [letter, a, octave] = spell(n.pitch, sig, flats)
            const seat = letter + octave
            const other = before.some((h) => h.startsWith(`${seat} `) && h !== `${seat} ${a}`) || (a !== (sig[letter] ?? 0) && carried.includes(seat))
            const sign = (acc[seat] ?? sig[letter] ?? 0) === a && !other ? '' : a < 0 ? '_' : a > 0 ? '^' : '='
            acc[seat] = a
            if (n.b > at) held.push(`${seat} ${a}`)
            const body = octave > 0 ? letter.toLowerCase() + "'".repeat(octave - 1) : letter + ','.repeat(-octave)
            return { text: sign + body, tie: n.b > at ? '-' : '' }
          })
          out += !heads.length ? `z${num}` : heads.length === 1 ? heads[0].text + num + heads[0].tie
            : `[${heads.map((h) => h.text + (heads.every((x) => x.tie) ? '' : h.tie)).join('')}]${num}${heads.every((x) => x.tie) ? '-' : ''}`
        }
      }
      return out
    })
  })

  const lines = ['X:1', 'T:', `M:${first}`, 'L:1/16', `Q:1/4=${Math.round(s.bpm)}`, ...s.voices.map((v) => v.spec && !sheet ? `V: ${v.spec}` : `V: ${v.id} clef=treble name="${v.name.replace(/"/g, '')}"${sheet ? ' snm=""' : ''}`), `K:${s.key}`]
  for (let i = 0; i + 1 < bars.length;) {
    // up to four bars of every voice, then the next ones; a new part or metre starts a new line
    let j = i + 1
    while (j - i < 4 && j + 1 < bars.length && !metreAt.has(bars[j]) && !partAt.has(bars[j])) j++
    if (partAt.has(bars[i])) lines.push(`% ${partAt.get(bars[i])}`)
    s.voices.forEach((v, k) => {
      lines.push(`V: ${v.id}`)
      if (i > 0 && metreAt.has(bars[i])) lines.push(`M:${metreAt.get(bars[i])}`)
      let out = '', rests = 0
      const flush = (): void => { if (rests) out += `Z${rests > 1 ? rests : ''}|`; rests = 0 }
      for (const b of voiceBars[k].slice(i, j)) { if (b === 'Z') rests++; else { flush(); out += `${b}|` } }
      flush()
      lines.push(out)
    })
    i = j
  }
  return lines.join('\n') + '\n'
}

// ── chord names ──────────────────────────────────────────────────────────────

const SHAPES: Array<[string, number[]]> = [
  ['', [0, 4, 7]], ['m', [0, 3, 7]], ['7', [0, 4, 7, 10]], ['maj7', [0, 4, 7, 11]], ['m7', [0, 3, 7, 10]], ['dim', [0, 3, 6]], ['aug', [0, 4, 8]], ['sus4', [0, 5, 7]],
  ['sus2', [0, 2, 7]], ['6', [0, 4, 7, 9]], ['m6', [0, 3, 7, 9]], ['m7b5', [0, 3, 6, 10]], ['dim7', [0, 3, 6, 9]], ['7sus4', [0, 5, 7, 10]], ['add9', [0, 2, 4, 7]],
  ['9', [0, 2, 4, 7, 10]], ['maj9', [0, 2, 4, 7, 11]], ['m9', [0, 2, 3, 7, 10]], ['mmaj7', [0, 3, 7, 11]], ['5', [0, 7]],
]
const ALIAS: Record<string, string> = { maj: '', M: '', min: 'm', M7: 'maj7', min7: 'm7', '-7': 'm7', o: 'dim', '°': 'dim', o7: 'dim7', '+': 'aug', sus: 'sus4', 'ø': 'm7b5', ø7: 'm7b5', min6: 'm6' }
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

const pc = (name: string): number => (NATURAL[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? 11 : 0)) % 12

/** the notes of a chord name: the bass around C2, the chord around C4; null when it is no chord name */
export function chordPitches(name: string): number[] | null {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(name.trim())
  if (!m) return null
  const q = ALIAS[m[2]] ?? m[2]
  const shape = (SHAPES.find(([n]) => n === q) ?? SHAPES.find(([n]) => n === (/^(m|min)(?!aj)/.test(q) ? 'm' : /^dim/.test(q) ? 'dim' : '')))![1]
  const root = pc(m[1])
  return [36 + pc(m[3] ?? m[1]), ...shape.map((i) => 60 + ((root + i) % 12)).sort((a, b) => a - b)]
}

/** the name of a chord played in the Studio: the lowest note is the bass; null when the notes form none of the known chords */
export function chordOf(pitches: number[], key = 'C'): string | null {
  if (!pitches.length) return null
  const names = keyFifths(key) < 0 ? FLAT : SHARP
  const bass = Math.min(...pitches) % 12, set = [...new Set(pitches.map((p) => p % 12))]
  // Am7/G and C6/G are the same notes: the usual names come first
  for (const shapes of [SHAPES.filter(([n]) => !/^(6|m6|sus2)$/.test(n)), SHAPES]) for (const root of [bass, ...set.filter((p) => p !== bass)]) {
    const has = (notes: number[]): string | undefined => {
      const rel = notes.map((p) => (p - root + 12) % 12).sort((a, b) => a - b).join()
      return shapes.find(([, s]) => s.join() === rel)?.[0]
    }
    const q = has(set) ?? (root !== bass ? has(set.filter((p) => p !== bass)) : undefined)
    if (q !== undefined) return names[root] + q + (root === bass ? '' : `/${names[bass]}`)
  }
  return null
}
