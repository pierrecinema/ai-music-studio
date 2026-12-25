// Values typed with the keyboard (volume, pan, sends, effect knobs): from the text to the value of the control.
// "-6", "−6,5 dB", "1.2 k", "30 L", "-inf": null means the text is not a value and nothing changes.

/** the number in a typed text; a comma works like a point, "k" is a thousand, "-inf" is minus infinity */
export function numberOf(text: string): number | null {
  const s = text.trim().toLowerCase().replace(/[−–]/g, '-').replace(',', '.')
  if (/^-\s*(inf|∞)/.test(s)) return -Infinity
  const m = /^([+-]?)\s*(\d+\.?\d*|\.\d+)\s*(k)?/.exec(s)
  if (!m) return null
  return (m[1] === '-' ? -1 : 1) * Number(m[2]) * (m[3] ? 1000 : 1)
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** decibels → the value of a fader (0 … 1, 0 dB = 1) */
export function volumeOf(text: string): number | null {
  const db = numberOf(text)
  return db === null ? null : db <= -66 ? 0 : clamp(Math.pow(10, db / 20), 0, 1)
}

/** "30 L", "R20", "-30", "C" → −1 (left) … +1 (right) */
export function panOf(text: string): number | null {
  const s = text.trim().toLowerCase()
  if (/^(c|center|centre|m|mitte|middle)$/.test(s)) return 0
  const n = numberOf(s.replace(/^[lr]\s*/, ''))
  if (n === null || !Number.isFinite(n)) return null
  const side = /l/.test(s) ? -Math.abs(n) : /r/.test(s) ? Math.abs(n) : n
  return clamp(Math.round(side) / 100, -1, 1)
}

/** per cent → 0 … 1 (or up to `max`) */
export function percentOf(text: string, max = 1): number | null {
  const n = numberOf(text)
  return n === null || !Number.isFinite(n) ? null : clamp(n / 100, 0, max)
}

/** a number within the range of a knob */
export function rangeValueOf(text: string, min: number, max: number): number | null {
  const n = numberOf(text)
  return n === null || !Number.isFinite(n) ? null : clamp(n, min, max)
}

export const dbText = (v: number): string => (v <= 0.0005 ? '-inf' : (20 * Math.log10(v)).toFixed(1).replace(/^-0\.0$/, '0.0'))

export const panRaw = (v: number): string => (Math.abs(v) < 0.005 ? '0' : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? 'L' : 'R'}`)
