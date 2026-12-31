// Whole bars of the song at once (the AI assistant's app_arrange): copy a part, insert empty bars, cut bars out, or
// empty them. Clips that reach over an edge are cut there; automation, markers, tempo and time signature changes move
// along. Everything here works on a project and returns a new one, so it is one step for Undo.
import { nanoid } from 'nanoid'
import { cutClip } from '../stores/project.store'
import { replacePart, valueAt } from '../audio/automation'
import type { AutoPoint, Clip, Marker, Project, Track } from '../types'

const EPS = 1e-6

/** the clips inside from..to (cut at the edges) and those outside */
function cutRange(clips: Clip[], from: number, to: number, bpm: number): { inside: Clip[]; before: Clip[]; after: Clip[] } {
  const inside: Clip[] = [], before: Clip[] = [], after: Clip[] = []
  for (const clip of clips) {
    let c = clip
    const end = clip.startTime + clip.duration
    if (end <= from + EPS) { before.push(c); continue }
    if (c.startTime >= to - EPS) { after.push(c); continue }
    if (c.startTime < from - EPS) { const [l, r] = cutClip(c, from - c.startTime, bpm); before.push({ ...l, fadeOut: undefined }); c = { ...r, fadeIn: undefined } }
    if (end > to + EPS) { const [l, r] = cutClip(c, to - c.startTime, bpm); after.push({ ...r, id: nanoid(), fadeIn: undefined }); c = { ...l, fadeOut: undefined } }
    inside.push(c)
  }
  return { inside, before, after }
}

const move = (c: Clip, by: number): Clip => ({ ...c, startTime: c.startTime + by })
const copyOf = (c: Clip, by: number): Clip => ({ ...move(c, by), id: nanoid(), notes: c.notes?.map((n) => ({ ...n, id: nanoid() })) })

const laneValue = (points: AutoPoint[], beat: number): number => valueAt(points, beat, 0)

type Lanes = NonNullable<Track['automation']>
const lanes = (t: Track, f: (p: AutoPoint[]) => AutoPoint[]): Track['automation'] => {
  if (!t.automation) return t.automation
  const out: Lanes = {}
  for (const [k, v] of Object.entries(t.automation) as Array<[keyof Lanes, AutoPoint[]]>) out[k] = v?.length ? f(v) : v
  return out
}

/** one part of every lane, moved to its new place */
function part(points: AutoPoint[], from: number, to: number, by: number): AutoPoint[] {
  const inside = points.filter((x) => x.beat > from + EPS && x.beat < to - EPS).sort((a, b) => a.beat - b.beat)
  return [{ beat: from, value: laneValue(points, from) }, ...inside, { beat: to, value: laneValue(points, to) }].map((x) => ({ beat: x.beat + by, value: x.value }))
}

/** copies from..to to `at`, on the given tracks (or all). What is there is replaced. Markers come along when all tracks do. */
export function copyRange(p: Project, from: number, to: number, at: number, ids?: string[]): Project {
  const len = to - from, by = at - from, bpm = p.bpm || 120
  const tracks = p.tracks.map((t) => {
    if (t.locked || (ids && !ids.includes(t.id))) return t
    const src = cutRange(t.clips, from, to, bpm).inside.map((c) => copyOf(c, by))
    const there = cutRange(t.clips, at, at + len, bpm)
    return { ...t, clips: [...there.before, ...src, ...there.after], automation: lanes(t, (v) => replacePart(v, part(v, from, to, by), at, at + len, 0, 0)) }
  })
  if (ids) return { ...p, tracks }
  const had = p.markers ?? []
  const add: Marker[] = had.filter((m) => m.beat >= from - EPS && m.beat < to - EPS && !had.some((x) => Math.abs(x.beat - m.beat - by) < 0.01))
    .map((m) => ({ ...m, id: nanoid(), beat: m.beat + by, ...(m.end !== undefined ? { end: m.end + by } : {}) }))
  return { ...p, tracks, markers: [...had, ...add].sort((a, b) => a.beat - b.beat) }
}

/** empties from..to on the given tracks (or all); nothing moves */
export function clearRange(p: Project, from: number, to: number, ids?: string[]): Project {
  return { ...p, tracks: p.tracks.map((t) => {
    if (t.locked || (ids && !ids.includes(t.id))) return t
    const r = cutRange(t.clips, from, to, p.bpm || 120)
    return { ...t, clips: [...r.before, ...r.after] }
  }) }
}

/** moves everything from `at` on by `len` beats; a clip that plays there is cut */
export function insertRange(p: Project, at: number, len: number): Project {
  const bpb = p.timeSignature?.[0] || 4, bpm = p.bpm || 120
  const shift = (b: number): number => (b >= at - EPS ? b + len : b)
  const clips = (list: Clip[]): Clip[] => { const r = cutRange(list, at, Number.MAX_SAFE_INTEGER, bpm); return [...r.before, ...r.inside.map((c) => move(c, len))] }
  return {
    ...p,
    tracks: p.tracks.map((t) => ({
      ...t, clips: clips(t.clips), takes: t.takes?.map((l) => ({ ...l, clips: clips(l.clips) })),
      automation: lanes(t, (v) => { const x = laneValue(v, at); const later = v.filter((q) => q.beat >= at - EPS); return [...v.filter((q) => q.beat < at - EPS), ...(later.length ? [{ beat: at, value: x }, { beat: at + len, value: x }] : []), ...later.map((q) => ({ ...q, beat: q.beat + len }))] }),
    })),
    markers: p.markers?.map((m) => ({ ...m, beat: shift(m.beat), ...(m.end !== undefined ? { end: m.end > at + EPS ? m.end + len : m.end } : {}) })),
    tempoMap: p.tempoMap?.map((q) => ({ ...q, beat: shift(q.beat) })),
    signatures: p.signatures?.map((q) => ({ ...q, bar: q.bar * bpb >= at - EPS ? q.bar + Math.round(len / bpb) : q.bar })),
    loop: p.loop ? { ...p.loop, start: shift(p.loop.start), end: p.loop.end > at + EPS ? p.loop.end + len : p.loop.end } : p.loop,
  }
}

/** cuts from..to out of the song: what comes after moves up */
export function deleteRange(p: Project, from: number, to: number): Project {
  const len = to - from, bpb = p.timeSignature?.[0] || 4, bpm = p.bpm || 120
  const back = (b: number): number => (b >= to - EPS ? b - len : b > from ? from : b)
  const clips = (list: Clip[]): Clip[] => { const r = cutRange(list, from, to, bpm); return [...r.before, ...r.after.map((c) => move(c, -len))] }
  const gone = (b: number): boolean => b >= from - EPS && b < to - EPS
  return {
    ...p,
    tracks: p.tracks.map((t) => ({
      ...t, clips: clips(t.clips), takes: t.takes?.map((l) => ({ ...l, clips: clips(l.clips) })),
      automation: lanes(t, (v) => [...v.filter((q) => q.beat < from - EPS), ...(from > EPS ? [{ beat: Math.max(0, from - 0.001), value: laneValue(v, from) }] : []), { beat: from, value: laneValue(v, to) }, ...v.filter((q) => q.beat > to + EPS).map((q) => ({ ...q, beat: q.beat - len }))]),
    })),
    markers: p.markers?.filter((m) => !gone(m.beat)).map((m) => ({ ...m, beat: back(m.beat), ...(m.end !== undefined ? { end: back(m.end) } : {}) })),
    tempoMap: p.tempoMap?.filter((q) => !gone(q.beat) || Math.abs(q.beat) < EPS).map((q) => ({ ...q, beat: back(q.beat) })),
    signatures: p.signatures?.filter((q) => !gone(q.bar * bpb)).map((q) => ({ ...q, bar: q.bar * bpb >= to - EPS ? q.bar - Math.round(len / bpb) : q.bar })),
    loop: p.loop ? { ...p.loop, start: back(p.loop.start), end: Math.max(back(p.loop.start) + bpb, back(p.loop.end)) } : p.loop,
  }
}
