// Endless knobs (encoders) do not send where they stand but one step up or down: 1 and 127 (or 65 and 63, or 1 and 65). Read as a position
// that is "minimum" and "full" (owner, 1.1.2027: the knob only jumped between both). The kind is found from what the knob sends.
//   twos:   1, 2, 3 … up   127, 126 … down
//   offset: 65, 66 … up    63, 62 … down      (64 is no movement)
//   sign:   1, 2, 3 … up   65, 66 … down

export type Rel = 'twos' | 'offset' | 'sign'

/** what was seen of one knob so far. `mid`: it was in the middle of its way, so it sends its position */
export interface Seen { last: number | null; same: number; count: number; mid: boolean }
export const unseen = (): Seen => ({ last: null, same: 0, count: 0, mid: false })

const up = (v: number): boolean => v >= 1 && v <= 16
const down = (v: number): boolean => v >= 112
const near = (v: number): boolean => v >= 48 && v <= 80

/** the steps of one message: 3 = three up, -1 = one down */
export function stepsOf(kind: Rel, v: number): number {
  if (kind === 'twos') return v < 64 ? v : v - 128
  if (kind === 'offset') return v - 64
  return v < 64 ? v : 64 - v
}

/** does the knob send steps (the kind), or its position (null)? `wait`: not clear yet, better leave this message out than jump */
export function readKnob(s: Seen, v: number, known?: Rel | null): { kind: Rel | null; wait: boolean } {
  const last = s.last
  s.same = v === last ? s.same + 1 : 0
  s.last = v
  s.count++
  if (known) {
    const fits = known === 'twos' ? up(v) || down(v) : known === 'offset' ? near(v) : up(v) || (v >= 65 && v <= 80)
    if (fits) return { kind: known, wait: false }
    if (known === 'twos' && v >= 65 && v <= 67 && last !== null && up(last)) return { kind: 'sign', wait: false }
    if (known === 'offset' && up(v) && v <= 3 && last !== null && last >= 65) return { kind: 'sign', wait: false }
    s.mid = true                                            // it was a position after all
    return { kind: null, wait: false }
  }
  if (s.mid) return { kind: null, wait: false }
  if (v === 0 || (!up(v) && !down(v) && !near(v))) { s.mid = true; return { kind: null, wait: false } }
  if (last !== null) {
    if ((up(last) && down(v)) || (down(last) && up(v))) return { kind: 'twos', wait: false }              // no hand is that fast
    if ((last <= 3 && v >= 65 && v <= 67) || (v <= 3 && last >= 65 && last <= 67)) return { kind: 'sign', wait: false }
    if (s.same >= 1 && !near(v)) return { kind: 'twos', wait: false }                                      // a position is never sent twice
    if (s.same >= 3 && v !== 64) return { kind: 'offset', wait: false }
  }
  return { kind: null, wait: !near(v) && s.count < 4 }
}

/** turned fast, a knob goes further with every step: slow turning stays fine */
export const speedUp = (gapMs: number): number => (gapMs < 12 ? 3 : gapMs < 30 ? 2 : gapMs < 60 ? 1.4 : 1)
