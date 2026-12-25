// The tags the user has given once: offered again for every other song, also when no song has them any more.
const KEY = 'ams-library-tags'
const MOST = 200

export const cleanTag = (t: string): string => t.trim().toLowerCase().slice(0, 40).trim()

/** both lists together: cleaned, every tag once, the first list first */
export function joinTags(a: string[], b: string[], most = MOST): string[] {
  return [...new Set([...a, ...b].map(cleanTag).filter(Boolean))].slice(0, most)
}

export function rememberedTags(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? joinTags(v.filter((x): x is string => typeof x === 'string'), []) : []
  } catch { return [] }
}
function keep(tags: string[]): void { try { localStorage.setItem(KEY, JSON.stringify(tags)) } catch { /* storage unavailable */ } }
export function rememberTags(tags: string[]): void { keep(joinTags(tags, rememberedTags())) }
export function forgetTag(tag: string): void { keep(rememberedTags().filter((t) => t !== cleanTag(tag))) }

/** what is offered for a song: every known tag it does not have yet; while typing only those with these letters */
export function offeredTags(known: string[], own: string[], typed: string): string[] {
  const has = joinTags(own, []), q = cleanTag(typed)
  return joinTags(known, []).filter((t) => !has.includes(t) && t.includes(q)).sort((a, b) => a.localeCompare(b))
}
