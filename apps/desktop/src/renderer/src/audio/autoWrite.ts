// Recording automation: while the song plays, moving a fader, a knob, a send or the setting of a built-in effect writes
// the movement into the lane of that value. It watches the project, not the controls, so it works the same from the
// Studio, the Mixer, the Channel tab, the effect rack and MIDI controllers.
// The knobs of plugins are not in the project: the plugin host tells which one was moved (pluginMoved).
//   touch: writes while the control is moved or held, then the lane goes on as before
//   latch: writes from the first movement until the song stops; the control stays where it was left
import { create } from 'zustand'
import { useProjectStore } from '../stores/project.store'
import { useAudioStore } from '../stores/audio.store'
import type { AutoParam, AutoPoint, InsertFx, Project, Track } from '../types'
import { rangeOf, replacePart, valueAt } from './automation'
import { AUTOMATABLE, INSERT_LABEL, INSERT_PARAMS, toUnit } from './fx'
import { isSettling, onLive, settle, useLive, withLive } from './live'

export type WriteMode = 'off' | 'touch' | 'latch'

export const useAutoWrite = create<{ mode: WriteMode; pencil: boolean; touched: Record<string, true>; live: Record<string, AutoPoint[]> }>(() => ({ mode: 'off', pencil: false, touched: {}, live: {} }))   // live: what is being written now, for the lane

export const touchKey = (trackId: string, param: string): string => `${trackId}|${param}`
export const isTouched = (trackId: string, param: string): boolean => !!useAutoWrite.getState().touched[touchKey(trackId, param)]
export const toleranceOf = (param: AutoParam): number => { const [lo, hi] = rangeOf(param); return (hi - lo) * 0.006 }

// Record is on: what is moved meanwhile is recorded too, whatever the A button says (owner, 1.1.2027)
const byRecord = (): boolean => useAutoWrite.getState().mode === 'off' && useAudioStore.getState().isRecording
const modeNow = (): WriteMode => (byRecord() ? 'touch' : useAutoWrite.getState().mode)

interface Pass { trackId: string; param: AutoParam; from: number; last: number; value: number; base: number; points: AutoPoint[]; at: number; name?: string; held?: boolean; heardOnly?: boolean; stays?: boolean; knob?: boolean; hand?: boolean }      // heardOnly: nothing is recorded, the lane only waits while the hand moves

const RELEASE_MS = 350        // no movement for this long and no mouse button down: the control was let go
const KNOB_MS = 1000          // a knob of a MIDI device cannot tell that it was let go, and its steps come slowly: with the time of the mouse every
                              // step fell back to the old curve, and a slow turn changed nothing (owner, 1.1.2027)
const JUMP_BEATS = 4          // further ahead between two frames than playing can be: the playhead was moved
const passes = new Map<string, Pass>()
let pointerDown = false
let writing = false           // the change of the project is our own

const showTouched = (): void => useAutoWrite.setState({ touched: Object.fromEntries([...passes.keys()].map((k) => [k, true as const])) })

let drawnAt = 0
/** the lanes draw what is being written, a few times a second */
function showLive(): void {
  const now = Date.now()
  if (passes.size && now - drawnAt < 60) return
  const list = [...passes].filter(([, p]) => !p.heardOnly)
  if (!list.length && !Object.keys(useAutoWrite.getState().live).length) return
  drawnAt = now
  useAutoWrite.setState({ live: Object.fromEntries(list.map(([k, p]) => [k, [...p.points, { beat: p.last, value: p.value }]])) })
}

let knobTurns = false, knobAt = 0
/** runs a change that comes from a knob of a MIDI device */
export function byKnob(run: () => void): void {
  knobTurns = true; knobAt = Date.now()
  try { run() } finally { knobTurns = false }
}
const letGo = (p: Pass): boolean => !pointerDown && !p.held && Date.now() - p.at > (p.knob ? KNOB_MS : RELEASE_MS)

/** A linked knob always changes the value, also where a curve is (owner, 1.1.2027): without Record the curve is silent from
 *  then on until the song is stopped. Turned while the song stands still, it counts for the next time it is played. */
function takeOver(trackId: string, param: AutoParam, value: number): void {
  const key = touchKey(trackId, param), beat = useAudioStore.getState().currentBeat
  const p = passes.get(key)
  if (p?.hand) { p.value = value; p.at = Date.now(); return }
  passes.set(key, { trackId, param, from: beat, last: beat, value, base: value, points: [], at: Date.now(), heardOnly: true, knob: true, hand: true })
  showTouched()
}
function dropHands(): void {
  let any = false
  for (const [k, p] of passes) if (p.hand) { passes.delete(k); any = true }
  if (any) showTouched()
}

/** the values of a track that can be automated: volume, pan, sends and the settings of its built-in effects */
export function automatableValues(t: Track): Map<AutoParam, number> {
  const out = new Map<AutoParam, number>([['volume', t.volume], ['pan', Math.max(-1, Math.min(1, t.pan ?? 0))]])
  for (const [id, v] of Object.entries(t.sends ?? {})) out.set(`send:${id}` as AutoParam, v)
  for (const f of t.fx ?? []) {
    if (f.type === 'vst') continue
    for (const k of AUTOMATABLE[f.type] ?? []) {
      const d = INSERT_PARAMS[f.type].find((x) => x.key === k)
      if (d) out.set(`fx:${f.id}:${k}` as AutoParam, Math.max(0, Math.min(1, toUnit(f.type, k, f.p[k] ?? d.def))))
    }
  }
  return out
}

/** writes what was recorded so far into the lane, up to `to`, and shows the lane */
function commit(p: Pass, to: number): void {
  const st = useProjectStore.getState()
  const t = st.project.tracks.find((x) => x.id === p.trackId)
  if (!t || to <= p.from) return
  const old = t.automation?.[p.param]
  let points = replacePart(old, p.points, p.from, to, p.base, toleranceOf(p.param))
  // recorded with Record: where no curve goes on behind it, the value stays where the knob was left, it does not jump back
  if (p.stays && !old?.some((q) => q.beat > to)) points = [...points.filter((q) => q.beat < to - 1e-6), { beat: to, value: p.value }]
  const lanes = t.autoLanes ?? (t.showAutomation ? [t.showAutomation] : [])
  const patch: Partial<Track> = { automation: { ...(t.automation ?? {}), [p.param]: points }, autoLanes: lanes.includes(p.param) ? lanes : [...lanes, p.param], showAutomation: null }
  const fx = /^fx:([^:]+):(.+)$/.exec(p.param)
  if (fx && p.name !== undefined) {               // a plugin: an effect or the instrument of the track
    const named = (f: InsertFx): InsertFx => (f.id === fx[1] ? { ...f, paramNames: { ...(f.paramNames ?? {}), [fx[2]]: p.name! } } : f)
    if (t.instrument?.id === fx[1]) patch.instrument = named(t.instrument)
    else patch.fx = (t.fx ?? []).map(named)
  } else if (fx) {                                       // the name of the lane
    patch.fx = namedFx(t, fx[1], fx[2])
  }
  writing = true
  try { st.updateTrack(t.id, patch) } finally { writing = false }
}

/** the effects of a track, with the name of a built-in setting noted for its lane */
const namedFx = (t: Track, id: string, key: string): InsertFx[] => (t.fx ?? []).map((f) => {
  const d = f.id === id && f.type !== 'vst' ? INSERT_PARAMS[f.type].find((x) => x.key === key) : undefined
  return d ? { ...f, paramNames: { ...(f.paramNames ?? {}), $: INSERT_LABEL[f.type], [d.key]: d.label } } : f
})

/** the lane is there from the first movement on, so the line is seen while it is written */
function openLane(trackId: string, param: AutoParam): void {
  const t = useProjectStore.getState().project.tracks.find((x) => x.id === trackId)
  const lanes = t?.autoLanes ?? (t?.showAutomation ? [t.showAutomation] : [])
  if (!t || lanes.includes(param)) return
  const fx = /^fx:([^:]+):(.+)$/.exec(param)
  writing = true
  try { useProjectStore.getState().updateTrack(t.id, { autoLanes: [...lanes, param], showAutomation: null, ...(fx ? { fx: namedFx(t, fx[1], fx[2]) } : {}) }) } finally { writing = false }
}

function end(key: string, to: number): void {
  const p = passes.get(key)
  if (!p) return
  passes.delete(key)
  if (!p.heardOnly) commit(p, to)
}

function endAll(): void {
  if (!passes.size) return
  for (const [k, p] of [...passes]) end(k, p.last)
  showTouched(); showLive()
}

function changed(project: Project, before: Project): void {
  if (writing || isSettling() || project.id !== before.id) return
  compare(project.tracks.map((t) => [before.tracks.find((x) => x.id === t.id), t]))
}

/** which values are different, and what that means for their curves */
function compare(list: Array<[Track | undefined, Track]>): void {
  const mode = modeNow()
  const audio = useAudioStore.getState()
  const byHand = knobTurns && (!audio.isPlaying || mode === 'off')
  if (!audio.isPlaying && !byHand) return
  const beat = audio.currentBeat
  let started = false
  for (const [old, t] of list) {
    if (!old || old === t) continue
    const was = automatableValues(old)
    for (const [param, value] of automatableValues(t)) {
      const prev = was.get(param) ?? (param.startsWith('send:') ? 0 : undefined)
      if (prev === undefined || Math.abs(prev - value) < 1e-9) continue
      if (mode === 'off' && !t.automation?.[param]?.length) continue          // no lane: the value is heard as it is
      if (byHand) { if (t.automation?.[param]?.length) takeOver(t.id, param, value); continue }
      if (passes.get(touchKey(t.id, param))?.hand) passes.delete(touchKey(t.id, param))
      if (write(t.id, param, beat, value, prev)) { started = true; Object.assign(passes.get(touchKey(t.id, param))!, { heardOnly: mode === 'off', stays: byRecord() }); if (mode !== 'off') openLane(t.id, param) }
      if (knobTurns) passes.get(touchKey(t.id, param))!.knob = true
    }
  }
  if (started) showTouched()
}

/** one movement of a control; true: it is the first one of a new part */
function write(trackId: string, param: AutoParam, beat: number, value: number, base: number): boolean {
  const key = touchKey(trackId, param)
  let p = passes.get(key)
  const first = !p
  if (!p) { p = { trackId, param, from: beat, last: beat, value, base, points: [], at: 0 }; passes.set(key, p) }
  // a control that was held still for a while: the line stays level until it moves again
  const tail = p.points[p.points.length - 1]
  if (tail && p.last > tail.beat + 0.02 && Date.now() - p.at > (p.knob ? 600 : 150)) p.points.push({ beat: p.last, value: tail.value })
  if (tail && Math.abs(tail.beat - beat) < 1e-6) tail.value = value; else p.points.push({ beat, value })
  p.value = value; p.last = beat; p.at = Date.now()
  return first
}

const MANY = 6                // so many knobs at once is a preset that was loaded, not a hand

/** knobs of a plugin of the Studio were moved in its window (or by a MIDI controller) */
export function pluginMoved(fxId: string, params: Array<{ i: number; name: string; value: number; held: boolean }>): void {
  const mode = modeNow()
  const audio = useAudioStore.getState()
  const byHand = Date.now() - knobAt < 300 && (!audio.isPlaying || mode === 'off')
  if ((!byHand && (mode === 'off' || !audio.isPlaying)) || params.length >= MANY) return
  const t = useProjectStore.getState().project.tracks.find((x) => x.instrument?.id === fxId || x.fx?.some((f) => f.id === fxId))
  if (!t) return
  if (byHand) { for (const q of params) if (t.automation?.[`fx:${fxId}:${q.i}`]?.length) takeOver(t.id, `fx:${fxId}:${q.i}` as AutoParam, q.value); return }
  let started = false
  for (const q of params) {
    const param = `fx:${fxId}:${q.i}` as AutoParam
    if (passes.get(touchKey(t.id, param))?.hand) passes.delete(touchKey(t.id, param))
    const p = passes.get(touchKey(t.id, param))
    if (p && Math.abs(p.value - q.value) < 1e-6) { p.held = q.held; continue }       // let go, or held still
    if (write(t.id, param, audio.currentBeat, q.value, q.value)) started = true
    const now = passes.get(touchKey(t.id, param))!
    if (Date.now() - knobAt < 300) now.knob = true
    now.name = q.name; now.held = q.held; now.stays = byRecord()
  }
  if (started) showTouched()
}

function moved(beat: number): void {
  if (!passes.size) return
  const mode = modeNow()
  let any = false
  for (const [key, p] of [...passes]) {
    if (p.hand) { p.last = beat; continue }
    if (beat < p.last - 0.05 || beat > p.last + JUMP_BEATS) {     // the loop starts again, or the playhead was moved
      end(key, p.last)
      const t = useProjectStore.getState().project.tracks.find((x) => x.id === p.trackId)
      if (t && (mode === 'latch' || (p.knob && !letGo(p)) || pointerDown || p.held)) {
        passes.set(key, { ...p, from: beat, last: beat, points: [{ beat, value: p.value }], base: valueAt(t.automation?.[p.param], beat, p.base) })
      }
      any = true
      continue
    }
    p.last = Math.max(p.last, beat)
    if (mode !== 'latch' && letGo(p)) { end(key, beat); any = true }
  }
  if (any) showTouched()
  showLive()
}

onLive((before, now) => { if (now.id !== '__master__') compare([[before as Track, now as Track]]) })
useProjectStore.subscribe((s, prev) => { if (s.project !== prev.project) changed(s.project, prev.project) })
useAudioStore.subscribe((s, prev) => {
  if (s.isPlaying !== prev.isPlaying || s.isRecording !== prev.isRecording) settle()
  if (s.isRecording && !prev.isRecording) dropHands()          // the curves are heard again, and corrected where a knob is turned
  if (prev.isPlaying && !s.isPlaying) endAll()
  else if (s.isPlaying && s.currentBeat !== prev.currentBeat) moved(s.currentBeat)
})
useAutoWrite.subscribe((s, prev) => { if (s.mode !== prev.mode) endAll() })
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pointerdown', () => { pointerDown = true }, true)
  for (const e of ['pointerup', 'pointercancel']) window.addEventListener(e, () => { pointerDown = false }, true)
  window.addEventListener('blur', () => { pointerDown = false })        // the window lost the focus (not one of its fields)
}

/** off → touch → latch → off */
export function nextWriteMode(): WriteMode {
  const m = useAutoWrite.getState().mode
  const mode: WriteMode = m === 'off' ? 'touch' : m === 'touch' ? 'latch' : 'off'
  useAutoWrite.setState({ mode })
  return mode
}

/** The values of a track as they sound now: an automated one follows its lane at the playhead, except while it is being
 *  recorded. `locked`: the lane decides, moving the control would do nothing. */
export function useMixNow(t: Track | undefined): { value: (param: AutoParam, own: number) => number; locked: (param: AutoParam) => boolean } {
  const lanes = t?.automation
  const auto = !!lanes && Object.entries(lanes).some(([k, v]) => !k.startsWith('fx:') && (v?.length ?? 0) > 0)
  const beat = useAudioStore((s) => (auto ? s.currentBeat : 0))
  const playing = useAudioStore((s) => (auto ? s.isPlaying : false))
  const mode = useAutoWrite((s) => s.mode)
  const rec = useAudioStore((s) => s.isRecording)
  const touched = useAutoWrite((s) => s.touched)
  const live = useLive((s) => (t ? s.tracks[t.id] : undefined))             // being turned on a MIDI device
  const turned = (param: AutoParam, own: number): number => {
    if (!t || live?.[param] === undefined) return own
    const now = withLive(t)
    return param === 'volume' ? now.volume : param === 'pan' ? now.pan : now.sends?.[param.slice(5)] ?? own
  }
  return {
    value: (param, own) => (lanes?.[param]?.length && !touched[touchKey(t!.id, param)] ? valueAt(lanes[param], beat, own) : turned(param, own)),
    locked: (param) => !!lanes?.[param]?.length && !(playing && (mode !== 'off' || rec))
  }
}
