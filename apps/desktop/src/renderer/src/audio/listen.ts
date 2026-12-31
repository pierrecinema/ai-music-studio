// The volume at the top right and the meter next to it: for everything the app plays (Studio, Library, Create music,
// Mastering, Stem Splitter, My Voice), not only for the Studio. It is the volume you listen at: it is remembered on this PC and
// is not part of the song. The master fader of the mixer is, an export uses only that one.
import { create } from 'zustand'

const KEY = 'ams-listen-volume'

function stored(): number {
  try {
    const raw = localStorage.getItem(KEY)
    const v = raw === null ? 1 : Number(raw)
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1
  } catch { return 1 }
}

export const useListenVolume = create<{ volume: number; setVolume: (v: number) => void }>((set) => ({
  volume: stored(),
  setVolume: (v) => {
    const volume = Math.max(0, Math.min(1, v))
    try { localStorage.setItem(KEY, String(volume)) } catch { /* only for this session */ }
    set({ volume })
  },
}))

const volume = (): number => useListenVolume.getState().volume

// ── the meter: the peaks of everything that plays, left and right ─────────────

interface Tap { ctx: BaseAudioContext; left: AnalyserNode; right: AnalyserNode; gain: () => number }
const taps = new Set<Tap>()
const scratch = new Float32Array(2048)

function peak(a: AnalyserNode): number {
  a.getFloatTimeDomainData(scratch)
  let m = 0
  for (let i = 0; i < scratch.length; i++) { const v = Math.abs(scratch[i]); if (v > m) m = v }
  return m
}

/** measures what goes through `node` (a mono sound counts for both sides) */
function tap(ctx: BaseAudioContext, node: AudioNode, gain: () => number): { input: AudioNode; remove: () => void } {
  const input = ctx.createGain()
  input.channelCount = 2; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers'
  const split = ctx.createChannelSplitter(2)
  const left = ctx.createAnalyser(), right = ctx.createAnalyser()
  left.fftSize = right.fftSize = scratch.length
  node.connect(input).connect(split)
  split.connect(left, 0); split.connect(right, 1)
  const t: Tap = { ctx, left, right, gain }
  taps.add(t)
  return { input, remove: () => { taps.delete(t); node.disconnect(); input.disconnect(); split.disconnect() } }
}

/** the peaks of the last moment (0 to 1, left and right) of all players together, at the volume they are heard */
export function outputLevels(): [number, number] {
  let l = 0, r = 0
  for (const t of taps) {
    if (t.ctx.state === 'closed') { taps.delete(t); continue }
    if (t.ctx.state !== 'running') continue
    const g = t.gain()
    l = Math.max(l, peak(t.left) * g); r = Math.max(r, peak(t.right) * g)
  }
  return [Math.min(1, l), Math.min(1, r)]
}

// ── players with an AudioContext: their output bus (audio/output.ts) ──────────

/** gives an output bus the volume and measures it; returns the node that has to stay connected to the bus */
export function followVolume(ctx: BaseAudioContext, bus: GainNode): AudioNode {
  bus.gain.value = volume()
  const stop = useListenVolume.subscribe((s) => {
    if (ctx.state === 'closed') { stop(); return }
    bus.gain.setTargetAtTime(s.volume, ctx.currentTime, 0.012)
  })
  return tap(ctx, bus, () => 1).input
}

// ── players with an <audio> element ───────────────────────────────────────────

type Capturing = HTMLMediaElement & { captureStream?: () => MediaStream }
let meterCtx: AudioContext | null = null          // only measures, plays nothing
const following = new WeakSet<HTMLMediaElement>()
const playing = new Set<HTMLMediaElement>()

useListenVolume.subscribe((s) => { for (const el of playing) el.volume = s.volume })

/** an <audio> element plays at the volume of the app and shows on the meter. Its sound takes the same way as before: the meter
 * reads a copy, so without one (an old browser) only the meter stays still. */
export function followElement(el: HTMLMediaElement): void {
  if (following.has(el)) return
  following.add(el)
  el.volume = volume()
  let meter: { track: string; remove: () => void } | null = null
  const on = (): void => {
    if (!el.controls) el.volume = volume()        // a player with its own volume slider keeps what was set there
    playing.add(el)
    try {
      const stream = (el as Capturing).captureStream?.()
      const track = stream?.getAudioTracks()[0]
      if (!track || meter?.track === track.id) return
      meter?.remove()
      if (!meterCtx) {
        meterCtx = new AudioContext()
        void (meterCtx as unknown as { setSinkId?: (id: { type: 'none' }) => Promise<void> }).setSinkId?.({ type: 'none' }).catch(() => undefined)
      }
      void meterCtx.resume()
      meter = { track: track.id, remove: tap(meterCtx, meterCtx.createMediaStreamSource(new MediaStream([track])), () => el.volume).remove }
    } catch { /* no meter for this player */ }
  }
  const off = (): void => {
    playing.delete(el)
    meter?.remove(); meter = null
    if (!playing.size) void meterCtx?.suspend()
  }
  el.addEventListener('playing', on)
  for (const e of ['pause', 'ended', 'emptied']) el.addEventListener(e, off)
  if (!el.paused) on()
}

// ── how the meter is drawn ────────────────────────────────────────────────────

const FLOOR = -48        // dB at the left end of the meter

/** the length of the bar (0 to 1) for a peak: in dB, as the ear hears it */
export function meterLength(p: number): number {
  if (!(p > 0)) return 0
  return Math.max(0, Math.min(1, 1 - (20 * Math.log10(p)) / FLOOR))
}

/** the bar jumps up at once and falls back slowly (a full bar in about 1.2 s) */
export function meterFall(before: number, now: number, seconds: number): number {
  return Math.max(now, before - seconds / 1.2, 0)
}
