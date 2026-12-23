// The part of a song that is marked for an excerpt with another voice (seconds).
export type Range = [number, number]
export const SHORTEST = 3
export const LONGEST = 30

/** from where the mouse was pressed to where it is now: in the song, 3 to 30 s long. A click without dragging marks 12 s from there. */
export function rangeFrom(from: number, to: number, total: number): Range {
  const inside = (x: number): number => Math.max(0, Math.min(total, x))
  let a = inside(Math.min(from, to)), b = inside(Math.max(from, to))
  if (b - a < 0.5) b = a + 12
  b = Math.min(total, Math.max(b, a + SHORTEST), a + LONGEST)
  a = Math.max(0, Math.min(a, b - Math.min(SHORTEST, total)))
  return [Math.round(a * 10) / 10, Math.round(b * 10) / 10]
}
export const clockOf = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
