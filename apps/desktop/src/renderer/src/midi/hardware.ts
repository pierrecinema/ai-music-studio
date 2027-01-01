// MIDI hardware (Settings → MIDI): every connected MIDI device, with two switches like in Ableton: Notes (keys and
// pads play the selected track, and are recorded) and Control (knobs, faders and buttons drive the app through a
// mapping). Known devices start with a ready mapping (midi/devices.ts); MIDI Learn links any control to any target.
// A Novation Launchpad is put into programmer mode and its grid drives the Studio (midi/launchpad.ts).
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useProjectStore } from '../stores/project.store'
import { useAudioStore } from '../stores/audio.store'
import { isPlaying, pause, play, stop } from '../audio/engine'
import { noteOff, noteOn, startAnyRecording } from '../audio/midiRecord'
import { jumpMarker, toggleAutomationLane, toggleLoop } from '../components/timeline/studioOps'
import { vstParams, vstSetParam, type VstParam } from '../audio/vst/host'
import { liveSampleRate } from '../audio/engine'
import { INSERT_PARAMS, amountOf, fromUnit, toUnit, withAmount } from '../audio/fx'
import { valueAt } from '../audio/automation'
import { byKnob, isTouched } from '../audio/autoWrite'
import { keyOf, specialKey, profileFor, type Mapping, type Target } from './devices'
import { newestOnly, oncePerPicture } from '../lib/newestOnly'
import { readKnob, speedUp, stepsOf, unseen, type Rel, type Seen } from './relative'
import { launchpadAttach, launchpadMessage } from './launchpad'
import type { AutoParam, InsertFx, Track } from '../types'

export interface DeviceSettings { notes: boolean; control: boolean; mappings?: Mapping[]; rel?: Record<string, Rel> }   // no mappings: the profile's; rel: its endless knobs
export interface Port { id: string; name: string; type: 'input' | 'output'; manufacturer: string; state: string }

interface MidiHwState {
  devices: Record<string, DeviceSettings>
  ports: Port[]                       // not saved: what is connected now
  learning: { device: string; target: Target } | null
  last: { device: string; key: string; value: number } | null   // the last control message (shown in Settings)
  learned: { knob: string; target: Target } | null              // the control that was linked last (for a moment, to say so)
  available: boolean
  octave: number                      // keyboard transposition in octaves (-4..4), for small keyboards
  setOctave: (n: number) => void
  set: (name: string, patch: Partial<DeviceSettings>) => void
}

const DEFAULT: DeviceSettings = { notes: true, control: true }

export const useMidiHw = create<MidiHwState>()(
  persist(
    (set): MidiHwState => ({
      devices: {},
      ports: [] as Port[],
      learning: null,
      last: null,
      learned: null,
      available: true,
      octave: 0,
      setOctave: (n: number): void => set({ octave: Math.max(-4, Math.min(4, Math.round(n))) }),
      set: (name: string, patch: Partial<DeviceSettings>): void => set((s: MidiHwState) => ({ devices: { ...s.devices, [name]: { ...(s.devices[name] ?? DEFAULT), ...patch } } })),
    }),
    { name: 'ams-midi-hardware', partialize: (s) => ({ devices: s.devices, octave: s.octave }) as Partial<MidiHwState> }
  )
)

export function settingsOf(name: string, devices = useMidiHw.getState().devices): DeviceSettings {
  return devices[name] ?? DEFAULT
}
export function mappingsOf(name: string): Mapping[] {
  return settingsOf(name).mappings ?? profileFor(name)?.mappings ?? []
}

// ── the targets ───────────────────────────────────────────────────────────────

const selectedTrack = (): Track | undefined => {
  const s = useProjectStore.getState()
  return s.project.tracks.find((t) => t.id === s.selectedTrackId) ?? s.project.tracks[0]
}

// the effect (or instrument) whose knobs the plugin targets turn: the instrument of a MIDI track, else its first effect
const pluginOf = (t: Track): InsertFx | undefined => (t.instrument?.vst ? t.instrument : t.fx?.[0])
const paramCache = new Map<string, VstParam[]>()

// a plugin answers every setting: only the newest value waits for it
const newest = newestOnly()
const sendToPlugin = (fx: InsertFx, index: number, v: number): Promise<void> => newest(`${fx.id}:${index}`, v, (x) => vstSetParam(fx, liveSampleRate(), index, x))

async function turnPlugin(slot: number, v: number): Promise<void> {
  const t = selectedTrack()
  const fx = t && pluginOf(t)
  if (!t || !fx) return
  if (fx.type === 'vst') {
    try {
      let list = paramCache.get(fx.id)
      if (!list) { list = (await vstParams(fx, liveSampleRate())).filter((p) => !/bypass/i.test(p.name)); paramCache.set(fx.id, list) }
      const p = list[slot]
      if (p) await sendToPlugin(fx, p.i, v)
    } catch { /* plugin not loaded */ }
    return
  }
  const d = INSERT_PARAMS[fx.type]?.[slot]
  if (!d) return
  const value = Math.round((d.min + v * (d.max - d.min)) / d.step) * d.step
  useProjectStore.getState().updateTrack(t.id, { fx: (t.fx ?? []).map((f) => (f.id === fx.id ? { ...f, p: { ...f.p, [d.key]: value } } : f)) })
}

/** the track a linked control belongs to; the master of the Studio counts as one (only its effects) */
const MASTER = '__master__'                                  // MASTER_TRACK_ID of the Studio
export function holder(trackId: string): { track?: Track; fx: InsertFx[]; put: (fx: InsertFx[]) => void } | null {
  const pst = useProjectStore.getState()
  if (trackId === MASTER) return { fx: pst.project.masterFx ?? [], put: (masterFx) => pst.updateProject({ masterFx }) }
  const t = pst.project.tracks.find((x) => x.id === trackId)
  return t ? { track: t, fx: t.fx ?? [], put: (fx) => pst.updateTrack(t.id, { fx }) } : null
}

/** sets one automation parameter of a track live: volume, pan, a send, or an effect / plugin setting (value 0..1) */
function setParam(trackId: string, key: string, v: number): void {
  const pst = useProjectStore.getState()
  const h = holder(trackId)
  const t = h?.track
  if (!h) return
  if (!t && !key.startsWith('fx:')) return
  if (t && key === 'volume') { pst.updateTrack(t.id, { volume: v }); return }
  if (t && key === 'pan') { pst.updateTrack(t.id, { pan: Math.abs(v * 2 - 1) < 0.02 ? 0 : v * 2 - 1 }); return }
  if (t && key.startsWith('send:')) { pst.updateTrack(t.id, { sends: { ...(t.sends ?? {}), [key.slice(5)]: v } }); return }
  const m = /^fx:([^:]+):(.+)$/.exec(key)
  if (!m) return
  const fx = [...h.fx, ...(t?.instrument ? [t.instrument] : [])].find((f) => f.id === m[1])
  if (!fx) return
  const change = (patch: Partial<InsertFx>): void => h.put(h.fx.map((f) => (f.id === fx.id ? { ...f, ...patch } : f)))
  if (m[2] === WET) { change(withAmount(fx, v)); return }
  if (fx.type === 'vst') { void sendToPlugin(fx, Number(m[2]), v); return }
  const d = INSERT_PARAMS[fx.type]?.find((x) => x.key === m[2])
  if (!d) return
  const value = Math.round(fromUnit(fx.type, m[2], v) / d.step) * d.step
  change({ p: { ...fx.p, [d.key]: value } })
}

/** where a target stands now, 0..1 (an automated value: where its curve is); null: only the plugin knows */
function valueOf(target: Target): number | null {
  const pst = useProjectStore.getState()
  const audio = useAudioStore.getState()
  if (target.kind === 'master') return audio.masterVolume
  if (target.kind === 'bpm') return (pst.project.bpm - 60) / 140
  const param = (trackId: string, key: string): number | null => {
    const h = holder(trackId)
    const t = h?.track
    if (!h) return null
    const heard = (own: number): number => {
      const lane = t?.automation?.[key as AutoParam]
      return lane?.length && audio.isPlaying && !isTouched(trackId, key) ? valueAt(lane, audio.currentBeat, own) : own
    }
    if (t && key === 'volume') return heard(t.volume)
    if (t && key === 'pan') return (heard(t.pan ?? 0) + 1) / 2
    if (t && key.startsWith('send:')) return heard(t.sends?.[key.slice(5)] ?? 0)
    const m = /^fx:([^:]+):(.+)$/.exec(key)
    const fx = m && h.fx.find((f) => f.id === m[1])
    if (!m || !fx) return null
    if (m[2] === WET) return amountOf(fx)
    const d = fx.type === 'vst' ? undefined : INSERT_PARAMS[fx.type]?.find((x) => x.key === m[2])
    return d ? heard(Math.max(0, Math.min(1, toUnit(fx.type, d.key, fx.p[d.key] ?? d.def)))) : null
  }
  if (target.kind === 'param') return param(target.trackId, target.key)
  const t = selectedTrack()
  if (!t) return null
  if (target.kind === 'selected') {
    if (target.what === 'volume' || target.what === 'pan') return param(t.id, target.what)
    const r = pst.project.returns?.[0]
    return target.what === 'send' && r ? param(t.id, `send:${r.id}`) : null
  }
  if (target.kind === 'plugin') {
    const fx = pluginOf(t)
    const d = fx && fx.type !== 'vst' ? INSERT_PARAMS[fx.type]?.[target.slot] : undefined
    return fx && d ? ((fx.p[d.key] ?? d.def) - d.min) / (d.max - d.min) : null
  }
  return null
}

/** the same for the knob of a plugin: it has to be asked */
async function askPlugin(target: Target): Promise<number> {
  try {
    const t = target.kind === 'param' ? holder(target.trackId)?.track : selectedTrack()
    const id = target.kind === 'param' ? /^fx:([^:]+):(\d+)$/.exec(target.key) : null
    const fx = target.kind === 'param' ? [...(holder(target.trackId)?.fx ?? []), ...(t?.instrument ? [t.instrument] : [])].find((f) => f.id === id?.[1]) : t && pluginOf(t)
    if (!fx || fx.type !== 'vst') return 0.5
    const list = await vstParams(fx, liveSampleRate())
    const p = target.kind === 'plugin' ? list.filter((x) => !/bypass/i.test(x.name))[target.slot] : list.find((x) => x.i === Number(id?.[2]))
    return p?.value ?? 0.5
  } catch { return 0.5 }
}

/** the amount of an effect (dry / wet), a control of every effect */
export const WET = 'wet'

const sameTarget = (a: Target, b: Target): boolean => JSON.stringify(a) === JSON.stringify(b)

/** the control that is linked to a target, on any device: what it is called there */
export function linkOf(target: Target): { device: string; key: string } | null {
  for (const device of Object.keys(useMidiHw.getState().devices)) {
    const m = mappingsOf(device).find((x) => sameTarget(x.target, target))
    if (m) return { device, key: m.key }
  }
  return null
}
export function unlink(target: Target): void {
  const st = useMidiHw.getState()
  for (const device of Object.keys(st.devices)) {
    const list = mappingsOf(device)
    if (list.some((m) => sameTarget(m.target, target))) st.set(device, { mappings: list.filter((m) => !sameTarget(m.target, target)) })
  }
}

/** Ctrl+M: the next knob or fader moved on any MIDI device controls the open automation lane of the selected track */
export function mapAutomationLane(trackId?: string, laneKey?: string): void {
  const pst = useProjectStore.getState()
  const t = pst.project.tracks.find((x) => x.id === (trackId ?? pst.selectedTrackId))
  if (!t) return
  const lanes = t.autoLanes ?? (t.showAutomation ? [t.showAutomation] : [])
  const key = laneKey ?? lanes.find((k) => k !== 'volume' && k !== 'pan') ?? lanes[0] ?? 'volume'
  useMidiHw.setState({ learning: { device: '*', target: { kind: 'param', trackId: t.id, key } }, learned: null })
}

/** what a control does: `v` 0..1 for knobs and faders; `press` for buttons (note-on, or CC above 63) */
export function runTarget(target: Target, v: number, press: boolean): void {
  const pst = useProjectStore.getState()
  switch (target.kind) {
    case 'transport':
      if (!press) return
      if (target.action === 'play') { if (isPlaying()) pause(); else void play() }
      else if (target.action === 'stop') stop()
      else if (target.action === 'record') void startAnyRecording()
      else if (target.action === 'loop') toggleLoop()
      else if (target.action === 'metronome') useAudioStore.getState().toggleMetronome()
      else if (target.action === 'back') jumpMarker(-1)
      else if (target.action === 'forward') jumpMarker(1)
      return
    case 'selected': {
      const t = selectedTrack()
      if (!t) return
      if (target.what === 'volume') pst.updateTrack(t.id, { volume: v })
      else if (target.what === 'pan') pst.updateTrack(t.id, { pan: Math.abs(v * 2 - 1) < 0.02 ? 0 : v * 2 - 1 })
      else if (target.what === 'mute' && press) pst.updateTrack(t.id, { muted: !t.muted })
      else if (target.what === 'solo' && press) pst.updateTrack(t.id, { soloed: !t.soloed })
      else if (target.what === 'arm' && press) pst.updateTrack(t.id, { armed: !t.armed })
      else if (target.what === 'send') { const r = pst.project.returns?.[0]; if (r) pst.updateTrack(t.id, { sends: { ...(t.sends ?? {}), [r.id]: v } }) }
      return
    }
    case 'plugin': void turnPlugin(target.slot, v); return
    case 'param': setParam(target.trackId, target.key, v); return
    case 'octave': if (press) useMidiHw.getState().setOctave(useMidiHw.getState().octave + target.dir); return
    case 'automation': if (press) toggleAutomationLane(); return
    case 'master': useAudioStore.getState().setMasterVolume(v); return
    case 'bpm': pst.setBpm(Math.round(60 + v * 140)); return
    case 'select': {
      if (!press) return
      const ts = pst.project.tracks
      const i = ts.findIndex((t) => t.id === pst.selectedTrackId)
      const next = ts[Math.max(0, Math.min(ts.length - 1, (i < 0 ? 0 : i) + target.dir))]
      if (next) pst.selectTrack(next.id)
    }
  }
}

// ── messages ──────────────────────────────────────────────────────────────────

const held = new Map<string, number>()

// Every value used to draw the whole Studio anew, and they queued up. Now a knob moves once per picture, to where it stands then.
// A hidden window gets no pictures, so it takes a timer.
const turn = oncePerPicture((go) => { if (document.hidden) window.setTimeout(go, 16); else requestAnimationFrame(go) })
const isKnob = (t: Target): boolean => t.kind === 'plugin' || t.kind === 'param' || t.kind === 'master' || t.kind === 'bpm' ||
  (t.kind === 'selected' && (t.what === 'volume' || t.what === 'pan' || t.what === 'send'))

// ── endless knobs ─────────────────────────────────────────────────────────────

const seen = new Map<string, Seen>()
interface Spot { target: string; pos: number; was: number | null; waits: boolean; at: number; ready: boolean }
const spots = new Map<string, Spot>()
const unit = (v: number): number => Math.max(0, Math.min(1, v))

/** an endless knob was turned by `steps`: on from where the value stands now (and finer than the setting can show, so slow turning adds up) */
function turnBy(id: string, target: Target, steps: number): void {
  const now = Date.now()
  const key = JSON.stringify(target)
  let s = spots.get(id)
  const fresh = !s || s.target !== key
  if (!s || fresh) { s = { target: key, pos: 0, was: null, waits: false, at: 0, ready: true }; spots.set(id, s) }
  const spot = s
  const gap = now - spot.at
  const cur = valueOf(target)
  if (cur !== null) { if (!spot.waits && (spot.was === null || Math.abs(cur - spot.was) > 1e-6)) spot.pos = cur }
  else if (fresh || gap > 1500) {                            // a plugin: what is turned until it answers is added to its answer
    spot.ready = false; spot.pos = 0
    void askPlugin(target).then((v) => { spot.pos = unit(v + spot.pos); spot.ready = true; byKnob(() => runTarget(target, spot.pos, false)) })
  }
  spot.at = now
  const by = (steps * speedUp(gap)) / 127
  if (!spot.ready) { spot.pos += by; return }
  spot.pos = unit(spot.pos + by)
  spot.waits = true
  turn(id, () => { spot.waits = false; byKnob(() => runTarget(target, spot.pos, false)); spot.was = valueOf(target) })
}

/** a knob or fader that sends numbers: its position, or the steps of an endless one */
function turned(name: string, key: string, target: Target, v: number): void {
  const id = `${name}:${key}`
  const st = useMidiHw.getState()
  const known = settingsOf(name).rel?.[key] ?? null
  let s = seen.get(id)
  if (!s) { s = unseen(); seen.set(id, s) }
  const before = s.last
  const { kind, wait } = readKnob(s, v, known)
  if (kind !== known) {
    const rel = { ...(settingsOf(name).rel ?? {}) }
    if (kind) rel[key] = kind; else delete rel[key]
    st.set(name, { rel })
  }
  if (wait) return
  if (kind) turnBy(id, target, stepsOf(kind, v) + (kind !== known && before !== null ? stepsOf(kind, before) : 0))
  else turn(id, () => byKnob(() => runTarget(target, v / 127, v > 63)))
}

/** one message from a device (exported for tests) */
export function onMessage(name: string, data: Uint8Array): void {
  const [status, d1 = 0, d2 = 0] = Array.from(data)
  const special = specialKey(data)                        // transport buttons sent as MMC, start / stop or program change
  if (special) {
    const lst = useMidiHw.getState()
    if (lst.learning && (lst.learning.device === name || lst.learning.device === '*')) {
      const list = mappingsOf(name).filter((m) => m.key !== special && JSON.stringify(m.target) !== JSON.stringify(lst.learning!.target))
      lst.set(name, { mappings: [...list, { key: special, target: lst.learning.target }] })
      useMidiHw.setState({ learning: null })
    } else {
      useMidiHw.setState({ last: { device: name, key: special, value: 127 } })
      const m = settingsOf(name).control ? mappingsOf(name).find((x) => x.key === special) : undefined
      if (m) runTarget(m.target, 1, true)
    }
    return
  }
  if (status >= 0xf0) return
  const kind = status & 0xf0
  const key = keyOf(status, d1)
  const st = useMidiHw.getState()
  const isOn = kind === 0x90 && d2 > 0
  // MIDI Learn: the next knob, fader, button or pad becomes the control of the waiting target
  if (st.learning && (st.learning.device === name || st.learning.device === '*') && key && (kind === 0xb0 || isOn)) {
    const list = mappingsOf(name).filter((m) => m.key !== key && JSON.stringify(m.target) !== JSON.stringify(st.learning!.target))
    st.set(name, { mappings: [...list, { key, target: st.learning.target }] })
    useMidiHw.setState({ learning: null, learned: { knob: key, target: st.learning.target } })
    if (kind === 0xb0) { const s = seen.get(`${name}:${key}`) ?? unseen(); seen.set(`${name}:${key}`, s); readKnob(s, d2, settingsOf(name).rel?.[key]) }
    return
  }
  const cfg = settingsOf(name)
  if (key && (kind === 0xb0 || kind === 0x90 || kind === 0x80)) turn('last', () => useMidiHw.setState({ last: { device: name, key, value: d2 } }))
  if (launchpadMessage(name, status, d1, d2)) return
  if (cfg.control && key) {
    const m = mappingsOf(name).find((x) => x.key === key)
    if (m) {
      if (kind === 0xb0 && isKnob(m.target)) turned(name, key, m.target, d2)
      else if (kind === 0xb0) runTarget(m.target, d2 / 127, d2 > 63)
      else if (isOn) runTarget(m.target, d2 / 127, true)
      return                                              // a mapped pad does not also play a note
    }
  }
  if (!cfg.notes) return
  if (isOn) {
    const p = Math.max(0, Math.min(127, d1 + 12 * useMidiHw.getState().octave))
    held.set(`${name}:${d1}`, p)                           // the note off must stop the same (shifted) note
    noteOn(p, d2)
  } else if (kind === 0x80 || (kind === 0x90 && d2 === 0)) {
    const p = held.get(`${name}:${d1}`) ?? d1
    held.delete(`${name}:${d1}`)
    noteOff(p)
  }
}

// ── connection ────────────────────────────────────────────────────────────────

let access: MIDIAccess | null = null
let starting: Promise<number> | null = null

function refreshPorts(): void {
  if (!access) return
  const ports: Port[] = []
  access.inputs.forEach((p) => ports.push({ id: p.id, name: p.name ?? '?', type: 'input', manufacturer: p.manufacturer ?? '', state: p.state }))
  access.outputs.forEach((p) => ports.push({ id: p.id, name: p.name ?? '?', type: 'output', manufacturer: p.manufacturer ?? '', state: p.state }))
  useMidiHw.setState({ ports })
}

function hook(input: MIDIInput): void {
  const name = input.name ?? '?'
  input.onmidimessage = (e: MIDIMessageEvent) => { if (e.data) onMessage(name, e.data) }
  openWithRetry(input)
}

/** Windows lets only one program use a MIDI input: right after a restart the old process may still hold it (the keyboard then
 *  only worked again after unplugging it). So the port is opened on purpose and, if that fails, tried again for a while. */
function openWithRetry(input: MIDIInput, attempt = 0): void {
  if (input.state !== 'connected' || input.connection === 'open') return
  input.open().catch(() => {
    if (attempt < 20) window.setTimeout(() => openWithRetry(input, attempt + 1), 1500)
  })
}

/** connects every MIDI device (once); returns the number of inputs. New devices are taken as they are plugged in. */
export function startMidiHardware(): Promise<number> {
  if (starting) return starting.then(() => access?.inputs.size ?? 0)
  starting = (async () => {
    const nav = navigator as Navigator & { requestMIDIAccess?: (o?: { sysex?: boolean }) => Promise<MIDIAccess> }
    if (!nav.requestMIDIAccess) { useMidiHw.setState({ available: false }); return 0 }
    try { access = await nav.requestMIDIAccess({ sysex: true }) } catch { try { access = await nav.requestMIDIAccess() } catch { useMidiHw.setState({ available: false }); return 0 } }
    access.inputs.forEach(hook)
    access.onstatechange = (e) => {
      const port = (e as MIDIConnectionEvent).port
      if (port?.type === 'input' && port.state === 'connected') hook(port as MIDIInput)
      refreshPorts()
      launchpadAttach(access!)
    }
    refreshPorts()
    launchpadAttach(access)
    // right after the PC start a keyboard can be listed but silent until it is plugged in again: one fresh connection a few seconds later
    window.setTimeout(() => { void reconnectMidi() }, 4000)
    // let go of the keyboards when the app closes, so the next start can use them at once
    window.addEventListener('beforeunload', () => { access?.inputs.forEach((p) => { try { void p.close() } catch { /* already closed */ } }) })
    return access.inputs.size
  })()
  return starting
}

/** closes and opens every MIDI input again, like unplugging and plugging the keyboard (Settings → MIDI, and once shortly after the start) */
export async function reconnectMidi(): Promise<number> {
  await startMidiHardware()
  if (!access) return 0
  const inputs: MIDIInput[] = []
  access.inputs.forEach((p) => inputs.push(p))
  for (const p of inputs) {
    try { await p.close() } catch { /* was not open */ }
    hook(p)
  }
  refreshPorts()
  return inputs.length
}

/** waits for the next control of `device` and links it to `target` (Escape or cancelLearn stops it) */
export function learn(device: string, target: Target): void { useMidiHw.setState({ learning: { device, target }, learned: null }) }
export function cancelLearn(): void { useMidiHw.setState({ learning: null }) }
