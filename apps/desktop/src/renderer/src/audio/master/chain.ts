// The mastering chain: its settings (saved with presets), the Web Audio graph for it (live and offline) and the
// offline render used for the analysis "after" and for the export.
import { crossover, truePeakTaps } from './dsp'
import { loadWorklets } from './worklets'
import { UNIT_CORES, UNIT_TYPES, UNITS, isUnit, unitDefaults, type UnitType } from './units'
import { makeVstInsert, prepareMasterVst, prepareVstOfflineList, pumpOffline, releaseVstOffline, vstDelaySeconds } from '../vst/host'
import type { InsertFx, VstRef } from '../../types'

export type SlotType = 'geq' | 'eq' | 'comp' | 'multiband' | 'stereo' | 'dyneq' | 'saturation' | 'widen' | UnitType | 'vst'

export interface EqParams {
  lowCut: number                                   // Hz, 0 = off
  lowF: number; lowG: number                       // low shelf
  p1F: number; p1G: number; p1Q: number
  p2F: number; p2G: number; p2Q: number
  p3F: number; p3G: number; p3Q: number
  highF: number; highG: number                     // high shelf
  highCut: number                                  // Hz, 0 = off
}
/** The equalizer with faders: bell filters at fixed frequencies, one fader (gain in dB) each. 12 bands, or 34 narrow ones
 *  (about a third of an octave apart). How many there are is the number of gains in `g`. */
export const GEQ_FREQS = [30, 60, 120, 250, 500, 1000, 2000, 3500, 6000, 10000, 14000, 18000]
export const GEQ_FREQS_34 = [20, 25, 30, 37, 46, 57, 70, 86, 105, 130, 160, 200, 250, 300, 375, 460, 570, 700, 865, 1070, 1300, 1600, 2000, 2500,
  3000, 3750, 4600, 5700, 7000, 8600, 10500, 13000, 16000, 20000]
export const GEQ_Q = { 12: 1.6, 34: 4.3 } as const                    // the width at which neighbours meet well
export const geqFreqs = (g: ArrayLike<number>): number[] => (g.length === GEQ_FREQS_34.length ? GEQ_FREQS_34 : GEQ_FREQS)
export interface GeqParams { g: number[]; q: number; outDb: number; was?: { g: number[]; q: number; now: number[] } }   // was: the faders before the number of bands was changed (`now`: what they became)
export const GEQ_RANGE = 12                       // every fader goes from -12 to +12 dB
export interface CompParams { thresholdDb: number; ratio: number; attackMs: number; releaseMs: number; kneeDb: number; makeupDb: number }
export interface BandParams { thresholdDb: number; ratio: number; attackMs: number; releaseMs: number; levelDb: number }
export interface MultibandParams { xo1: number; xo2: number; bands: [BandParams, BandParams, BandParams] }
export interface StereoParams { width: number; monoBelow: number; balance: number }   // width 1 = unchanged; monoBelow 0 = off
export interface DynEqParams { freq: number; q: number; thresholdDb: number; ratio: number; rangeDb: number; attackMs: number; releaseMs: number }
/** the stereo widener (WidenCore in dsp.ts); every method uses only some of the settings */
export interface WidenParams { mode: number; width: number; amount: number; freq: number; airDb: number; delayMs: number; size: number; rate: number; f1: number; f2: number; f3: number; wLow: number; wMid: number; wHigh: number; outDb: number }
export interface SaturationParams { driveDb: number; mix: number; exciteFreq: number; excite: number; outDb: number }

export type Slot =
  | { id: string; type: 'geq'; on: boolean; p: GeqParams }
  | { id: string; type: 'eq'; on: boolean; p: EqParams }
  | { id: string; type: 'comp'; on: boolean; p: CompParams }
  | { id: string; type: 'multiband'; on: boolean; p: MultibandParams }
  | { id: string; type: 'stereo'; on: boolean; p: StereoParams }
  | { id: string; type: 'dyneq'; on: boolean; p: DynEqParams }
  | { id: string; type: 'saturation'; on: boolean; p: SaturationParams }
  | { id: string; type: 'widen'; on: boolean; p: WidenParams }
  | { id: string; type: UnitType; on: boolean; p: Record<string, number> }     // the units of units.ts
  | { id: string; type: 'vst'; on: boolean; p: { vst?: VstRef } }      // one of the user's VST plugins (docs/VST-PLAN.md)

export interface Chain {
  slots: Slot[]
  limiter: { on: boolean; ceilingDb: number; releaseMs: number }
  louderDb: number                                 // gain into the limiter ("Louder")
}

export const SLOT_LABEL: Record<SlotType, string> = {
  geq: 'Equalizer (12 or 34 bands)', eq: 'Equalizer (7 filters)', comp: 'Compressor (glue)', multiband: 'Multiband compressor', stereo: 'Stereo / mono bass',
  dyneq: 'Dynamic EQ', saturation: 'Saturation / exciter', widen: 'Stereo widener',
  ...(Object.fromEntries(UNIT_TYPES.map((t) => [t, UNITS[t].label])) as Record<UnitType, string>), vst: 'VST plugin',
}

// The methods of the stereo widener and the settings each one starts with
const WIDEN: WidenParams = { mode: 0, width: 1.15, amount: 0.4, freq: 120, airDb: 1.5, delayMs: 10, size: 0.5, rate: 0.3, f1: 150, f2: 800, f3: 5000, wLow: 1, wMid: 1.15, wHigh: 1.3, outDb: 0 }
export const WIDEN_START: WidenParams[] = [
  WIDEN,
  { ...WIDEN, mode: 1 },
  { ...WIDEN, mode: 2, width: 1, amount: 0.4, freq: 300, delayMs: 12 },
  { ...WIDEN, mode: 3, width: 1.1, amount: 0.3, size: 0.4, outDb: 1.5 },
  { ...WIDEN, mode: 4, width: 1, amount: 0.25, delayMs: 8, size: 0.3 },
  { ...WIDEN, mode: 5, width: 1.2, amount: 0.45, size: 0.4, rate: 0.3, outDb: 2 },
]

export const WIDEN_METHODS = ['Mid / side', 'Three bands', 'Stereo from mono', 'Phase', 'Room', 'Doubler']
export const WIDEN_NOTES = [
  'For a finished song: everything above the bass gets wider, with air on the sides if you like. Safe in mono.',
  'For a finished song, pads and drum groups: its own width for lows, mids and highs, the bass stays in the middle. Safe in mono.',
  'Makes real stereo from a mono sound (synth lead, electric piano, bass above its low notes). Safe in mono: both sides together are exactly the old sound.',
  'Makes stereo from a mono pad, strings or percussion without an audible delay. Check it in mono: the sound changes a little there.',
  'Puts a mono instrument or a voice into a small room, by its first reflections. Check it in mono: the sound changes a little there.',
  'Doubles guitars, organs and backing vocals with a slowly moving copy on each side. Check it in mono: the sound moves a little there.',
]
export interface WidenKnob { key: keyof WidenParams; label: string; min: number; max: number; step: number; unit?: string; percent?: boolean; log?: boolean; modes: number[] }
/** what can be set, for the Mastering page and for the Studio's effect of the same name */
export const WIDEN_KNOBS: WidenKnob[] = [
  { key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.01, percent: true, modes: [2, 3, 4, 5] },
  { key: 'width', label: 'Width', min: 0, max: 2, step: 0.01, percent: true, modes: [0, 2, 3, 4, 5] },
  { key: 'wLow', label: 'Low width', min: 0, max: 2, step: 0.01, percent: true, modes: [1] },
  { key: 'wMid', label: 'Mid width', min: 0, max: 2, step: 0.01, percent: true, modes: [1] },
  { key: 'wHigh', label: 'High width', min: 0, max: 2, step: 0.01, percent: true, modes: [1] },
  { key: 'freq', label: 'Mono below', min: 20, max: 1000, step: 1, unit: 'Hz', log: true, modes: [0, 2] },
  { key: 'airDb', label: 'Air', min: 0, max: 6, step: 0.5, unit: 'dB', modes: [0] },
  { key: 'f1', label: 'Mono below', min: 40, max: 400, step: 1, unit: 'Hz', log: true, modes: [1] },
  { key: 'f2', label: 'Low / mid', min: 300, max: 3000, step: 10, unit: 'Hz', log: true, modes: [1] },
  { key: 'f3', label: 'Mid / high', min: 2000, max: 12000, step: 50, unit: 'Hz', log: true, modes: [1] },
  { key: 'delayMs', label: 'Delay', min: 1, max: 20, step: 0.5, unit: 'ms', modes: [2, 4] },
  { key: 'size', label: 'Spread', min: 0, max: 1, step: 0.01, percent: true, modes: [3] },
  { key: 'size', label: 'Room size', min: 0, max: 1, step: 0.01, percent: true, modes: [4] },
  { key: 'size', label: 'Depth', min: 0, max: 1, step: 0.01, percent: true, modes: [5] },
  { key: 'rate', label: 'Speed', min: 0.05, max: 2, step: 0.05, unit: 'Hz', modes: [5] },
  { key: 'outDb', label: 'Output', min: -12, max: 6, step: 0.5, unit: 'dB', modes: [0, 1, 2, 3, 4, 5] },
]

export function slotDefaults(type: SlotType, id: string): Slot {
  switch (type) {
    case 'geq': return { id, type, on: true, p: { g: GEQ_FREQS.map(() => 0), q: 1.6, outDb: 0 } }
    case 'eq': return { id, type, on: true, p: { lowCut: 0, lowF: 100, lowG: 0, p1F: 250, p1G: 0, p1Q: 1, p2F: 1000, p2G: 0, p2Q: 1, p3F: 4000, p3G: 0, p3Q: 1, highF: 10000, highG: 0, highCut: 0 } }
    case 'comp': return { id, type, on: true, p: { thresholdDb: -18, ratio: 2, attackMs: 30, releaseMs: 200, kneeDb: 6, makeupDb: 0 } }
    case 'multiband': {
      const band = (): BandParams => ({ thresholdDb: -20, ratio: 2, attackMs: 20, releaseMs: 150, levelDb: 0 })
      return { id, type, on: true, p: { xo1: 150, xo2: 3000, bands: [band(), band(), band()] } }
    }
    case 'stereo': return { id, type, on: true, p: { width: 1, monoBelow: 120, balance: 0 } }
    case 'dyneq': return { id, type, on: true, p: { freq: 3500, q: 1.5, thresholdDb: -24, ratio: 3, rangeDb: 6, attackMs: 5, releaseMs: 120 } }
    case 'saturation': return { id, type, on: true, p: { driveDb: 6, mix: 0.3, exciteFreq: 6000, excite: 0, outDb: 0 } }
    case 'widen': return { id, type, on: true, p: { ...WIDEN_START[0] } }
    case 'vst': return { id, type, on: true, p: {} }
    default: return { id, type, on: true, p: unitDefaults(type) }
  }
}

export function defaultChain(): Chain {
  return {
    slots: ([['gate', 'gt1'], ['leveler', 'lv1'], ['geq', 'eq1'], ['tilt', 'tl1'], ['comp', 'comp1'], ['multiband', 'mb1'], ['bands8', 'b81'], ['transient', 'tr1'], ['stereo', 'st1'], ['widen', 'wd1'], ['clip', 'cl1']] as Array<[SlotType, string]>)
      .map(([t, id]) => ({ ...slotDefaults(t, id), on: t === 'geq' || t === 'comp' || t === 'stereo' })) as Slot[],
    limiter: { on: true, ceilingDb: -1, releaseMs: 120 },
    louderDb: 0,
  }
}

/** Loudness targets: the integrated loudness and the true-peak ceiling each destination asks for. */
export const TARGETS = [
  { id: 'streaming', label: 'Streaming (−14 LUFS)', lufs: -14, ceiling: -1 },
  { id: 'apple', label: 'Apple Music (−16 LUFS)', lufs: -16, ceiling: -1 },
  { id: 'loud', label: 'Loud / club (−9 LUFS)', lufs: -9, ceiling: -0.3 },
  { id: 'broadcast', label: 'Broadcast EBU R128 (−23 LUFS)', lufs: -23, ceiling: -1 },
  { id: 'podcast', label: 'Podcast (−16 LUFS)', lufs: -16, ceiling: -1 },
] as const

// ── graph ───────────────────────────────────────────────────────────────────────────────────────────────────────

const xoCoeffs = (sr: number, f1: number, f2: number): number[][][] =>
  [crossover(sr, f1), crossover(sr, Math.max(f2, f1 * 1.5))].map((x) => [x.low, x.high])

const sideHp = (sr: number, f: number): number[] | null => (f > 0 ? crossover(sr, f).high : null)

export interface Reductions { limiter: number; comp: number; bands: number[]; dyneq: number; units: Record<string, number[]> }      // units: by slot id, dB

export interface ChainNodes {
  input: AudioNode
  output: AudioNode
  latency: number                                   // seconds of delay through the chain (the limiter's look-ahead)
  update: (chain: Chain) => void                    // new settings without rebuilding (same slots in the same order)
  onReduction?: (r: Reductions) => void
  dispose: () => void
}

/** samples a unit delays the sound by */
export const unitLatency = (t: UnitType, sr: number): number => { const c = new UNIT_CORES[t]({ sr }); return c.latency ? c.latency() : 0 }

/** Builds the chain in a context; `update` changes settings live. Rebuild when slots are added, removed or moved. */
export async function buildChain(ctx: BaseAudioContext, chain: Chain, at = 0): Promise<ChainNodes> {
  await loadWorklets(ctx)
  // VST plugins: loaded in the plugin host first (live playback; the offline render prepares its own copies)
  const vstSlots = chain.slots.filter((x): x is Extract<Slot, { type: 'vst' }> => x.type === 'vst' && !!x.p.vst)
  if (ctx instanceof AudioContext) await prepareMasterVst(vstSlots.map((x) => ({ id: x.id, vst: x.p.vst })), ctx.sampleRate).catch(() => {})
  let extraLatency = 0                              // VST plugins and units that look ahead, seconds
  const sr = ctx.sampleRate
  const input = ctx.createGain()
  const nodes: AudioNode[] = [input]
  const updaters: Array<(c: Chain) => void> = []
  const disposers: Array<() => void> = []
  const fx = (kind: string, extra: Record<string, unknown>): AudioWorkletNode =>
    new AudioWorkletNode(ctx, 'ams-fx', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { kind, ...extra } })
  const red: Reductions = { limiter: 1, comp: 0, bands: [0, 0, 0], dyneq: 0, units: {} }
  const result: ChainNodes = { input, output: input, latency: 0, update: () => {}, dispose: () => {} }

  let last: AudioNode = input
  const add = (n: AudioNode): void => { last.connect(n); last = n; nodes.push(n) }

  chain.slots.forEach((slot, idx) => {
    const find = (c: Chain): Slot | undefined => c.slots[idx]?.id === slot.id ? c.slots[idx] : c.slots.find((s) => s.id === slot.id)
    // each slot: a bypass switch (dry and wet gain)
    const inG = ctx.createGain(), wet = ctx.createGain(), dry = ctx.createGain(), sum = ctx.createGain()
    last.connect(inG); nodes.push(inG, wet, dry, sum)
    inG.connect(dry); dry.connect(sum)
    // live updates glide to the new value (a jump of a gain or filter setting clicks); the first values are set at once
    const glide = (prm: AudioParam, v: number, live: boolean): void => { if (live) prm.setTargetAtTime(v, ctx.currentTime, 0.012); else prm.value = v }
    const setOn = (on: boolean, live = false): void => { glide(wet.gain, on ? 1 : 0, live); glide(dry.gain, on ? 0 : 1, live) }
    setOn(slot.on)
    let head: AudioNode = inG, tail: AudioNode = inG
    if (slot.type === 'geq') {
      const freqs = geqFreqs(slot.p.g)
      const f = freqs.map(() => { const b = ctx.createBiquadFilter(); b.type = 'peaking'; nodes.push(b); return b })
      const outG = ctx.createGain(); nodes.push(outG)
      for (let i = 0; i < f.length - 1; i++) f[i].connect(f[i + 1])
      f[f.length - 1].connect(outG)
      head = f[0]; tail = outG
      const set = (p: GeqParams, live = false): void => {
        f.forEach((b, i) => { glide(b.frequency, freqs[i], live); glide(b.Q, p.q, live); glide(b.gain, Math.max(-GEQ_RANGE, Math.min(GEQ_RANGE, p.g[i] ?? 0)), live) })
        glide(outG.gain, Math.pow(10, (p.outDb ?? 0) / 20), live)
      }
      set(slot.p)
      updaters.push((c) => { const s = find(c); if (s?.type === 'geq') { set(s.p, true); setOn(s.on, true) } })
    } else if (slot.type === 'eq') {
      const mk = (type: BiquadFilterType): BiquadFilterNode => { const b = ctx.createBiquadFilter(); b.type = type; nodes.push(b); return b }
      const f = [mk('highpass'), mk('lowshelf'), mk('peaking'), mk('peaking'), mk('peaking'), mk('highshelf'), mk('lowpass')]
      for (let i = 0; i < f.length - 1; i++) f[i].connect(f[i + 1])
      head = f[0]; tail = f[f.length - 1]
      const set = (p: EqParams, live = false): void => {
        const g = (prm: AudioParam, v: number): void => glide(prm, v, live)
        g(f[0].frequency, p.lowCut > 0 ? p.lowCut : 1); g(f[0].Q, 0.7071)
        g(f[1].frequency, p.lowF); g(f[1].gain, p.lowG)
        g(f[2].frequency, p.p1F); g(f[2].gain, p.p1G); g(f[2].Q, p.p1Q)
        g(f[3].frequency, p.p2F); g(f[3].gain, p.p2G); g(f[3].Q, p.p2Q)
        g(f[4].frequency, p.p3F); g(f[4].gain, p.p3G); g(f[4].Q, p.p3Q)
        g(f[5].frequency, p.highF); g(f[5].gain, p.highG)
        g(f[6].frequency, p.highCut > 0 ? p.highCut : sr / 2 - 1); g(f[6].Q, 0.7071)
      }
      set(slot.p)
      updaters.push((c) => { const s = find(c); if (s?.type === 'eq') { set(s.p, true); setOn(s.on, true) } })
      ;(result as ChainNodes & { eqNodes?: BiquadFilterNode[] }).eqNodes = f
    } else if (slot.type === 'comp') {
      const n = fx('comp', { params: slot.p })
      n.port.onmessage = (e) => { if (e.data.reduction !== undefined) { red.comp = e.data.reduction; result.onReduction?.(red) } }
      nodes.push(n); head = tail = n
      updaters.push((c) => { const s = find(c); if (s?.type === 'comp') { n.port.postMessage(s.p); setOn(s.on, true) } })
    } else if (slot.type === 'multiband') {
      const p = slot.p
      const n = fx('multiband', { xo: xoCoeffs(sr, p.xo1, p.xo2), params: { bands: p.bands } })
      n.port.onmessage = (e) => { if (e.data.reductions) { red.bands = e.data.reductions; result.onReduction?.(red) } }
      nodes.push(n); head = tail = n
      updaters.push((c) => { const s = find(c); if (s?.type === 'multiband') { n.port.postMessage({ xo: xoCoeffs(sr, s.p.xo1, s.p.xo2), bands: s.p.bands }); setOn(s.on, true) } })
    } else if (slot.type === 'stereo') {
      const n = fx('stereo', { hp: sideHp(sr, slot.p.monoBelow), params: slot.p })
      nodes.push(n); head = tail = n
      updaters.push((c) => { const s = find(c); if (s?.type === 'stereo') { n.port.postMessage({ ...s.p, hp: sideHp(sr, s.p.monoBelow) }); setOn(s.on, true) } })
    } else if (slot.type === 'widen') {
      const n = fx('widen', { params: slot.p, at })
      nodes.push(n); head = tail = n
      updaters.push((c) => { const s = find(c); if (s?.type === 'widen') { n.port.postMessage(s.p); setOn(s.on, true) } })
    } else if (slot.type === 'vst') {
      // the plugin keeps its delay when it is switched off (the chain stays in time): the switch goes to the plugin
      if (slot.p.vst) {
        const fx: InsertFx = { id: slot.id, type: 'vst', on: slot.on, p: {}, vst: slot.p.vst }
        const ins = makeVstInsert(ctx, fx)
        nodes.push(ins.input)
        disposers.push(ins.dispose)
        head = ins.input; tail = ins.output
        extraLatency += vstDelaySeconds(ctx, fx)
        const node = ins.input as AudioWorkletNode
        wet.gain.value = 1; dry.gain.value = 0
        updaters.push((c) => { const s = find(c); if (s?.type === 'vst') { node.port.postMessage({ on: s.on }); wet.gain.value = 1; dry.gain.value = 0 } })
      }
    } else if (slot.type === 'dyneq' || slot.type === 'saturation') {
      const n = fx(slot.type, { params: slot.p })
      if (slot.type === 'dyneq') n.port.onmessage = (e) => { if (e.data.reduction !== undefined) { red.dyneq = e.data.reduction; result.onReduction?.(red) } }
      nodes.push(n); head = tail = n
      const kind = slot.type
      updaters.push((c) => { const s = find(c); if (s?.type === kind) { n.port.postMessage(s.p); setOn(s.on, true) } })
    } else if (isUnit(slot.type)) {
      const n = fx(slot.type, { params: slot.p, on: slot.on })
      if (UNITS[slot.type].meter) n.port.onmessage = (e) => { if (e.data.reduction !== undefined) { red.units[slot.id] = e.data.reductions ?? [e.data.reduction]; result.onReduction?.(red) } }
      nodes.push(n); head = tail = n
      const kind = slot.type
      if (slot.on) extraLatency += unitLatency(kind, sr) / sr
      updaters.push((c) => { const s = find(c); if (s?.type === kind) { n.port.postMessage({ ...s.p, on: s.on }); setOn(s.on, true) } })
    }
    if (head !== inG) inG.connect(head)
    tail.connect(wet); wet.connect(sum)
    last = sum
  })

  // limiter (always last): "Louder" is its input gain; when it is off, the gain is applied without limiting
  const lim = fx('limiter', { tp: truePeakTaps(), lookaheadMs: 5, params: { gainDb: chain.louderDb, ceilingDb: chain.limiter.ceilingDb, releaseMs: chain.limiter.releaseMs } })
  const latSamples = 6 + Math.max(1, Math.round(sr * 5 / 1000))
  const bypass = ctx.createDelay(1); bypass.delayTime.value = latSamples / sr
  const bypassGain = ctx.createGain()
  const limWet = ctx.createGain(), limDry = ctx.createGain(), out = ctx.createGain()
  nodes.push(lim, bypass, bypassGain, limWet, limDry, out)
  last.connect(lim); lim.connect(limWet); limWet.connect(out)
  last.connect(bypassGain); bypassGain.connect(bypass); bypass.connect(limDry); limDry.connect(out)
  lim.port.onmessage = (e) => { if (e.data.reduction !== undefined) { red.limiter = e.data.reduction; result.onReduction?.(red) } }
  const setLim = (c: Chain, live = false): void => {
    const g = (prm: AudioParam, v: number): void => { if (live) prm.setTargetAtTime(v, ctx.currentTime, 0.012); else prm.value = v }
    g(limWet.gain, c.limiter.on ? 1 : 0); g(limDry.gain, c.limiter.on ? 0 : 1)
    g(bypassGain.gain, Math.pow(10, c.louderDb / 20))
    lim.port.postMessage({ gainDb: c.louderDb, ceilingDb: c.limiter.ceilingDb, releaseMs: c.limiter.releaseMs })
  }
  setLim(chain)
  updaters.push((c) => setLim(c, true))

  result.output = out
  result.latency = latSamples / sr + extraLatency
  result.update = (c) => { for (const u of updaters) u(c) }
  result.dispose = () => { for (const d of disposers) d(); for (const n of nodes) { try { n.disconnect() } catch { /* already */ } } }
  return result
}

/** The order and kinds of slots: when this changes the graph must be rebuilt. */
export const chainShape = (c: Chain): string => c.slots.map((s) => `${s.type}:${s.id}${s.type === 'geq' ? `:${geqFreqs(s.p.g).length}` : ''}`).join('|')

/** Renders a buffer through the chain (offline, same code as live). Returns the processed audio, aligned. */
export async function renderChain(buf: AudioBuffer, chain: Chain, onProgress?: (fraction: number) => void, at = 0): Promise<AudioBuffer> {
  const sr = buf.sampleRate
  // VST plugins: copies with the current settings for this render (and a longer tail for their delay)
  const vstList = chain.slots.filter((x): x is Extract<Slot, { type: 'vst' }> => x.type === 'vst' && !!x.p.vst).map((x) => ({ id: x.id, vst: x.p.vst! }))
  const extra = Math.ceil(sr * 0.05) + (vstList.length ? Math.ceil(sr * 0.5) : 0)
  const ctx = new OfflineAudioContext(2, buf.length + extra, sr)
  const vst = await prepareVstOfflineList(ctx, vstList)
  const nodes = await buildChain(ctx, chain, at)
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.connect(nodes.input)
  nodes.output.connect(ctx.destination)
  src.start()
  if (vst) pumpOffline(ctx, (buf.length + extra) / sr, onProgress)
  // The offline render steps through the song on the interface thread, so a whole song holds that thread for its
  // whole length - measured at about 12.5 s for five minutes, with the window standing still and the processor
  // idle otherwise. Suspending every second of rendered audio hands the thread back in between, so the window
  // keeps drawing and the render carries on right after; the cost of the extra suspensions is negligible.
  const seconds = (buf.length + extra) / sr
  for (let t = 1; t < seconds - 1e-3; t += 1) void ctx.suspend(t).then(() => { void ctx.resume() })
  let rendered: AudioBuffer
  try { rendered = await ctx.startRendering() } finally { if (vst) await releaseVstOffline(ctx) }
  // remove the look-ahead delay so the result lines up with the original
  const lat = Math.round(nodes.latency * sr)
  const out = new AudioBuffer({ numberOfChannels: 2, length: buf.length, sampleRate: sr })
  for (let c = 0; c < 2; c++) out.copyToChannel(rendered.getChannelData(c).subarray(lat, lat + buf.length), c)
  return out
}
