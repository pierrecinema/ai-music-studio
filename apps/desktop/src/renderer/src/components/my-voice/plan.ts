// What is recorded for a new voice: three lengths, and the notes of the staircase for the singing.
export type LengthId = 'short' | 'medium' | 'long'
export interface Length { id: LengthId; sentences: number; steps: number[]; minutes: string }

// `steps`: semitones above the speaking voice. Songs lie one to two octaves above it for a deep voice.
// Every note is sung on five vowels, so there are fewer notes than before 1.0.195 (5, 8 and 10): it would take too long.
export const LENGTHS: Length[] = [
  { id: 'short', sentences: 6, steps: [0, 5, 9, 14], minutes: '3' },
  { id: 'medium', sentences: 12, steps: [0, 4, 7, 12, 16, 19], minutes: '5' },
  { id: 'long', sentences: 20, steps: [0, 4, 7, 9, 12, 16, 19, 21], minutes: '7' },
]
// Every note is recorded once on each of these vowels (owner, 25.12.2026): with nothing but "la" the training had to guess how
// the others sound when they are sung high. The texts are translated, so that everybody reads the same sounds: a, o, u, e, i.
// The open "a" must stay the first one: only there it can be heard whether a note was sung with a thin voice.
export const VOWELS = ['aaaah', 'ohhhh', 'ooooo', 'ehhhh', 'eeeee']
export const TAKES = VOWELS.length
export const NOTE_SECONDS = 2.5          // how long one note is sung
export const READ_SECONDS = 3            // the pause before every recording: the next vowel is shown, so that one can read it
export const ROUND_TRIP = 6              // seconds for one take with everything: read and hear it, sing it, check it

export const noteHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12)

/** the height of the speaking voice as a MIDI note, from the pitches (Hz) of the sentences that were read */
export function speakingNote(pitches: number[]): number {
  const p = pitches.filter((f) => f > 0).sort((a, b) => a - b)
  if (!p.length) return 48
  return Math.max(36, Math.min(62, Math.round(69 + 12 * Math.log2(p[Math.floor(p.length / 2)] / 440))))
}

/** the notes of the staircase for this voice, low to high. A high voice also gets some notes below its speaking voice. */
export function stairs(length: Length, speaking: number): number[] {
  const down = speaking >= 53 ? 5 : 0
  return length.steps.map((s) => speaking + s - down)
}

/** the order: up the stairs, every note TAKES times; `top` = steps that are used */
export function singingOrder(count: number, top = count): Array<{ step: number; turn: number }> {
  return Array.from({ length: Math.min(count, top) * TAKES }, (_, i) => ({ step: Math.floor(i / TAKES), turn: i % TAKES }))
}
