// The other takes of the bass player and the guitarist, written as text: one bar of 16 steps, "." nothing, "=" the note goes on, "|" only for
// the eye, small letters are played softer. Take 1 of a style is its part in band.ts; then come the lines here, then they start again.
import type { BassStyle, GuitarStyle } from './band'

/** R root, O octave, F fifth, T third, S minor seventh. Walking and acid make up a new line for every take themselves, the 808 plays with the kick. */
export const BASS_LINES: Partial<Record<BassStyle, string[]>> = {
  root: ['R=======|R=======', 'R=======|====F===', 'R=====R=|R=======', 'R=======|....R=F='],
  eighths: ['R=R=R=R=|R=R=F=F=', 'R=r=O=R=|r=O=R=r=', 'R=..R=R=|..R=R=R=', 'R=R=R=R=|R=R=T=F='],
  rootfifth: ['R=====R=|F=======', 'R===..r=|F===..f=', 'R=======|F===O===', 'R===F===|O===F==='],
  octaves: ['R.O.R.OO|R.O.R.OO', 'R.rO..rO|R.rO..rO', 'R.O.R.O.|F.O.S.O.', '..O.R.O.|R.O.r.OR'],
  funk: ['R..r..O.|..R.S.O.', 'R.r...R.|.rS.R...', 'R..O.rR.|..F..S.r', 'Rr....O.|.rR...SO'],
  house: ['..R=..R=|..R=..O=', '..R...RO|..R...R.', 'R..r..R.|..R.r.R.', '..R=.R..|..R=.R.F'],
  reggae: ['R=..R=T=|F=......', '........|R=R=T=F=', 'R=R=..F=|..T=R=..', '..R=..R=|F=..O=..'],
  afro: ['R==R==R=|..F=..O=', '..R=.R..|R=..F=.O', 'R=....R=|.R=..F=.', 'R..R..O.|..R.O...'],
}

/** D down and U up strum, X the chord at once, P power chord held, p muted, 0 … 5 one string of the chord from low to high */
export const GUITAR_LINES: Record<GuitarStyle, string[]> = {
  strum: ['D=====U=|D=U=..U=', 'D===D=DU|==DUD=DU', 'D=====D=|==U=D===', 'D=U=D=U=|D=U=D=U='],
  ballad: ['D=======|========', 'D=======|D===U===', 'D=====U=|D=======', '0=1=2=3=|4======='],
  arpeggio: ['0=2=3=2=|1=2=3=2=', '0=1=2=3=|4=3=2=1=', '0=3=2=3=|1=3=2=4=', '0=2=4=2=|3=2=4=2='],
  power: ['P=======|P=====P=', 'P=p.p.P=|..p.P=p.', 'P=..P=..|P=P=..P=', 'P.ppP.pp|P.ppP.pp', 'P=====P=|==P=P==='],
  funk: ['X..x..X.|.x..X.x.', '..X..x..|X..x..X.', 'X.xx..X.|..xxX...', '....X..x|....X.x.'],
  reggae: ['....X=..|....X=x.', '..X...X.|..X...X.', '....X...|....X..x', '....x.X.|....x.X.'],
  afro: ['3.1.2.1.|3.2.1.0.', '32.1.2.3|.1.2.3.1', '0.3.23.1|..2.3.1.', '3..2..1.|2..3..2.'],
  jazz: ['......X=|......x=', 'X=....x.|........', '..X=....|....X=..', 'x...X...|x...X...'],
}

export interface LineNote { sign: string; at: number; length: number; soft: boolean }   // at, length: in beats

/** the line of a take (null: take 1, or a style that varies by itself) as notes of one bar */
export function lineOf(lines: string[] | undefined, take: number): LineNote[] | null {
  if (!lines) return null
  const who = Math.max(0, Math.round(take) - 1) % (lines.length + 1)
  if (!who) return null
  const text = lines[who - 1].replace(/\|/g, '')
  const out: LineNote[] = []
  for (let s = 0; s < text.length; s++) {
    if (text[s] === '.' || text[s] === '=') continue
    let n = 1
    while (text[s + n] === '=') n++
    out.push({ sign: text[s].toUpperCase(), at: s / 4, length: n / 4 - 0.04, soft: text[s] !== text[s].toUpperCase() })
  }
  return out
}
