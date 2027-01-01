// The effects of return tracks (Ableton "Return tracks", Cubase "FX channels"): a reverb and a tempo delay.
import type { InsertFx, InsertType, ReturnTrack } from '../types'
import { UNIT_TYPES, UNITS, isUnit, type UnitType } from './master/units'
import { unitLatency, WIDEN_KNOBS, WIDEN_METHODS, WIDEN_START } from './master/chain'
import { crossover, truePeakTaps } from './master/dsp'
import { makeVstInsert } from './vst/host'

const irCache = new Map<string, AudioBuffer>()

// a smooth, decaying stereo noise tail: a simple, natural sounding hall without impulse-response files
function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const key = `${ctx.sampleRate}|${seconds.toFixed(2)}`
  const have = irCache.get(key)
  if (have && have.sampleRate === ctx.sampleRate) return have
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds))
  const buf = ctx.createBuffer(2, len, ctx.sampleRate)
  let seed = 1234567
  const rnd = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1 }
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    let lp = 0
    for (let i = 0; i < len; i++) {
      const t = i / len
      lp = lp * 0.6 + rnd() * 0.4                     // a little darker than white noise
      d[i] = lp * Math.pow(1 - t, 3.2) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1)
    }
  }
  if (irCache.size > 12) irCache.delete(irCache.keys().next().value!)       // a knob that is turned tries many lengths
  irCache.set(key, buf)
  return buf
}

// input -> effect -> output (the effect is 100 % wet: the dry sound stays on the track itself)
export function makeEffect(ctx: BaseAudioContext, r: ReturnTrack, secPerBeat: number): { input: AudioNode; output: AudioNode; knobs: Knobs; live?: (key: string, v: number) => void } {
  const input = ctx.createGain()
  const output = ctx.createGain()
  const knobs: Knobs = {}
  let live: ((key: string, v: number) => void) | undefined
  if (r.effect === 'delay') {
    const delay = ctx.createDelay(4)
    delay.delayTime.value = Math.min(3.9, Math.max(0.01, (r.delayBeats ?? 0.75) * secPerBeat))
    const fb = ctx.createGain()
    fb.gain.value = Math.min(0.9, Math.max(0, r.feedback ?? 0.4))
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 5000                      // each repeat a little darker, like a tape delay
    input.connect(delay)
    delay.connect(tone).connect(fb).connect(delay)
    tone.connect(output)
    knobs.beats = [[delay.delayTime, (v) => Math.min(3.9, Math.max(0.01, v * secPerBeat))]]
    knobs.feedback = [[fb.gain, (v) => Math.min(0.9, Math.max(0, v))]]
  } else {
    const hall = (seconds: number): { conv: ConvolverNode; level: GainNode } => {
      const conv = ctx.createConvolver(), level = ctx.createGain()
      conv.buffer = impulse(ctx, Math.min(8, Math.max(0.3, seconds)))
      conv.connect(level).connect(output)
      return { conv, level }
    }
    let now = hall(r.decay ?? 2.2)
    const pre = ctx.createDelay(0.2)
    pre.delayTime.value = 0.02                        // pre-delay keeps the dry sound clear
    input.connect(pre).connect(now.conv)
    // another length is another hall: the new one fades in while the old one fades out, at most every 80 ms
    let wanted = 0, timer = 0
    live = (key, v) => {
      if (key !== 'decay') return
      wanted = v
      if (timer) return
      timer = window.setTimeout(() => {
        timer = 0
        const old = now, t = ctx.currentTime
        now = hall(wanted)
        now.level.gain.value = 0; now.level.gain.setTargetAtTime(1, t, 0.02); pre.connect(now.conv)
        old.level.gain.setTargetAtTime(0, t, 0.03)
        window.setTimeout(() => { try { pre.disconnect(old.conv); old.level.disconnect() } catch { /* gone */ } }, 300)
      }, 80)
    }
  }
  return { input, output, knobs, live }
}

export const RETURN_DEFAULTS: Record<ReturnTrack['effect'], Partial<ReturnTrack>> = {
  reverb: { decay: 2.2 },
  delay: { delayBeats: 0.75, feedback: 0.4 },
}

// ── effects in a track (inserts) ─────────────────────────────────────────────

export interface ParamDef { key: string; label: string; min: number; max: number; step: number; def: number; unit?: string; modes?: number[] }   // modes: only for these methods (stereo widener)

// what each insert can set; the Studio's effects lane shows these as sliders
export const INSERT_PARAMS: Record<InsertType, ParamDef[]> = {
  eq: [
    { key: 'low', label: 'Low', min: -15, max: 15, step: 0.5, def: 0, unit: 'dB' },
    { key: 'mid', label: 'Mid', min: -15, max: 15, step: 0.5, def: 0, unit: 'dB' },
    { key: 'high', label: 'High', min: -15, max: 15, step: 0.5, def: 0, unit: 'dB' },
  ],
  compressor: [
    { key: 'threshold', label: 'Threshold', min: -60, max: 0, step: 1, def: -18, unit: 'dB' },
    { key: 'ratio', label: 'Ratio', min: 1, max: 20, step: 0.5, def: 4, unit: ':1' },
    { key: 'attack', label: 'Attack', min: 1, max: 200, step: 1, def: 10, unit: 'ms' },
    { key: 'release', label: 'Release', min: 20, max: 1000, step: 10, def: 200, unit: 'ms' },
    { key: 'makeup', label: 'Gain', min: 0, max: 24, step: 0.5, def: 0, unit: 'dB' },
  ],
  delay: [
    { key: 'beats', label: 'Time', min: 0.125, max: 2, step: 0.125, def: 0.75, unit: 'beats' },
    { key: 'feedback', label: 'Feedback', min: 0, max: 0.9, step: 0.01, def: 0.35 },
    { key: 'mix', label: 'Mix', min: 0, max: 1, step: 0.01, def: 0.25 },
  ],
  reverb: [
    { key: 'decay', label: 'Decay', min: 0.3, max: 8, step: 0.1, def: 2, unit: 's' },
    { key: 'mix', label: 'Mix', min: 0, max: 1, step: 0.01, def: 0.25 },
  ],
  // the Mastering page's processors, also on Studio tracks and the master (AudioWorklets, same code)
  limiter: [
    { key: 'gainDb', label: 'Louder', min: -12, max: 24, step: 0.1, def: 0, unit: 'dB' },
    { key: 'ceilingDb', label: 'Ceiling', min: -3, max: 0, step: 0.1, def: -1, unit: 'dBTP' },
    { key: 'releaseMs', label: 'Release', min: 10, max: 500, step: 5, def: 120, unit: 'ms' },
  ],
  saturation: [
    { key: 'driveDb', label: 'Drive', min: 0, max: 24, step: 0.5, def: 6, unit: 'dB' },
    { key: 'mix', label: 'Mix', min: 0, max: 1, step: 0.01, def: 0.3 },
    { key: 'excite', label: 'Exciter', min: 0, max: 1, step: 0.01, def: 0 },
    { key: 'exciteFreq', label: 'Exciter from', min: 1000, max: 16000, step: 100, def: 6000, unit: 'Hz' },
    { key: 'outDb', label: 'Output', min: -12, max: 6, step: 0.5, def: 0, unit: 'dB' },
  ],
  stereo: [
    { key: 'width', label: 'Width', min: 0, max: 2, step: 0.01, def: 1 },
    { key: 'monoBelow', label: 'Mono below', min: 0, max: 300, step: 5, def: 0, unit: 'Hz' },
    { key: 'balance', label: 'Balance', min: -1, max: 1, step: 0.01, def: 0 },
  ],
  widen: [
    { key: 'mode', label: `Method (${WIDEN_METHODS.map((n, i) => `${i} ${n}`).join(', ')})`, min: 0, max: WIDEN_METHODS.length - 1, step: 1, def: 0 },
    ...WIDEN_KNOBS.map((k) => ({ key: k.key, label: k.label, min: k.min, max: k.max, step: k.step, def: WIDEN_START[0][k.key], unit: k.unit, modes: k.modes })),
  ],
  dyneq: [
    { key: 'freq', label: 'Frequency', min: 30, max: 16000, step: 10, def: 3500, unit: 'Hz' },
    { key: 'thresholdDb', label: 'Threshold', min: -50, max: 0, step: 0.5, def: -24, unit: 'dB' },
    { key: 'rangeDb', label: 'Max. cut', min: 0, max: 18, step: 0.5, def: 6, unit: 'dB' },
    { key: 'q', label: 'Width (Q)', min: 0.3, max: 8, step: 0.1, def: 1.5 },
  ],
  filter: [
    { key: 'mode', label: 'High-pass', min: 0, max: 1, step: 1, def: 0 },
    { key: 'freq', label: 'Frequency', min: 20, max: 20000, step: 10, def: 8000, unit: 'Hz' },
    { key: 'q', label: 'Resonance', min: 0.1, max: 12, step: 0.1, def: 0.7 },
  ],
  ...(Object.fromEntries(UNIT_TYPES.map((t) => [t, UNITS[t].knobs])) as Record<UnitType, ParamDef[]>),
  vst: [],                                          // a plugin has its own window instead
}

export const INSERT_LABEL: Record<InsertType, string> = {
  eq: 'EQ', compressor: 'Compressor', delay: 'Delay', reverb: 'Reverb', filter: 'Filter',
  limiter: 'Limiter (true peak)', saturation: 'Saturation / exciter', stereo: 'Stereo / mono bass', widen: 'Stereo widener', dyneq: 'Dynamic EQ',
  ...(Object.fromEntries(UNIT_TYPES.map((t) => [t, UNITS[t].label])) as Record<UnitType, string>),
  vst: 'VST plugin',
}

/** the settings to show for an effect: the stereo widener has some of them only for some of its methods */
export const shownParams = (fx: InsertFx): ParamDef[] =>
  (fx.type === 'widen' ? INSERT_PARAMS.widen.filter((d) => d.modes?.includes(Math.round(fx.p.mode ?? 0))) : INSERT_PARAMS[fx.type])

export function insertDefaults(type: InsertType): Record<string, number> {
  return Object.fromEntries(INSERT_PARAMS[type].map((d) => [d.key, d.def]))
}

const dbToGain = (db: number): number => Math.pow(10, db / 20)

// settings that cannot follow a lane: a method or a switch, and those that need a new filter or hall
const NOT_A_LANE = new Set(['filter.mode', 'widen.mode', 'stereo.monoBelow', 'reverb.decay'])
/** the settings of built-in effects that automation lanes can move */
export const AUTOMATABLE: Partial<Record<InsertType, string[]>> = Object.fromEntries((Object.keys(INSERT_PARAMS) as InsertType[]).filter((t) => t !== 'vst')
  .map((t) => [t, INSERT_PARAMS[t].map((d) => d.key).filter((k) => !NOT_A_LANE.has(`${t}.${k}`))]))
/** a lane value 0..1 as the setting's own value (frequencies on a log scale) and back */
export function fromUnit(type: InsertType, key: string, v: number): number {
  const d = INSERT_PARAMS[type].find((x) => x.key === key)
  if (!d) return v
  if (key === 'freq' && d.min > 0) return d.min * Math.pow(d.max / d.min, v)
  return d.min + v * (d.max - d.min)
}
export function toUnit(type: InsertType, key: string, value: number): number {
  const d = INSERT_PARAMS[type].find((x) => x.key === key)
  if (!d) return value
  if (key === 'freq' && d.min > 0) return Math.log(value / d.min) / Math.log(d.max / d.min)
  return (value - d.min) / (d.max - d.min)
}

/** where a setting acts: the AudioParams it moves, and its value there */
type Knobs = Record<string, Array<[AudioParam, (v: number) => number]>>
const same = (v: number): number => v

/** a setting moved by hand (heard at once), or a whole lane of it: [context time, 0xF4, key, value 0..1] */
const moving = (ctx: BaseAudioContext, type: InsertType, knobs: Knobs, other?: (key: string, v: number) => void): Pick<Insert, 'live' | 'automate'> => ({
  live: (key, v) => {
    const t = ctx.currentTime
    for (const [prm, f] of knobs[key] ?? []) { prm.cancelScheduledValues(t); prm.setTargetAtTime(f(v), t, key === 'mode' ? 0.0001 : key === 'beats' ? 0.05 : 0.012) }
    other?.(key, v)
  },
  automate: (events) => {
    for (const key of new Set(events.map((e) => String(e[2])))) for (const [prm] of knobs[key] ?? []) prm.cancelScheduledValues(ctx.currentTime)
    for (const [t, , key, v] of events) for (const [prm, f] of knobs[String(key)] ?? []) prm.setValueAtTime(f(fromUnit(type, String(key), v)), Math.max(0, t))
  },
})

export interface Insert {
  input: AudioNode
  output: AudioNode
  dispose?: () => void
  automate?: (events: Array<[number, number, number | string, number]>) => void
  hold?: (params: number[]) => void
  setWet?: (v: number) => void                     // the amount of the effect, live
  live?: (key: string, v: number) => void          // one setting of a built-in effect, heard at once
}

/** delay, reverb and saturation bring their own Mix setting; all others are mixed with the dry sound around them */
export const hasOwnMix = (type: InsertType): boolean => INSERT_PARAMS[type].some((d) => d.key === 'mix')

/** how much of the effect is heard (0..1), whatever kind of effect it is */
export const amountOf = (fx: InsertFx): number => Math.max(0, Math.min(1, hasOwnMix(fx.type) ? fx.p.mix ?? INSERT_PARAMS[fx.type].find((d) => d.key === 'mix')!.def : fx.wet ?? 1))
export const withAmount = (fx: InsertFx, v: number): Partial<InsertFx> => {
  const x = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100
  return hasOwnMix(fx.type) ? { p: { ...fx.p, mix: x } } : { wet: x }
}

/** samples an effect delays the sound by (its look-ahead): the dry sound waits as long, or the mix sounds hollow */
export function insertDelaySamples(type: InsertType, sampleRate: number): number {
  if (type === 'compressor') return Math.floor(0.006 * sampleRate)      // the browser's compressor looks 6 ms ahead
  if (type === 'limiter') return 6 + Math.max(1, Math.round(sampleRate * 5 / 1000))      // LimiterCore.latency()
  if (isUnit(type)) return unitLatency(type, sampleRate)
  return 0
}

/** One insert: input -> effect -> output, mixed with the sound before it (`wet`). A plugin mixes in its worklet. */
export function makeInsert(ctx: BaseAudioContext, fx: InsertFx, secPerBeat: number): Insert {
  const ins = buildInsert(ctx, fx, secPerBeat)
  if (fx.type === 'vst' || !fx.on || hasOwnMix(fx.type)) return ins
  const input = ctx.createGain(), output = ctx.createGain(), wet = ctx.createGain(), dry = ctx.createGain()
  const w = amountOf(fx)
  wet.gain.value = w; dry.gain.value = 1 - w
  input.connect(ins.input); ins.output.connect(wet).connect(output)
  const late = insertDelaySamples(fx.type, ctx.sampleRate)
  if (late > 0) {
    const wait = ctx.createDelay(1); wait.delayTime.value = late / ctx.sampleRate
    input.connect(wait).connect(dry).connect(output)
  } else input.connect(dry).connect(output)
  return { ...ins, input, output, setWet: (v) => {
    wet.gain.setTargetAtTime(v, ctx.currentTime, 0.012); dry.gain.setTargetAtTime(1 - v, ctx.currentTime, 0.012)
  } }
}

// the effect itself. Delay and reverb mix their wet sound with the dry one (Mix).
function buildInsert(ctx: BaseAudioContext, fx: InsertFx, secPerBeat: number): Insert {
  // a VST plugin: through the plugin host; switched off it still keeps its delay, so the track stays in time
  if (fx.type === 'vst') {
    try { return makeVstInsert(ctx, fx) } catch { const g = ctx.createGain(); return { input: g, output: g } }
  }
  const p = { ...insertDefaults(fx.type), ...fx.p }
  const input = ctx.createGain()
  const output = ctx.createGain()
  if (!fx.on) { input.connect(output); return { input, output } }
  if (fx.type === 'eq') {
    const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 120; lo.gain.value = p.low
    const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1000; mid.Q.value = 0.8; mid.gain.value = p.mid
    const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 8000; hi.gain.value = p.high
    input.connect(lo).connect(mid).connect(hi).connect(output)
    return { input, output, ...moving(ctx, 'eq', { low: [[lo.gain, same]], mid: [[mid.gain, same]], high: [[hi.gain, same]] }) }
  } else if (fx.type === 'compressor') {
    const c = ctx.createDynamicsCompressor()
    c.threshold.value = p.threshold; c.ratio.value = p.ratio; c.knee.value = 6
    c.attack.value = p.attack / 1000; c.release.value = p.release / 1000
    const makeup = ctx.createGain(); makeup.gain.value = dbToGain(p.makeup)
    input.connect(c).connect(makeup).connect(output)
    const ms = (v: number): number => v / 1000
    return { input, output, ...moving(ctx, 'compressor', { threshold: [[c.threshold, same]], ratio: [[c.ratio, same]], attack: [[c.attack, ms]], release: [[c.release, ms]], makeup: [[makeup.gain, dbToGain]] }) }
  } else if (fx.type === 'limiter' || fx.type === 'saturation' || fx.type === 'stereo' || fx.type === 'widen' || fx.type === 'dyneq' || isUnit(fx.type)) {
    // AudioWorklet processors of the Mastering page; loadWorklets(ctx) runs before the project is scheduled
    try {
      const params = fx.type === 'stereo' ? { width: p.width, balance: p.balance } : p
      const keys = INSERT_PARAMS[fx.type].map((d) => d.key).filter((k) => k !== 'monoBelow').slice(0, 16)
      const extra: Record<string, unknown> = fx.type === 'limiter' ? { tp: truePeakTaps(), lookaheadMs: 5 } : {}
      if (fx.type === 'stereo') extra.hp = p.monoBelow > 0 ? crossover(ctx.sampleRate, p.monoBelow).high : null
      const node = new AudioWorkletNode(ctx, 'ams-fx', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit',
        processorOptions: { kind: fx.type, params, knobs: keys, ...extra } })
      input.connect(node).connect(output)
      const knobs: Knobs = {}
      keys.forEach((k, i) => { const prm = node.parameters.get(`p${i}`)!; prm.value = p[k]; knobs[k] = [[prm, same]] })
      return { input, output, ...moving(ctx, fx.type, knobs, (k, v) => { if (k === 'monoBelow') node.port.postMessage({ hp: v > 0 ? crossover(ctx.sampleRate, v).high : null }) }) }
    } catch {
      input.connect(output)                            // worklets not loaded (should not happen): pass the sound through
    }
  } else if (fx.type === 'filter') {
    const f = ctx.createBiquadFilter()
    f.type = p.mode >= 0.5 ? 'highpass' : 'lowpass'; f.frequency.value = p.freq; f.Q.value = p.q
    input.connect(f).connect(output)
    return { input, output, ...moving(ctx, 'filter', { freq: [[f.frequency, same]], q: [[f.Q, same]] }, (k, v) => { if (k === 'mode') f.type = v >= 0.5 ? 'highpass' : 'lowpass' }) }
  } else {
    const dry = ctx.createGain(); dry.gain.value = 1 - p.mix * 0.5
    const wet = ctx.createGain(); wet.gain.value = p.mix
    input.connect(dry).connect(output)
    const send = makeEffect(ctx, fx.type === 'delay'
      ? { id: fx.id, name: '', effect: 'delay', volume: 1, muted: false, pan: 0, delayBeats: p.beats, feedback: p.feedback }
      : { id: fx.id, name: '', effect: 'reverb', volume: 1, muted: false, pan: 0, decay: p.decay }, secPerBeat)
    input.connect(send.input); send.output.connect(wet).connect(output)
    return { input, output, ...moving(ctx, fx.type, { ...send.knobs, mix: [[wet.gain, same], [dry.gain, (v) => 1 - v * 0.5]] }, send.live) }
  }
  return { input, output }
}
