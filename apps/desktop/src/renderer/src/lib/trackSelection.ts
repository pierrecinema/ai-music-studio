// Several tracks marked in the Studio (Ctrl+click, Shift+click for a range). The store keeps one current track (`selectedTrackId`: channel, piano
// roll, recording) and the list of all marked ones; the list only counts while the current track is in it, so that everything that just chooses a
// track needs to know nothing about it.
export interface TrackChoice { selectedTrackId: string | null; selectedTrackIds: string[] }

export function chosenTracks(s: TrackChoice): string[] {
  if (!s.selectedTrackId) return []
  return s.selectedTrackIds.includes(s.selectedTrackId) ? s.selectedTrackIds : [s.selectedTrackId]
}

/** Ctrl+click: the track joins the marked ones, or leaves them. on: what it should be (default: the other way round) */
export function toggleTrack(s: TrackChoice, id: string, on?: boolean): TrackChoice {
  const now = chosenTracks(s), marked = now.includes(id)
  if (on === marked) return { selectedTrackIds: now, selectedTrackId: on ? id : s.selectedTrackId }
  if (!marked) return { selectedTrackIds: [...now, id], selectedTrackId: id }
  const left = now.filter((x) => x !== id)
  return { selectedTrackIds: left, selectedTrackId: s.selectedTrackId === id ? left[left.length - 1] ?? null : s.selectedTrackId }
}

/** Shift+click: every track from the current one to this one, in the order of the Studio */
export function rangeTo(s: TrackChoice, id: string, order: string[]): TrackChoice {
  const a = order.indexOf(s.selectedTrackId ?? id), b = order.indexOf(id)
  if (a < 0 || b < 0) return { selectedTrackIds: [id], selectedTrackId: id }
  const range = order.slice(Math.min(a, b), Math.max(a, b) + 1)
  return { selectedTrackIds: [...new Set([...chosenTracks(s), ...range])], selectedTrackId: id }
}

/** What a button of a track works on: all marked tracks when it is one of them, else only this one */
export function withTrack(s: TrackChoice, id: string): string[] {
  const all = chosenTracks(s)
  return all.includes(id) ? all : [id]
}
