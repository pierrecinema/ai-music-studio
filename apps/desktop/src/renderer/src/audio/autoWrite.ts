// Recording automation: while the song plays, moving a fader, a knob, a send or the setting of a built-in effect writes
// the movement into the lane of that value. It watches the project, not the controls, so it works the same from the
// Studio, the Mixer, the Channel tab, the effect rack and MIDI controllers.
//   touch: writes while the control is moved or held, then the lane goes on as before
//   latch: writes from the first movement until the song stops; the control stays where it was left
import { create } from 'zustand'
import { useProjectStore } from '../stores/project.store'
import { useAudioStore } from '../stores/audio.store'
import type { AutoParam, AutoPoint, Project, Track } from '../types'
import { rangeOf, replacePart, valueAt } from './automation'
import { AUTOMATABLE, INSERT_LABEL, INSERT_PARAMS, toUnit } from './fx'

export type WriteMode = 'off' | 'touch' | 'latch'

export const useAutoWrite = create<{ mode: WriteMode; pencil: boolean; touched: Record<string, true> }>(() => ({ mode: 'off', pencil: false, touched: {} }))

export const touchKey = (trackId: string, param: string): string => `${trackId}|${param}`
export const isTouched = (trackId: string, param: string): boolean => !!useAutoWrite.getState().touched[touchKey(trackId, param)]
export const toleranceOf = (param: AutoParam): number => { const [lo, hi] = rangeOf(param); return (hi - lo) * 0.006 }

interface Pass { trackId: string; param: AutoParam; from: number; last: number; value: number; base: number; points: AutoPoint[]; at: number }

const RELEASE_MS = 350        // no movement for this long and no mouse button down: the control was let go
const JUMP_BEATS = 4          // further ahead between two frames than playing can be: the playhead was moved
const passes = new Map<string, Pass>()
let pointerDown = false
let writing = false           // the change of the project is our own

const showTouched = (): void => useAutoWrite.setState({ touched: Object.fromEntries([...passes.keys()].map((k) => [k, true as const])) })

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
  const points = replacePart(t.automation?.[p.param], p.points, p.from, to, p.base, toleranceOf(p.param))
  const lanes = t.autoLanes ?? (t.showAutomation ? [t.showAutomation] : [])
  const patch: Partial<Track> = { automation: { ...(t.automation ?? {}), [p.param]: points }, autoLanes: lanes.includes(p.param) ? lanes : [...lanes, p.param], showAutomation: null }
  const fx = /^fx:([^:]+):(.+)$/.exec(p.param)
  if (fx) {                                       // the name of the lane
    patch.fx = (t.fx ?? []).map((f) => {
      const d = f.id === fx[1] && f.type !== 'vst' ? INSERT_PARAMS[f.type].find((x) => x.key === fx[2]) : undefined
      return d ? { ...f, paramNames: { ...(f.paramNames ?? {}), $: INSERT_LABEL[f.type], [d.key]: d.label } } : f
    })
  }
  writing = true
  try { st.updateTrack(t.id, patch) } finally { writing = false }
}

function end(key: string, to: number): void {
  const p = passes.get(key)
  if (!p) return
  passes.delete(key)
  commit(p, to)
}

function endAll(): void {
  if (!passes.size) return
  for (const [k, p] of [...passes]) end(k, p.last)
  showTouched()
}

function changed(project: Project, before: Project): void {
  const { mode } = useAutoWrite.getState()
  const audio = useAudioStore.getState()
  if (writing || mode === 'off' || !audio.isPlaying || project.id !== before.id) return
  const beat = audio.currentBeat
  let started = false
  for (const t of project.tracks) {
    const old = before.tracks.find((x) => x.id === t.id)
    if (!old || old === t) continue
    const was = automatableValues(old)
    for (const [param, value] of automatableValues(t)) {
      const prev = was.get(param) ?? (param.startsWith('send:') ? 0 : undefined)
      if (prev === undefined || Math.abs(prev - value) < 1e-9) continue
      const key = touchKey(t.id, param)
      let p = passes.get(key)
      if (!p) { p = { trackId: t.id, param, from: beat, last: beat, value, base: prev, points: [], at: 0 }; passes.set(key, p); started = true }
      // a control that was held still for a while: the line stays level until it moves again
      const tail = p.points[p.points.length - 1]
      if (tail && p.last > tail.beat + 0.02 && Date.now() - p.at > 150) p.points.push({ beat: p.last, value: tail.value })
      if (tail && Math.abs(tail.beat - beat) < 1e-6) tail.value = value; else p.points.push({ beat, value })
      p.value = value; p.last = beat; p.at = Date.now()
    }
  }
  if (started) showTouched()
}

function moved(beat: number): void {
  if (!passes.size) return
  const { mode } = useAutoWrite.getState()
  let any = false
  for (const [key, p] of [...passes]) {
    if (beat < p.last - 0.05 || beat > p.last + JUMP_BEATS) {     // the loop starts again, or the playhead was moved
      end(key, p.last)
      const t = useProjectStore.getState().project.tracks.find((x) => x.id === p.trackId)
      if (t && (mode === 'latch' || pointerDown)) {
        passes.set(key, { ...p, from: beat, last: beat, points: [{ beat, value: p.value }], base: valueAt(t.automation?.[p.param], beat, p.base) })
      }
      any = true
      continue
    }
    p.last = Math.max(p.last, beat)
    if (mode === 'touch' && !pointerDown && Date.now() - p.at > RELEASE_MS) { end(key, beat); any = true }
  }
  if (any) showTouched()
}

useProjectStore.subscribe((s, prev) => { if (s.project !== prev.project) changed(s.project, prev.project) })
useAudioStore.subscribe((s, prev) => {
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
  const touched = useAutoWrite((s) => s.touched)
  return {
    value: (param, own) => (lanes?.[param]?.length && !touched[touchKey(t!.id, param)] ? valueAt(lanes[param], beat, own) : own),
    locked: (param) => !!lanes?.[param]?.length && !(playing && mode !== 'off')
  }
}
