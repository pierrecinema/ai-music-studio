// Song structure for lyrics: ACE-Step sings best when the text is split into sections ([Verse], [Chorus], ...).

export const SECTION_TAGS = ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Instrumental Break', 'Outro'] as const

const TAG = /^\s*\[[^\]]+\]\s*$/m

/** The parts of the lyrics that have words, in order, as the server counts them (services/sections.py, parts()). `key` stays the same when
 *  parts are added elsewhere: the name and, for a name that comes again, the how manieth it is. */
export function lyricParts(text: string): Array<{ key: string; name: string; line: string }> {
  const out: Array<{ name: string; lines: string[] }> = []
  for (const line of text.split(/\r?\n/)) {
    const tag = /^\s*\[([^\]]+)\]\s*$/.exec(line)
    if (tag) out.push({ name: tag[1].trim(), lines: [] })
    else if (line.trim()) {
      if (!out.length) out.push({ name: '', lines: [] })
      out[out.length - 1].lines.push(line.trim())
    }
  }
  const sung = out.filter((p) => /[\p{L}\p{N}]/u.test(p.lines.join(' ').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')))
  const seen = new Map<string, number>()
  return sung.map((p) => {
    const name = p.name.toLowerCase()
    seen.set(name, (seen.get(name) ?? 0) + 1)
    return { key: `${name}#${seen.get(name)}`, name: p.name, line: p.lines[0] }
  })
}

/** Who sings a part of a duet when nothing was chosen: as the tag says ("Verse 2 - Female"), else the choruses together and the rest in turns */
export function duetTurns(parts: Array<{ name: string }>): Array<'man' | 'woman' | 'both'> {
  let man = false
  return parts.map(({ name }) => {
    const w = /\b(female|woman|girl)\b/i.test(name), m = /\b(male|man|boy)\b/i.test(name)
    if ((w && m) || /\b(both|duet|together)\b/i.test(name)) return 'both'
    if (w || m) { man = m; return m ? 'man' : 'woman' }
    if (/chorus|hook|refrain|outro/i.test(name) && !/pre-?chorus/i.test(name)) return 'both'
    man = !man
    return man ? 'man' : 'woman'
  })
}

/** Who sings every part, for the server (services/duet.py); [] when one voice sings the whole song. `voices`: key of the part -> voice, 'both', or
 *  in a duet also 'man' / 'woman'. In a duet `singer` is the man's voice and `partner` the woman's ('' = the music model's own). */
export function partVoices(lyrics: string, voices: Record<string, string>, singer = '', duet = false, partner = ''): string[] {
  const parts = lyricParts(lyrics), man = singer || 'model:male', woman = partner || 'model:female'
  if (duet) {
    const turns = duetTurns(parts)
    return parts.length < 2 ? [] : parts.map((p, i) => { const v = voices[p.key] || turns[i]; return v === 'man' ? man : v === 'woman' ? woman : v === 'both' ? `${man}+${woman}` : v })
  }
  const list = parts.map((p) => { const v = voices[p.key] ?? ''; return v === 'man' || v === 'woman' ? '' : v })
  const all = [...new Set(list.filter((v) => v !== 'both').map((v) => v || singer || 'model:'))]
  return list.some((v) => v && v !== 'both') ? list.map((v) => v === 'both' ? all.join('+') : v) : []
}

/** A finished song that is a duet: who sings each part with these voices ('' = as in the song); [] when it is none. It is one when it was made
 *  as a duet (`settings`: of the Create page) or when its tags name a man and a woman. */
export function duetParts(lyrics: string, settings: Record<string, unknown> | null | undefined, man: string, woman: string): string[] {
  const names = lyricParts(lyrics).map((p) => p.name).join('\n')
  const told = /\b(female|woman|girl)\b/i.test(names) && /\b(male|man|boy)\b/i.test(names)
  if (settings?.voice !== 'duet' && !told) return []
  // a choice per part counts, but not the voices of that time: only man, woman, both
  const chosen = Object.entries((settings?.singerParts ?? {}) as Record<string, string>).filter(([, v]) => ['man', 'woman', 'both'].includes(v))
  return partVoices(lyrics, settings?.voice === 'duet' ? Object.fromEntries(chosen) : {}, man, true, woman)
}

export function hasSections(text: string): boolean {
  return TAG.test(text)
}

/**
 * Give lyrics without section tags a structure: stanzas (blocks between empty lines) become sections; a stanza that
 * comes back is the chorus, the others are verses; without a repeated stanza they alternate verse / chorus.
 * One long block without empty lines is cut into stanzas of four lines first. Text that has tags stays as it is.
 */
export function autoStructure(text: string): string {
  const clean = text.replace(/\r/g, '').trim()
  if (!clean || hasSections(clean)) return text
  let blocks = clean.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  if (blocks.length === 1) {
    const lines = blocks[0].split('\n').map((l) => l.trim()).filter(Boolean)
    if (lines.length > 4) {
      blocks = []
      for (let i = 0; i < lines.length; i += 4) blocks.push(lines.slice(i, i + 4).join('\n'))
    }
  }
  const key = (b: string): string => b.toLowerCase().replace(/[^a-z0-9À-ɏ]+/g, ' ').trim()
  const count = new Map<string, number>()
  for (const b of blocks) count.set(key(b), (count.get(key(b)) ?? 0) + 1)
  const repeated = blocks.some((b) => (count.get(key(b)) ?? 0) > 1)
  return blocks.map((b, i) => {
    const chorus = repeated ? (count.get(key(b)) ?? 0) > 1 : blocks.length > 1 && i % 2 === 1
    return `[${chorus ? 'Chorus' : 'Verse'}]\n${b}`
  }).join('\n\n')
}
