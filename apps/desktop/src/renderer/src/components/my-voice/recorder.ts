// A small microphone recorder for My Voice: mono, 16 bit WAV, with a live level for the meter.
import { inputConstraints } from '../../audio/output'
import { encodeWav } from '../../audio/wav'

export interface Recording { wav: Uint8Array; seconds: number }
export interface Recorder { stop: () => Promise<Recording>; cancel: () => void }

/** starts recording; `onLevel` gets the peak of every block (0..1) while it runs */
export async function startRecording(deviceId: string | undefined, onLevel: (peak: number) => void): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...inputConstraints(deviceId || undefined), channelCount: { ideal: 1 } } })
  const ctx = new AudioContext()
  const src = ctx.createMediaStreamSource(stream)
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const chunks: Float32Array[] = []
  proc.onaudioprocess = (e) => {
    const d = e.inputBuffer.getChannelData(0)
    chunks.push(new Float32Array(d))
    let m = 0
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a }
    onLevel(m)
  }
  const mute = ctx.createGain(); mute.gain.value = 0          // the processor must be connected to run, but nothing is played
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination)
  const close = async (): Promise<void> => {
    proc.onaudioprocess = null
    try { src.disconnect(); proc.disconnect() } catch { /* already gone */ }
    stream.getTracks().forEach((t) => t.stop())
    await ctx.close().catch(() => {})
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
      return { wav: encodeWav(buf, 16), seconds: length / sr }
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
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...inputConstraints(deviceId || undefined), channelCount: { ideal: 1 } } })
  const ctx = new AudioContext()
  const src = ctx.createMediaStreamSource(stream)
  const an = ctx.createAnalyser(); an.fftSize = 2048
  src.connect(an)                                   // the analyser is not connected to the output: nothing is played
  const buf = new Float32Array(an.fftSize)
  const id = setInterval(() => {
    an.getFloatTimeDomainData(buf)
    let m = 0
    for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i]); if (a > m) m = a }
    onLevel(m)
  }, 60)
  return () => { clearInterval(id); try { src.disconnect() } catch { /* gone */ } stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => {}) }
}
