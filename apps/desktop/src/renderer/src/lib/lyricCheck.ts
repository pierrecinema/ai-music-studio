// Looks over the lyrics before a song is made: does the text fit the length, are there parts without words or lines that are much longer
// than the others, and which words may be sung wrong. Only hints: nothing here stops a song or changes the text by itself.

export type LyricHint =
  | { kind: 'long' | 'short'; seconds: number; fit: number }        // fit: the length in seconds that suits the text
  | { kind: 'untagged' }
  | { kind: 'empty'; line: number; name: string; copy?: string }    // copy: the words of the same part further up
  | { kind: 'uneven'; line: number; name: string }
  | { kind: 'say'; line: number; word: string; why: 'number' | 'letters' | 'symbol' | 'two'; say: Array<{ text: string; like?: string }> }

/** Syllables per second over the whole song, pauses and instrumental parts included. Measured on finished songs: sung ones had 1.3 to 2.8;
 *  a rap with 2.9 already lost parts in the version that was made, another with about 2.6 was complete. */
const MOST = { sung: 3, rap: 3.4 }, GOOD = { sung: 2.1, rap: 2.6 }, LEAST = 0.4

const RAP = /\b(rap|raps|rapped|rapper|rapping|hip[ -]?hop|trap|drill|grime|phonk|boom[ -]?bap)\b/i
export const isRap = (prompt: string, lyrics = ''): boolean => RAP.test(prompt) || /^\s*\[[^\]]*\brap\b[^\]]*\]/im.test(lyrics)

const TAG = /^\s*\[([^\]]+)\]\s*$/
const sungText = (line: string): string => line.replace(/\[[^\]]*\]/g, ' ')

/** about how many syllables a line has, in any script */
export function syllables(line: string): number {
  let n = 0
  for (let w of sungText(line).toLowerCase().match(/[\p{L}\p{M}'’]+|\p{N}+/gu) ?? []) {
    if (/^\p{N}/u.test(w)) { n += Math.max(1, Math.round(w.length * 1.5)); continue }
    const signs = w.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)
    if (signs) { n += signs.length; continue }                                        // Chinese, Japanese, Korean: one per sign
    if (/[аеёиоуыэюя]/.test(w)) { n += w.match(/[аеёиоуыэюя]/g)!.length; continue }
    if (!/[a-zà-ɏ]/.test(w)) { n += Math.max(1, Math.round(w.length / 2.3)); continue }   // Arabic, Hindi
    w = w.replace(/['’]/g, '').replace(/(?<=[^aeiouyl])e$|(?<=[^aeiouytd])ed$/, '')
    n += Math.max(1, (w.match(/[aeiouyà-æè-ïò-öø-ýÿœ]+/g) ?? []).length)
  }
  return n
}

const EN1 = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const EN10 = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const DE1 = 'null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn'.split(' ')
const DE10 = '  zwanzig dreissig vierzig fünfzig sechzig siebzig achtzig neunzig'.split(' ')

const en = (n: number): string => n < 20 ? EN1[n] : n < 100 ? EN10[Math.floor(n / 10)] + (n % 10 ? '-' + EN1[n % 10] : '')
  : n < 1000 ? `${EN1[Math.floor(n / 100)]} hundred${n % 100 ? ' ' + en(n % 100) : ''}` : `${en(Math.floor(n / 1000))} thousand${n % 1000 ? ' ' + en(n % 1000) : ''}`
const deIn = (n: number): string => n === 1 ? 'ein' : de(n)
const de = (n: number): string => n < 20 ? DE1[n] : n < 100 ? (n % 10 ? deIn(n % 10) + 'und' : '') + DE10[Math.floor(n / 10)]
  : n < 1000 ? `${deIn(Math.floor(n / 100))}hundert${n % 100 ? de(n % 100) : ''}` : `${deIn(Math.floor(n / 1000))}tausend${n % 1000 ? de(n % 1000) : ''}`

/** a number in words, as it is sung; '' for other languages and very long numbers */
export function inWords(digits: string, language: string): string {
  const n = Number(digits)
  if (!/^\d{1,5}$/.test(digits) || (digits.length > 1 && digits[0] === '0')) return ''
  if (language === 'English') return n >= 1100 && n < 2000 || n >= 2010 && n < 2100
    ? `${en(Math.floor(n / 100))} ${n % 100 ? (n % 100 < 10 ? 'oh ' : '') + en(n % 100) : 'hundred'}` : en(n)
  if (language === 'German') return n >= 1100 && n < 2000 ? `${de(Math.floor(n / 100))}hundert${n % 100 ? de(n % 100) : ''}` : de(n)
  return ''
}

const SIGNS: Record<string, Record<string, string>> = {
  English: { '&': 'and', '%': 'percent', '$': 'dollars', '€': 'euros', '@': 'at', '+': 'plus' },
  German: { '&': 'und', '%': 'Prozent', '$': 'Dollar', '€': 'Euro', '@': 'at', '+': 'plus' },
}
// words written the same and sung in two ways
const TWO: Record<string, Array<{ text: string; like: string }>> = {
  live: [{ text: 'liv', like: 'give' }, { text: 'lyve', like: 'five' }],
  read: [{ text: 'reed', like: 'need' }, { text: 'red', like: 'bed' }],
  lead: [{ text: 'leed', like: 'need' }, { text: 'led', like: 'bed' }],
  wind: [{ text: 'winned', like: 'pinned' }, { text: 'wined', like: 'mind' }],
  tear: [{ text: 'teer', like: 'near' }, { text: 'tare', like: 'care' }],
  bass: [{ text: 'base', like: 'face' }, { text: 'bass', like: 'glass' }],
}
// capitals also mean "louder" for the music model, so only what is surely spelled out counts
const SPELLED = new Set(['USA', 'FBI', 'CIA', 'VIP', 'CEO', 'UFO', 'SUV', 'ATM', 'DIY', 'NYPD', 'LAPD', 'NBA', 'GPS', 'NYC', 'BMW', 'USB', 'LSD', 'DNA'])

/** What to look at in these lyrics. `seconds`: the chosen length, null when the music model chooses it. */
export function checkLyrics(lyrics: string, o: { seconds: number | null; language: string; rap: boolean }): LyricHint[] {
  const lines = lyrics.split(/\r?\n/), out: LyricHint[] = []
  const parts: Array<{ name: string; line: number; text: Array<{ line: number; n: number; text: string }> }> = []
  lines.forEach((l, i) => {
    const tag = TAG.exec(l)
    if (tag) { parts.push({ name: tag[1].trim(), line: i, text: [] }); return }
    const n = syllables(l)
    if (!n) return
    if (!parts.length) parts.push({ name: '', line: i, text: [] })
    parts[parts.length - 1].text.push({ line: i, n, text: l })
  })
  const all = parts.flatMap((p) => p.text)
  if (!all.length) return []
  const total = all.reduce((a, b) => a + b.n, 0), kind = o.rap ? 'rap' : 'sung'
  if (o.seconds) {
    const fit = Math.min(600, Math.ceil(total / GOOD[kind] / 5) * 5)
    if (total / o.seconds > MOST[kind]) out.push({ kind: 'long', seconds: o.seconds, fit })
    else if (o.seconds >= 60 && total / o.seconds < LEAST) out.push({ kind: 'short', seconds: o.seconds, fit })
  }
  if (!parts.some((p) => p.name) && all.length > 4) out.push({ kind: 'untagged' })
  for (const p of parts) {
    const base = (s: string): string => /pre-?chorus|chorus|hook|refrain/i.exec(s)?.[0].toLowerCase() ?? ''
    if (!p.text.length && /\b(verse|chorus|pre-?chorus|hook|refrain|bridge|rap|strophe)\b/i.test(p.name) && !/instrumental|solo|break|interlude/i.test(p.name)) {
      const same = base(p.name) ? parts.find((q) => q.text.length && base(q.name) === base(p.name)) : undefined
      out.push({ kind: 'empty', line: p.line, name: p.name, ...(same ? { copy: same.text.map((t) => t.text).join('\n') } : {}) })
    }
    if (p.text.length >= 3) {
      const mid = p.text.map((t) => t.n).sort((a, b) => a - b)[Math.floor((p.text.length - 1) / 2)]
      for (const t of p.text) if (t.n > mid * 2 && t.n > mid + 6) out.push({ kind: 'uneven', line: t.line, name: p.name })
    }
  }
  const seen = new Set<string>()
  const say = (line: number, word: string, why: 'number' | 'letters' | 'symbol' | 'two', list: Array<{ text: string; like?: string }>): void => {
    if (!seen.has(word.toLowerCase())) { seen.add(word.toLowerCase()); out.push({ kind: 'say', line, word, why, say: list }) }
  }
  for (const t of all) {
    const s = sungText(t.text)
    for (const m of s.match(/(?<![\p{L}\p{N}.,:])\d+(?![\p{L}\p{N}]|[.,:]\d)/gu) ?? []) { const w = inWords(m, o.language); say(t.line, m, 'number', w ? [{ text: w }] : []) }
    for (const m of s.match(/\p{L}*\d+\p{L}+|\p{L}+\d+|\d+[.,:]\d+/gu) ?? []) say(t.line, m, 'number', [])
    for (const m of s.match(/[&%$€@+]/g) ?? []) { const w = SIGNS[o.language]?.[m]; say(t.line, m, 'symbol', w ? [{ text: w }] : []) }
    for (const m of s.match(/\b[A-Z]{3,4}\b/g) ?? []) if (SPELLED.has(m)) say(t.line, m, 'letters', [{ text: m.split('').join('-') }])
    if (o.language === 'English') for (const m of s.match(/\p{L}+/gu) ?? []) { const two = Object.hasOwn(TWO, m.toLowerCase()) ? TWO[m.toLowerCase()] : null; if (two) say(t.line, m, 'two', two) }
  }
  return out
}

/** the lyrics with a word written in another way, in every line that is sung (the tags stay); "5%" becomes "5 percent" */
export function writeAs(lyrics: string, word: string, text: string): string {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), sign = !/[\p{L}\p{N}]/u.test(word)
  const re = sign ? new RegExp(`\\s*${esc}\\s*`, 'gu') : new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'giu')
  return lyrics.split('\n').map((l) => TAG.test(l) ? l : l.replace(re, (m) => sign ? ` ${text} ` : /^\p{Lu}\p{Ll}/u.test(m) ? text[0].toUpperCase() + text.slice(1) : text).replace(sign ? / +$/ : /$^/, '')).join('\n')
}

/** the words of another part put under an empty one */
export function fillPart(lyrics: string, line: number, words: string): string {
  const l = lyrics.split('\n')
  l.splice(line + 1, 0, ...words.split('\n'), ...(l[line + 1]?.trim() ? [''] : []))
  return l.join('\n')
}

/** how many words the AI should write for this length */
export function wordGoal(seconds: number | null, rap: boolean): string {
  const s = seconds ?? 180, mid = s * (rap ? 2.2 : 1.5)
  const round = (x: number): number => Math.max(8, Math.round(x / 5) * 5)
  return `${round(mid * 0.85)} to ${round(mid * 1.1)}`
}
