// Values that are being turned on a MIDI device. Writing each of them into the project drew the whole Studio again, a hundred
// times a second, and the next value waited for that (owner, 1.1.2027: "the latency has to get smaller"). So a turned value is
// kept here first: the sound takes it at once, the control shows it with the next picture, and the project gets it when the knob
// rests, or before anything else is done.
import { create } from 'zustand'
import { useProjectStore } from '../stores/project.store'
import type { InsertFx, Track } from '../types'
import { fromUnit, INSERT_PARAMS, withAmount } from './fx'

/** what of a track (or of the master: only its effects) a knob can change */
export type Mixed = Pick<Track, 'id'> & Partial<Pick<Track, 'volume' | 'pan' | 'sends' | 'fx' | 'automation'>>

const REST_MS = 180
const MASTER = '__master__'
const values = new Map<string, Map<string, number>>()       // track id → value → where it stands, 0..1

/** the controls that show one of these values */
export const useLive = create<{ tracks: Record<string, Record<string, number>> }>(() => ({ tracks: {} }))

function withValue<T extends Mixed>(t: T, key: string, v: number): T {
  if (key === 'volume') return { ...t, volume: v }
  if (key === 'pan') return { ...t, pan: Math.abs(v * 2 - 1) < 0.02 ? 0 : v * 2 - 1 }
  if (key.startsWith('send:')) return { ...t, sends: { ...(t.sends ?? {}), [key.slice(5)]: v } }
  const m = /^fx:([^:]+):(.+)$/.exec(key)
  if (!m) return t
  const set = (f: InsertFx): InsertFx => {
    if (f.id !== m[1] || f.type === 'vst' && m[2] !== 'wet') return f
    if (m[2] === 'wet') return { ...f, ...withAmount(f, v) }
    const d = f.type === 'vst' ? undefined : INSERT_PARAMS[f.type]?.find((x) => x.key === m[2])
    return d ? { ...f, p: { ...f.p, [d.key]: Math.round(fromUnit(f.type, d.key, v) / d.step) * d.step } } : f
  }
  return { ...t, fx: (t.fx ?? []).map(set) }
}

/** a track with the values that are being turned now; the same object when there are none */
export function withLive<T extends Mixed>(t: T): T {
  const mine = values.get(t.id)
  if (!mine) return t
  let out = t
  for (const [key, v] of mine) out = withValue(out, key, v)
  return out
}

const heard: Array<(before: Mixed, now: Mixed) => void> = []
/** called for every turned value, at once: first the recording of automation, then the sound */
export const onLive = (f: (before: Mixed, now: Mixed) => void): void => { heard.push(f) }

const mixedOf = (id: string): Mixed | undefined => {
  const p = useProjectStore.getState().project
  return id === MASTER ? { id, fx: p.masterFx ?? [] } : p.tracks.find((t) => t.id === id)
}

let asked = false, drawn = true
function show(): void {
  drawn = false
  if (asked) return
  asked = true
  const go = (): void => {
    asked = false
    if (drawn) return
    drawn = true
    useLive.setState({ tracks: Object.fromEntries([...values].map(([id, m]) => [id, Object.fromEntries(m)])) })
  }
  if (typeof requestAnimationFrame === 'function' && !document.hidden) requestAnimationFrame(go); else setTimeout(go, 16)
}

let rest: ReturnType<typeof setTimeout> | undefined
/** a knob of a MIDI device stands at `v` (0..1) now */
export function turnLive(id: string, key: string, v: number): void {
  const t = mixedOf(id)
  if (!t) return
  const before = withLive(t)
  const mine = values.get(id) ?? new Map<string, number>()
  values.set(id, mine)
  mine.set(key, v)
  const now = withLive(t)
  for (const f of heard) f(before, now)
  show()
  clearTimeout(rest)
  rest = setTimeout(settle, REST_MS)
}

let settling = false
export const isSettling = (): boolean => settling
/** writes what was turned into the project */
export function settle(): void {
  clearTimeout(rest)
  if (!values.size || settling) return
  const st = useProjectStore.getState()
  const all = [...values.entries()]
  settling = true
  try {
    for (const [id, mine] of all) {
      const t = mixedOf(id)
      if (!t) continue
      const now = withLive(t), keys = [...mine.keys()]
      if (id === MASTER) { st.updateProject({ masterFx: now.fx }); continue }
      const patch: Partial<Track> = {}
      if (mine.has('volume')) patch.volume = now.volume
      if (mine.has('pan')) patch.pan = now.pan
      if (keys.some((k) => k.startsWith('send:'))) patch.sends = now.sends
      if (keys.some((k) => k.startsWith('fx:'))) patch.fx = now.fx
      st.updateTrack(id, patch)
    }
  } finally { settling = false; values.clear() }
  show()
}
// whatever is done next with the mouse or a key finds the project as it is heard
if (typeof window !== 'undefined' && window.addEventListener) for (const e of ['pointerdown', 'keydown', 'pagehide']) window.addEventListener(e, settle, true)
