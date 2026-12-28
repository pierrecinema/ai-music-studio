// The lock of a track (the small lock in its header): its clips, notes, takes and automation cannot be changed, and the
// track cannot be deleted. Mute, solo, volume, pan, effects, name, colour and the order of the tracks stay free: they
// are mixing and arranging the view, not the music on the track. Pure, so the unit tests can load it.
import type { Project, Track } from '../types'

const sameList = (a: unknown[] | undefined, b: unknown[] | undefined): boolean => {
  if (a === b) return true
  const x = a ?? [], y = b ?? []
  return x.length === y.length && x.every((v, i) => v === y[i])
}
const sameLanes = (a: Track['automation'], b: Track['automation']): boolean => {
  if (a === b) return true
  const x = (a ?? {}) as Record<string, unknown>, y = (b ?? {}) as Record<string, unknown>
  const keys = new Set([...Object.keys(x), ...Object.keys(y)])
  return [...keys].every((k) => x[k] === y[k])
}

/** the locked track that going from `a` to `b` would change (null: no locked track is touched) */
export function lockedChange(a: Project, b: Project): Track | null {
  if (a.tracks === b.tracks) return null
  for (const t of a.tracks) {
    if (!t.locked) continue
    const n = b.tracks.find((x) => x.id === t.id)
    if (!n || !sameList(t.clips, n.clips) || !sameList(t.takes, n.takes) || !sameLanes(t.automation, n.automation)) return t
  }
  return null
}

/** the ids of clips that lie on locked tracks */
export const lockedClips = (p: Project): Set<string> => new Set(p.tracks.filter((t) => t.locked).flatMap((t) => t.clips.map((c) => c.id)))
