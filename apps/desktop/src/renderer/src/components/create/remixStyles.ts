// the styles with their usual tempo and their place on the style map (x: soft to hard, y: dark to bright, both 0 to 100);
// the server writes each one out for the model (club_remix.STYLES)
export interface RemixStyle { name: string; bpm: number; x: number; y: number; text: string }
const style = (name: string, bpm: number, x: number, y: number, text: string): RemixStyle => ({ name, bpm, x, y, text })
export const REMIX_STYLES: RemixStyle[] = [
  style('house', 124, 46, 65, 'Bright piano chords, a funky bass and claps.'),
  style('tech house', 126, 56, 46, 'Rolling bass, dry drums and short synth stabs.'),
  style('deep house', 122, 22, 30, 'Warm deep bass, electric piano and soft pads.'),
  style('afro house', 121, 29, 57, 'Congas and shakers, a soft bass and a loose groove.'),
  style('progressive house', 124, 58, 76, 'Long builds, wide chords and a plucked melody.'),
  style('techno', 132, 74, 22, 'A hard kick, dark bass and hypnotic synths.'),
  style('melodic techno', 124, 52, 20, 'Dark and wide: long tension and a big break.'),
  style('hard techno', 145, 87, 13, 'Very fast, distorted and merciless.'),
  style('trance', 138, 72, 67, 'Rolling bass, wide leads and a big build-up.'),
  style('edm', 128, 89, 86, 'Big festival chords and strong drops.'),
  style('drum and bass', 174, 88, 55, 'Fast breakbeats over a deep bass.'),
  style('dubstep', 140, 90, 34, 'Half-time drums and a growling bass.'),
  style('uk garage', 132, 74, 41, 'Shuffled drums and a bouncing bass.'),
  style('disco', 118, 28, 86, 'Live drums, slap bass, strings and brass.'),
  style('amapiano', 112, 14, 69, 'Log drum bass, soft shakers and jazzy piano.'),
  style('reggaeton', 95, 46, 90, 'Dembow rhythm, deep bass and Latin percussion.'),
  style('moombahton', 108, 67, 90, 'Dembow drums, a fat bass and brass stabs.'),
  style('hip hop', 92, 12, 15, 'A dry drum groove, a hard snare and a deep bass.'),
  style('synthwave', 110, 34, 12, 'The sound of the eighties: analog synths and big snares.'),
  style('lofi hip hop', 80, 9, 47, 'Dusty drums, vinyl crackle and soft chords.')
]

const NAMES: Record<string, string> = { edm: 'EDM', 'uk garage': 'UK Garage', 'lofi hip hop': 'Lo-Fi', 'r&b': 'R&B', 'drum and bass': 'Drum and Bass', 'rock and roll': 'Rock and Roll' }
export const styleName = (s: string): string => NAMES[s] ?? s.replace(/(^| )\w/g, (c) => c.toUpperCase())

/** "tech house, with saxophone" → the style and the user's own words (as typed) */
export function splitPrompt(prompt: string): { style: string; own: string } {
  const at = prompt.indexOf(',')
  const first = (at < 0 ? prompt : prompt.slice(0, at)).trim().toLowerCase()
  if (!REMIX_STYLES.some((s) => s.name === first)) return { style: '', own: prompt }
  return { style: first, own: at < 0 ? '' : prompt.slice(at + 1).replace(/^ /, '') }
}

export const joinPrompt = (name: string, own: string): string => name && own ? `${name}, ${own}` : name || own

/** the prompt with this style in place of another style chosen before; the user's own words stay */
export function withStyle(prompt: string, name: string): string {
  const own = prompt.split(',').map((x) => x.trim()).filter((x) => x && !REMIX_STYLES.some((s) => s.name === x.toLowerCase()))
  return [name, ...own].join(', ')
}

export function nearestStyle(x: number, y: number): RemixStyle {
  const far = (s: RemixStyle): number => (s.x - x) ** 2 + (s.y - y) ** 2
  return REMIX_STYLES.reduce((a, b) => (far(b) < far(a) ? b : a))
}

/** how much the vocals are stretched for a tempo; half and double time count as the same (server: matching_tempo) */
export const stretchTo = (bpm: number, song: number): number => song > 0 ? Math.min(...[0.5, 1, 2].map((k) => Math.abs(Math.log2(bpm / (song * k))))) : 0

export interface Suggestion { style: RemixStyle; seconds: number; power: number }

/** Three different ideas for a song: close to it, harder, softer. `near`: the styles it sounds like, the nearest first. `round`: other ideas. */
export function suggest(near: string[], songBpm: number, round = 0): Suggestion[] {
  const at = (n: string): RemixStyle | undefined => REMIX_STYLES.find((s) => s.name === n)
  const own = at(near[0] ?? '') ?? at('house')!
  const cost = (s: RemixStyle): number => {
    const heard = near.indexOf(s.name)
    return Math.hypot(s.x - own.x, s.y - own.y) + (heard < 0 ? 20 : heard * 2) + Math.max(0, stretchTo(s.bpm, songBpm) - 0.12) * 250
  }
  const free = REMIX_STYLES.filter((s) => s !== own).sort((a, b) => cost(a) - cost(b))
  const taken: RemixStyle[] = []
  const pick = (fits: (s: RemixStyle) => boolean): RemixStyle => {
    const rest = free.filter((s) => !taken.includes(s)), list = rest.filter(fits)
    const s = (list.length ? list : rest)[round % (list.length || rest.length)]
    taken.push(s)
    return s
  }
  return [
    { style: pick(() => true), seconds: 180, power: 60 },
    { style: pick((s) => s.x > own.x + 10), seconds: 240, power: 85 },
    { style: pick((s) => s.x < Math.max(own.x, 40)), seconds: 180, power: 35 }
  ]
}

export const powerWord = (power: number): string => power <= 40 ? 'relaxed' : power < 75 ? 'driving' : 'peak time'
