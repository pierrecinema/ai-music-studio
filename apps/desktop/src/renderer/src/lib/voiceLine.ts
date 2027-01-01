type Tr = (en: string) => string
type Trf = (en: string, values: Record<string, string | number>) => string

/** A message of the engine in the user's language; the numbers in it are filled in: "12 of 90 MB" is looked up as "{a} of {b} MB". */
export function numberedLine(tr: Tr, trf: Trf, text: string): string {
  const whole = tr(text)
  if (whole !== text || !/\d/.test(text) || /[{}]/.test(text)) return whole
  const values: Record<string, string> = {}
  const key = text.replace(/\d+(?:\.\d+)?/g, (n) => { const k = String.fromCharCode(97 + Object.keys(values).length); values[k] = n; return `{${k}}` })
  return trf(key, values)
}

/** The engine's line about a voice exchange ("Anna sings: Graphics card · Changing the voice: 40 % · part 1 of 2 · step 9 of 40 ·
 *  about 3 min left") in the user's language. `short`: without percent and time left, where a progress bar shows them. */
export function voiceLine(tr: Tr, trf: Trf, text: string, short = false): string {
  const m = /^(.*?) sings(?: \((\d+) of (\d+)\))?(?:: (.*))?$/.exec(text)
  if (!m) {                                              // "a known sentence: names or another message"
    const at = text.indexOf(': '), head = text.slice(0, at)
    return at > 0 && tr(text) === text && tr(head) !== head ? `${tr(head)}: ${voiceLine(tr, trf, text.slice(at + 2), short)}` : numberedLine(tr, trf, text)
  }
  const parts = (m[4] ?? '').split(' · ').filter(Boolean).map((p) => {
    let x: RegExpExecArray | null
    if ((x = /^Changing the voice: (\d+) %$/.exec(p))) return short ? '' : trf('Changing the voice: {n} %', { n: x[1] })
    if ((x = /^part (\d+) of (\d+)$/.exec(p))) return trf('part {a} of {b}', { a: x[1], b: x[2] })
    if ((x = /^step (\d+) of (\d+)$/.exec(p))) return trf('step {a} of {b}', { a: x[1], b: x[2] })
    if ((x = /^about (\d+) (min|s) left$/.exec(p))) return short ? '' : trf(x[2] === 'min' ? 'about {n} min left' : 'about {n} s left', { n: x[1] })
    return tr(p)
  }).filter(Boolean)
  if (short) return parts.join(' · ') || tr('Changing the voice')
  return `${m[1]}${m[2] ? ` (${m[2]}/${m[3]})` : ''}: ${parts.join(' · ') || tr('Changing the voice')}`
}
