// Runs a kernel of audio/dsp/kernels.ts off the interface thread when the work is big enough to be worth the
// round trip (see the threshold), and inline otherwise. The interface thread is the one that paints the window:
// a million samples in a loop there is a visible freeze, the same loop in the worker is nothing.
//
// Nothing is transferred into the worker: the input arrays belong to AudioBuffers, and transferring (rather than
// copying) them would detach the memory the audio graph still uses. The freshly built results travel back by
// transfer, which is free.
import * as kernels from './kernels'
import { analyze } from '../master/dsp'
import type { Analysis } from '../master/dsp'
import { measureBalance, measureSong } from '../master/assistant'
import type { Balance } from '../master/assistant'
import { checkSong, type Spot } from '../master/check'

export type Kernel = keyof typeof kernels | 'analyze' | 'measureBalance' | 'measureSong' | 'checkSong'

/** below this the round trip costs more than the loop itself (about 1 M samples = 20 s of one channel at 48 kHz) */
export const OFFLOAD_SAMPLES = 1_000_000

// what the worker can run: the pure kernels and the whole-file analysis of audio/master/dsp.ts
const table = { ...kernels, analyze, measureBalance, measureSong, checkSong }

let worker: Worker | null = null
let started = false
let seq = 0
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>()

function getWorker(): Worker | null {
  if (started) return worker
  started = true
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>): void => {
      const p = pending.get(e.data.id)
      if (!p) return
      pending.delete(e.data.id)
      if (e.data.ok) p.resolve(e.data.result)
      else p.reject(new Error(e.data.error ?? 'the audio worker failed'))
    }
    worker.onerror = (e): void => {
      for (const [, p] of pending) p.reject(new Error(String(e.message)))
      pending.clear()
      worker = null
      started = false                    // a broken worker must not stop the app: the next call runs inline
    }
  } catch {
    worker = null
  }
  return worker
}

export async function offload(kind: Kernel, args: unknown[], transfer: Transferable[] = []): Promise<unknown> {
  const w = getWorker()
  if (!w) {
    const fn = table[kind] as unknown as (...a: unknown[]) => unknown
    return fn(...args)
  }
  const id = ++seq
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    try {
      w.postMessage({ id, kind, args }, transfer)
    } catch (err) {
      pending.delete(id)
      const fn = table[kind] as unknown as (...a: unknown[]) => unknown
      resolve(fn(...args))
      void err
    }
  })
}

/** the same, typed for one kernel */
export async function offloadLowShare(x: Float32Array, sr: number, f?: number): Promise<number> {
  if (x.length < OFFLOAD_SAMPLES) return kernels.lowShare(x, sr, f)
  return (await offload('lowShare', [x, sr, f ?? 140])) as number
}

export function offloadMixInto(L: Float32Array, R: Float32Array, l: Float32Array, r: Float32Array, gl: number, gr: number): Promise<[Float32Array, Float32Array]> {
  return offload('mixInto', [L, R, l, r, gl, gr], [L.buffer, R.buffer]) as Promise<[Float32Array, Float32Array]>
}

/**
 * The whole-file analysis (LUFS with true peak, the loudness range, the clips) of audio/master/dsp.ts. Measured
 * on the interface thread it costs about 340 ms for a minute of stereo and about 1.7 s for five minutes, which is
 * exactly the freeze that was reported, frame for frame.
 *
 * The input is copied and the copy is transferred, because the original belongs to an AudioBuffer the audio graph
 * is still using. The copy is a memcpy of tens of milliseconds against the seconds the analysis itself needs.
 */
export async function offloadAnalyze(channels: Float32Array[], sr: number): Promise<Analysis> {
  const copies = channels.map((c) => c.slice())
  return (await offload('analyze', [copies, sr], copies.map((c) => c.buffer))) as Analysis
}

/**
 * The tone balance of the whole song (audio/master/assistant.ts). Measured on the interface thread it costs about
 * 1.7 s for five minutes - which is the freeze the assistant showed on every apply and on Analyse.
 */
export async function offloadMeasureBalance(channels: Float32Array[], sr: number): Promise<Balance> {
  const copies = channels.map((c) => c.slice())
  return (await offload('measureBalance', [copies, sr], copies.map((c) => c.buffer))) as Balance
}

/** the balance, the bass width and the silence at the edges in one round trip (one copy instead of three) */
export async function offloadMeasureSong(channels: Float32Array[], sr: number): Promise<{ song: Balance; width: number; edges: { start: number; end: number } }> {
  const copies = channels.map((c) => c.slice())
  return (await offload('measureSong', [copies, sr], copies.map((c) => c.buffer))) as { song: Balance; width: number; edges: { start: number; end: number } }
}

/** "Check the song": the spots where something may be wrong (audio/master/check.ts) */
export async function offloadCheckSong(channels: Float32Array[], sr: number): Promise<Spot[]> {
  const copies = channels.map((c) => c.slice())
  return (await offload('checkSong', [copies, sr], copies.map((c) => c.buffer))) as Spot[]
}

export function offloadMixTracks(parts: Array<{ l: Float32Array; r: Float32Array; gl: number; gr: number }>, len: number): Promise<[Float32Array, Float32Array]> {
  return offload('mixTracks', [parts, len]) as Promise<[Float32Array, Float32Array]>
}

export function offloadSumParts(parts: Float32Array[], len: number, gain: number): Promise<Float32Array> {
  return offload('sumParts', [parts, len, gain]) as Promise<Float32Array>
}
