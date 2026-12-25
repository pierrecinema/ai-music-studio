// A small microphone recorder for My Voice: mono, 16 bit WAV, with a live level for the meter.
import { inputConstraints } from '../../audio/output'
import { encodeWav } from '../../audio/wav'

/** `overload`: the microphone itself was too loud; making it quieter afterwards does not repair that */
export interface Recording { wav: Uint8Array; seconds: number; overload: boolean }
export interface Recorder { stop: () => Promise<Recording>; cancel: () => void }

// The volume of the microphone (1 = as it comes). It is applied here to the samples, so it works with every microphone and driver.
export const GAIN_MIN = 0.1, GAIN_MAX = 4
const FULL = 0.99                        // from here on the microphone itself is overloaded
let volume = 1
const store = (deviceId: string): string => `ams-mic-volume:${deviceId || 'default'}`
const inRange = (g: number): number => (g >= GAIN_MIN && g <= GAIN_MAX ? g : 1)
/** takes the stored volume of this microphone and returns it */
export function loadVolume(deviceId: string): number {
  try { volume = inRange(Number(localStorage.getItem(store(deviceId)) ?? 1)) } catch { volume = 1 }
  return volume
}
export function setVolume(deviceId: string, g: number): void {
  volume = inRange(g)
  try { localStorage.setItem(store(deviceId), String(volume)) } catch { /* it works for this time */ }
}
/** a copy of the block with the volume, sliding from `from` to `to` (a jump would click); `raw` = peak before, `peak` = after */
export function amplify(d: Float32Array, from: number, to: number): { out: Float32Array; raw: number; peak: number } {
  const out = new Float32Array(d.length)
  let raw = 0, peak = 0
  for (let i = 0; i < d.length; i++) {
    out[i] = d[i] * (from + ((to - from) * (i + 1)) / d.length)
    raw = Math.max(raw, Math.abs(d[i])); peak = Math.max(peak, Math.abs(out[i]))
  }
  return { out, raw, peak }
}

// One open microphone for the meter and for all recordings. Opening it again for every sentence and every note (more than
// 60 times for a detailed voice) is slow and hard on the sound driver.
interface Mic { key: string; ctx: AudioContext; src: MediaStreamAudioSourceNode; stream: MediaStream; users: number; timer?: ReturnType<typeof setTimeout>; closed: boolean }
const KEEP_OPEN = 5000                   // ms after the last use
let current: { key: string; mic: Promise<Mic> } | null = null

function shut(m: Mic): void {
  if (m.closed) return
  m.closed = true
  clearTimeout(m.timer)
  try { m.src.disconnect() } catch { /* already gone */ }
  m.stream.getTracks().forEach((t) => t.stop())
  void m.ctx.close().catch(() => {})
}

async function open(key: string, audio: MediaTrackConstraints): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio })
  const ctx = new AudioContext()
  const m: Mic = { key, ctx, src: ctx.createMediaStreamSource(stream), stream, users: 0, closed: false }
  stream.getAudioTracks()[0]?.addEventListener('ended', () => shut(m))       // unplugged: the next use opens it again
  return m
}

async function useMic(deviceId: string | undefined): Promise<Mic> {
  const audio = { ...inputConstraints(deviceId || undefined), channelCount: { ideal: 1 } }
  const key = JSON.stringify(audio)
  let held = current
  if (held?.key === key) {
    const m = await held.mic
    if (!m.closed) { clearTimeout(m.timer); m.users++; return m }
    if (current !== held) return useMic(deviceId)
  } else if (held) void held.mic.then((m) => { if (!m.users) shut(m) }).catch(() => {})      // another microphone was chosen
  held = { key, mic: open(key, audio) }
  current = held
  try {
    const m = await held.mic
    m.users++
    return m
  } catch (e) { if (current === held) current = null; throw e }
}

function release(m: Mic): void {
  m.users--
  if (m.users > 0) return
  clearTimeout(m.timer)
  m.timer = setTimeout(() => { if (!m.users) shut(m) }, current?.key === m.key ? KEEP_OPEN : 0)
}

/** starts recording; `onLevel` gets the peak of every block (0..1) while it runs */
export async function startRecording(deviceId: string | undefined, onLevel: (peak: number) => void): Promise<Recorder> {
  const mic = await useMic(deviceId)
  const { ctx, src } = mic
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const chunks: Float32Array[] = []
  let last = volume, overload = false
  proc.onaudioprocess = (e) => {
    const { out, raw, peak } = amplify(e.inputBuffer.getChannelData(0), last, volume)
    last = volume
    chunks.push(out)
    if (raw >= FULL) overload = true
    onLevel(raw >= FULL ? 1 : peak)
  }
  const mute = ctx.createGain(); mute.gain.value = 0          // the processor must be connected to run, but nothing is played
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination)
  let over = false
  const close = async (): Promise<void> => {
    if (over) return
    over = true
    proc.onaudioprocess = null
    try { src.disconnect(proc); proc.disconnect(); mute.disconnect() } catch { /* already gone */ }
    release(mic)
  }
  return {
    stop: async () => {
      const sr = ctx.sampleRate
      await close()
      const length = chunks.reduce((n, c) => n + c.length, 0)
      const buf = new AudioBuffer({ numberOfChannels: 1, length: Math.max(1, length), sampleRate: sr })
      const out = buf.getChannelData(0)
      let at = 0
      for (const c of chunks) { out.set(c, at); at += c.length }
      return { wav: encodeWav(buf, 16), seconds: length / sr, overload }
    },
    cancel: () => { void close() },
  }
}

export async function inputDevices(): Promise<Array<{ id: string; label: string }>> {
  try {
    const all = await navigator.mediaDevices.enumerateDevices()
    return all.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications').map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` }))
  } catch { return [] }
}

/** listens to the microphone for the level meter only (nothing is recorded); returns the function that stops it */
export async function startMonitor(deviceId: string | undefined, onLevel: (peak: number) => void): Promise<() => void> {
  const mic = await useMic(deviceId)
  const { ctx, src } = mic
  const an = ctx.createAnalyser(); an.fftSize = 2048
  src.connect(an)                                   // the analyser is not connected to the output: nothing is played
  const buf = new Float32Array(an.fftSize)
  const id = setInterval(() => {
    an.getFloatTimeDomainData(buf)
    let m = 0
    for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i]); if (a > m) m = a }
    onLevel(m >= FULL ? 1 : m * volume)
  }, 60)
  let over = false
  return () => {
    if (over) return
    over = true
    clearInterval(id)
    try { src.disconnect(an) } catch { /* gone */ }
    release(mic)
  }
}
