// The other takes of the programmed drummer: grooves written as text, one or two bars of 16 steps per lane.
// Take 1 of a style is its groove in band.ts (GROOVES); takes 2, 3, … are the lines here, then they start again with other fills.
//   X loud · x normal · - quiet · ~ a roll (two 32nds) · . nothing · | only for the eye
// Lanes: k kick, s snare, c clap, r rim, h closed hat, p pedal hat, o open hat, y ride, z crash cymbal, t tambourine, m shaker, w cowbell,
//   C conga, L low conga, b bongo, 1 2 3 toms from high to low, f floor tom.  A "+" before a lane: only when the drummer plays hard.
import type { DrumStyle } from './band'

export const LANE_KEY: Record<string, [key: number, velocity: number]> = {
  k: [36, 114], s: [38, 113], c: [39, 104], r: [37, 88], h: [42, 84], p: [44, 68], o: [46, 82], y: [51, 88], z: [49, 92], t: [54, 60], m: [70, 58], w: [56, 72],
  C: [63, 84], L: [64, 86], b: [60, 74], 1: [50, 100], 2: [47, 100], 3: [45, 102], f: [41, 104],
}
const FOUR = 'k X...X...|X...X...', BACK = 's ....X...|....X...', CLAP = 'c ....X...|....X...', EIGHTHS = 'h X.x.X.x.|X.x.X.x.', OFF = 'o ..X...X.|..X...X.', SHAKE = 'm X-x-X-x-|X-x-X-x-'

export const MORE_GROOVES: Record<DrumStyle, string[][]> = {
  rock: [
    ['k X.....x.|X.x.....', BACK, EIGHTHS],
    ['k X..x..x.|.xX.....', 's ....X..-|.-..X...', 'h XxxxX.xx|XxxxX.xx'],
    ['k X.x.....|X.x..x..', BACK, 'o X...X...|X...X...', '+t x.x.x.x.|x.x.x.x.'],
    ['k X......x|..X.....', BACK, 'y X.x.X.x.|X.x.X.x.'],
    ['k X.....x.|..x...x.', 's ........|X.......', EIGHTHS],
    ['k X.....X.|..X.....', BACK, 'f x.x...x.|x.x...x.', 'p X...X...|X...X...'],
    ['k X..x....|X.....x.|X..x....|X.x...x.', BACK, 'h X.x.X.x.|X.x.X...', 'o ........|......x.'],
  ],
  pop: [
    [FOUR, BACK, 'h ..x...x.|..x...x.', '+t x.x.x.x.|x.x.x.x.'],
    ['k X.....x.|..X.....', BACK, 'h XxxxXxxx|XxxxXxxx'],
    ['k X..x..x.|..X.....', CLAP, EIGHTHS, 'r .......-|.-......'],
    ['k X.......|X.x.....', BACK, 'h X.x.X.x.|X.x.X...', 'o ........|......x.'],
    ['k X..x....|..x.....', 's ........|X.......', 'h x-x-x-x-|x-x-x-x-'],
    ['k X.....X.|X.....x.', 's ....X...|....X..-', 't x.x.x.x.|x.x.x.x.', 'h X...X...|X...X...'],
    ['k X..x..X.|...x..x.|X..x..X.|..x.....', CLAP, 'm x-x-x-x-|x-x-x-x-', 'r ......x.|........'],
  ],
  hiphop: [
    ['k X.x.....|..X.....', BACK, 'h X.x.X.x.|X.x.X.xx'],
    ['k X.......|.xX.....', 's ....X..-|....X...', EIGHTHS],
    ['k X..x....|..X..x..', 's ....X...|.-..X...', 'h X.x.X.xx|X.x.X.x.'],
    ['k X......x|..x....x', BACK, 'h X.x.X...|X.x.X.x.', 'o ......x.|........'],
    ['k X.....x.|..X.....|X.x.....|.xX.....', 's ....X...|....X..-', EIGHTHS],
    ['k X..x..x.|........', 'r ....X...|....X...', 'h x...x...|x...x..x', 'm ..x...x.|..x...x.'],
    ['k X.xx....|..X..x..', 's ....X..-|.-..X.-.', 'h XxxxXxxx|XxxxXxxx'],
  ],
  trap: [
    ['k X.....x.|......x.', 'c ........|X.......', 'h X.x.X.x.|X.x.X~x.'],
    ['k X..x....|....x..x', 'c ........|X.......', 'h XxxxXxxx|Xxx~Xxxx', '+o ......x.|........'],
    ['k X.....x.|..x.....|X..x..x.|......x.', 'c ........|X.......', 'h X.xxX.xx|X.xxX~~x'],
    ['k X.......|..x..x..', 'c ........|X.......', 's ........|x.......', 'h X..x..x.|X..x..x.', 'o ..............x.'],
    ['k X.x....x|...x....', 'c ........|X.......', 'h X.x.X.x.|~.x.X.~.', 'r ...x..x.|........'],
    ['k X.....x.|...x....|X..x....|..x.....', 's ........|X.......|........|....X...', 'h X..x..x.|X..x..x.|X..x..x.|X..x.~x.'],
    ['k X......x|......x.', 'c ........|X.......', 'h X...X...|X.x.X.~~', 'w ...x....|..x.....'],
  ],
  house: [
    [FOUR, CLAP, OFF, 'h xxxxxxxx|xxxxxxxx', 'r ...x..x.|...x....'],
    [FOUR, CLAP, 'h X.xxX.xx|X.xxX.xx', OFF, 's .......-|.....-..'],
    ['k X...X...|X...X.x.', 's ....X..-|.-..X...', 't ..x...x.|..x...x.', 'h xxxxxxxx|xxxxxxxx'],
    [FOUR, CLAP, 't x.xxx.xx|x.xxx.xx', 'o ..X.....|..X.....'],
    [FOUR, CLAP, OFF, 'C ..x..x..|..x..x..', 'L .......x|......xx'],
    [FOUR, 'r ....X...|....X..x', 'h ..X...X.|..X...X.', SHAKE],
    ['k X...X...|X...X...|X...X...|X...X..x', BACK, OFF, 'y x.x.x.x.|x.x.x.x.', '+c ....X...|....X...'],
  ],
  techhouse: [
    [FOUR, CLAP, 'h ..X...X.|..X...X.', 'r ..x..x..|x..x..x.', SHAKE],
    ['k X...X...|X...X..x', CLAP, OFF, 'C ...x..x.|...x..x.'],
    [FOUR, CLAP, 'w ..x....x|..x.....', 'h xxxxxxxx|xxxxxxxx', '+o ..x...x.|..x...x.'],
    [FOUR, 'c ....X...|....X...|....X...|....X..x', 'C ..xx..x.|..xx..x.', 'L ......-x|......-x', 'h ..X...X.|..X...X.'],
    [FOUR, CLAP, 's .-.-..-.|.-.-..-.', OFF, '+t x.x.x.x.|x.x.x.x.'],
    ['k X...X...|X...X...|X...X...|X...X.x.', CLAP, 'h ..X...X.|..X...X.', 'b x..x..x.|..x.x...'],
    [FOUR, 'r ....X..x|....X.x.', OFF, SHAKE, 'L ...x....|..x....x'],
  ],
  afrohouse: [
    [FOUR, SHAKE, 'C ..x...x.|x..x..x.', 'L ...x...x|...x...x', 'r X..x..x.|..x.x...'],
    [FOUR, 'c ....x...|....x...', '1 x..x..x.|........', 'f ........|x..x..x.', 'm X.x.X.x.|X.x.X.x.'],
    ['k X.....X.|....X...', 'c ....x...|....x...', SHAKE, 'C .x..x..x|..x..x..', 'L ......x.|......xx'],
    [FOUR, 'w X.X.xX.X|.X.xX.X.', 'C ..x..x..|..x..x..', 'm X.x.X.x.|X.x.X.x.'],
    [FOUR, 'b x..x..x.|x..x..xx', 't ..x...x.|..x...x.', 'L ...x....|......x.', SHAKE],
    [FOUR, OFF, 'L ......xx|......xx', 'r X..X..X.|..X.X...', 'm x-x-x-x-|x-x-x-x-'],
    ['k X.....X.|....X...', 'r ..x..x..|x..x..x.', 'C ..x.xx..|..x.xx..|..x.xx..|x.x.xxxx', SHAKE, '3 .......x|........'],
  ],
  funk: [
    ['k X.x...x.|..x..x..', 's ....X..-|.-..X..-', 'h XxxxXxxx|XxxxXxxx'],
    ['k X..x..x.|.xX.....', 's ....X..-|.-.-X...', EIGHTHS],
    ['k X.x.....|.xX...x.', 's ....X..-|.-.X....', 'h XxxxXxxx|XxxxXxxx'],
    ['k X.X...x.|..X.....', 's ....X..-|....X.-.', 'h X.xxX.xx|X.xxX...', 'o ........|......X.'],
    ['k X......x|..X..x..', 's ....X..-|.-..X..-', 'y X.x.X.x.|X.x.X.x.'],
    ['k X.x.....|..X.....|X.x..x..|.xX.....', 's ....X..-|.-..X...', 'h XxxxXxxx|XxxxXxxx', '+w x...x...|x...x...'],
    ['k X..x....|..x..x..', 's ....X.-.|-...X..-', 'h X.x.X.x.|X.x.X.x.', 'o ...x....|.......x'],
  ],
  reggaeton: [
    [FOUR, 's ...X..X.|...X..X.', EIGHTHS, 'c ......x.|......x.'],
    [FOUR, 'r ...X..X.|........', 's ........|...X..X.', 'h x.x.x.x.|x.x.x.x.'],
    ['k X.......|X.......', 's ...X..X.|...X..X.', SHAKE, 'L .......x|.......x'],
    ['k X..xX...|X..xX...', 's ...X..X.|...X..X.', 'C .......x|.....x.x', 'h X...X...|X...X...'],
    [FOUR, 's ...X..X.|...X..X.|...X..X.|...X..xx', 'h XxxxXxxx|XxxxXxxx'],
    ['k X...X...|X...X..x', 's ...X..X.|...X..X.', 'w x...x...|x...x...', 'm ..x...x.|..x...x.'],
    [FOUR, 's ...X..X.|...X..X.', '1 ........|......x.', 'f ......xx|........', EIGHTHS],
  ],
  dnb: [
    ['k X.......|..X.....', 's ....X..-|.-..X..-', 'y X.x.X.x.|X.x.X.x.'],
    ['k X.X.....|..xX....|X.X.....|..X.....', 's ....X..-|.-..X..-|....X..-|.-....X.', 'y X.x.X.x.|X.x.X.x.'],
    ['k X.......|...X....', BACK, 'h XxxxXxxx|XxxxXxxx'],
    ['k X..x....|..X.....', 's ....X...|.-..X...', 'h X.x.X.x.|X.x.X.x.', 'o ......x.|........'],
    ['k X.....x.|..x.....', 's ........|X.......', 'h XxxxXxxx|XxxxXxxx', '+r ...x..x.|........'],
    ['k X.....x.|..X....x', BACK, SHAKE, 'h X...X...|X...X...'],
    ['k X.x.....|..X.....', 's ....X..-|.-..X.-.', 't x.x.x.x.|x.x.x.x.', EIGHTHS],
  ],
  ballad: [
    ['k X.......|..x.....', 's ........|X.......', EIGHTHS],
    ['k X.......|X.......', BACK, EIGHTHS],
    ['k X.....x.|X.......', 'r ....X...|....X...', 'h X...x...|X...x...'],
    ['k X.......|X.x.....', 'r ....X...|....X...', 'y X...x...|X...x...', '+p ....x...|....x...'],
    ['k X.....x.|..x.....', 's ........|X.......', 'y X.x.X.x.|X.x.X.x.'],
    ['k X.......|..x.....|X.....x.|X.......', 's ....x...|....x..-', 'm x.x.x.x.|x.x.x.x.'],
  ],
  jazz: [
    ['y X...X..x|X...X..x', 'p ....X...|....X...', 's .......-|........|...-....|......-.', 'k x.......|........'],
    ['y X...X..x|X...X..x', 'p ....X...|....X...', 'k -...-...|-...-...', 's ......-.|..-.....'],
    ['y X...X...|X...X..x', 'p ....X...|....X...', 'r ........|....x...', 'k x.......|x.......'],
    ['h X...x..x|X...x..x', 'k x.......|..x.....', 's ....-...|....-..-'],
    ['y X..xX..x|X...X..x', 'p ....X...|....X...', 's ...-....|......-.|-.....-.|...-....', 'k .......x|........|........|..x.....'],
    ['y X...X..x|X..xX...', 'p ....X...|....X...', 'r ....x...|....x...', 'k x.......|........'],
  ],
  bossa: [
    ['k X..xX..x|X..xX..x', 'r X..X..X.|..X..X..', EIGHTHS],
    ['k X..xX..x|X..xX..x', 'r ..X..X..|X..X..X.', 'y X.x.X.x.|X.x.X.x.'],
    ['k X..x....|X..x....', 'r X..X..X.|..X..X..', SHAKE],
    ['k X..xX..x|X..xX..x', 'r X.....X.|..X.....|..X..X..|X.......', 'h xxxxxxxx|xxxxxxxx'],
    ['k X..xX..x|X..xX..x', 'C ..x...x.|..x..xx.', 'L X.......|X.......', 'm x.x.x.x.|x.x.x.x.'],
    ['k X..xX..x|X..xX..x', 'r X..X...X|..X..X..', 'h x-x-x-x-|x-x-x-x-', 'p ....x...|....x...'],
  ],
  metal: [
    ['k X...X...|X...X...', 's ..X...X.|..X...X.', 'h X.X.X.X.|X.X.X.X.'],
    ['k X.xxX.xx|X.xxX.xx', BACK, 'y X...X...|X...X...'],
    ['k X..X..X.|..X..X..', 's ........|X.......', 'z X...X...|X...X...'],
    ['k x.x.x.x.|x.x.x.x.', 's .x.x.x.x|.x.x.x.x', 'y X.x.X.x.|X.x.X.x.'],
    ['k xxxx..xx|xx..xxxx', BACK, 'z X...X...|X...X...'],
    ['k X.xxX...|X.xxX...|X.xxX.xx|X.xxxxxx', BACK, EIGHTHS],
    ['k X..x..x.|x..x..x.', BACK, 'y X.x.X.x.|X.x.X.x.', '+z X.......|........'],
  ],
  disco: [
    [FOUR, BACK, 'h X.xxX.xx|X.xxX.xx'],
    [FOUR, BACK, 'h XxxxXxxx|XxxxXxxx', '+c ....X...|....X...'],
    [FOUR, 's ....X...|....X..-', OFF, 'C ..x..x..|..x..xx.'],
    ['k X...X...|X...X..x', BACK, OFF, 't X.xxX.xx|X.xxX.xx'],
    [FOUR, 's ....X..-|.-..X...', OFF, 'w x.x.x.x.|x.x.x.x.'],
    [FOUR, BACK, 'y X.x.X.x.|X.x.X.x.', 'o ........|......x.'],
  ],
  reggae: [
    [FOUR, 'r ........|X.......', EIGHTHS],
    ['k ........|X.......', 'r ........|X..x..x.', 'h ..X...X.|..X...X.'],
    ['k X.......|X.......', 's ........|X.......', 'h X.xxX.xx|X.xxX.xx'],
    ['k ........|X.......', 's ........|X.......', 'h X.x.X.x.|X.x.X...', 'o ........|......x.'],
    ['k X...X...|X...X...', 's ........|X.....-.', 'y X.x.X.x.|X.x.X.x.', 'r ...x....|........'],
    ['k ........|X.......', 'r ........|X.......|........|X..x....', 'm x-x-x-x-|x-x-x-x-', 'h X...X...|X...X...'],
  ],
}

/** the hits of one bar of a groove: [key, step, velocity] */
export function patternBar(lines: string[], bar: number, steps: number, intensity: number): Array<[key: number, step: number, velocity: number]> {
  const out: Array<[number, number, number]> = []
  for (const line of lines) {
    const hard = line[0] === '+'
    if (hard && intensity < 0.6) continue
    const [key, base] = LANE_KEY[line[hard ? 1 : 0]]
    const text = line.slice(hard ? 3 : 2).replace(/\|/g, '')
    for (let s = 0; s < steps; s++) {
      const c = text[(bar * 16 + s) % text.length] ?? '.'
      if (c === '.' || (c === '-' && intensity < 0.3)) continue
      const v = base * (c === 'X' ? 1 : c === '-' ? 0.42 : 0.8)
      out.push([key, s, v])
      if (c === '~') out.push([key, s + 0.5, v * 1.1])
    }
  }
  return out
}

// ── fills ──
// Eight or four steps at the end of a bar. The first one of each list is the fill of take 1.
export const BAND_FILLS = [
  ['s XxXx....|', '1 ....Xx..|', '2 ......Xx|'],
  ['s -x-xxxXX'],
  ['s X..X....', '1 ..X..X..', 'f ......XX', 'k .x..x...'],
  ['s X.xXX...', 'f .....xXX'],
  ['1 X.x.....', '2 ..x.x...', '3 ....x.x.', 'f ......xX', 's x...x...'],
  ['s Xx..Xx..', 'k ..X...X.', 'f ...x...X'],
]
export const CLUB_FILLS = [
  ['s -xxxxXXX'],
  ['c X..X..X.'],
  ['c ....X.XX', 'k X.......'],
  ['r X.xXx.xX', 'k X...X...'],
  ['s ~~~~~~~~', 'k X...X...'],
  ['C x.xxX...', 'L ....x.xX', 'k X...X...'],
]
