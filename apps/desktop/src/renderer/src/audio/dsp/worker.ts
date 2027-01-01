// The worker that runs the heavy audio kernels off the interface thread. It only imports the pure kernels, so
// nothing of Electron, the stores or the audio graph can leak in here.
import * as kernels from './kernels'
import { analyze } from '../master/dsp'
import { scanSegment } from './scanSegment'
import { measureBalance, measureSong } from '../master/assistant'
import { checkSong } from '../master/check'

type Req = { id: number; kind: string; args: unknown[] }

const ctx = self as unknown as Worker

// the pure kernels plus the whole-file analysis, which is what actually froze the window
const table = { ...kernels, analyze, measureBalance, measureSong, checkSong, scanSegment }

ctx.onmessage = (e: MessageEvent<Req>): void => {
  const { id, kind, args } = e.data
  try {
    const fn = (table as unknown as Record<string, (...a: unknown[]) => unknown>)[kind]
    if (typeof fn !== 'function') throw new Error('unknown kernel: ' + kind)
    const result = fn(...args)
    ctx.postMessage({ id, ok: true, result }, buffersOf(result))
  } catch (err) {
    ctx.postMessage({ id, ok: false, error: String(err) })
  }
}

/** hand the result over instead of copying it: the arrays are freshly built in here */
function buffersOf(result: unknown): Transferable[] {
  if (result instanceof Float32Array) return [result.buffer]
  if (Array.isArray(result)) return result.filter((x): x is Float32Array => x instanceof Float32Array).map((x) => x.buffer)
  return []
}
