// The part of a VST insert that runs in the audio thread (AudioWorklet): it collects the track's sound into blocks,
// hands each full block over to be processed by the plugin host, and plays the processed blocks back with a fixed
// delay of `delay` samples. A block that has not come back in time is played as silence (and counted), so the
// timing never drifts. Switched off, it plays its own input with the same delay (the track stays in time).
//
// The plugin's own delay (`latency`, for example a limiter that looks ahead) is already in the blocks that come back,
// so they are played `delay` later and the dry sound `delay + latency` later: both together, whatever the mix
// (`wet` 0..1) is, and the whole insert is `delay + latency` late.
//
// Self-contained (no imports, no globals): the worklet is built from this class's source text (see worklets.ts),
// and the unit tests use the same class.
export class VstLink {
  B: number
  D: number
  L: number
  ch: number
  on: boolean
  wet: number                                  // 1: only the plugin, 0: only the sound before it
  w: number                                    // the mix right now (glides to `wet`, a jump would click)
  dry: Float32Array[]                          // the last sound that came in, as a ring
  t: number                                    // samples seen so far (input and output run in step)
  fill: number
  cur: Float32Array[]
  seq: number
  done: Map<number, Float32Array[]>
  underruns: number
  sent: number
  held: number[]                               // parameters moved by hand right now: their automation is not sent
  events: number[][]                           // MIDI waiting to be sent: [input frame, status, data1, data2], sorted
  send: (seq: number, block: Float32Array[], midi: number[][]) => void

  constructor(o: { block: number; delay: number; latency?: number; wet?: number; channels?: number; on?: boolean; send: (seq: number, block: Float32Array[], midi: number[][]) => void }) {
    this.B = o.block
    this.D = Math.max(o.block, o.delay)
    this.ch = o.channels ?? 2
    this.on = o.on !== false
    this.L = Math.max(0, Math.round(o.latency ?? 0))
    this.wet = o.wet ?? 1
    this.w = this.wet
    this.dry = []
    for (let c = 0; c < this.ch; c++) this.dry.push(new Float32Array(this.D + this.L + 4096))
    this.send = o.send
    this.t = 0
    this.fill = 0
    this.seq = 0
    this.cur = this.fresh()
    this.done = new Map()
    this.underruns = 0
    this.sent = 0
    this.events = []
    this.held = []
  }

  /** MIDI for an instrument: [input frame, status, data1, data2]; each goes out with the block that holds its frame
   *  (an event whose block has already gone out goes with the next one, at its start) */
  addEvents(list: number[][]): void {
    for (const e of list) this.events.push(e)
    this.events.sort((a, b) => a[0] - b[0])
  }

  /** the events of block `seq`, as [offset in the block, status, data1, data2] */
  takeEvents(seq: number): number[][] {
    const start = seq * this.B, end = start + this.B
    let n = 0
    while (n < this.events.length && this.events[n][0] < end) n++
    if (!n) return []
    return this.events.splice(0, n).filter((e) => e[1] !== 0xf4 || !this.held.includes(e[2])).map((e) => [Math.max(0, e[0] - start), e[1], e[2], e[3]])
  }

  fresh(): Float32Array[] {
    const a: Float32Array[] = []
    for (let c = 0; c < this.ch; c++) a.push(new Float32Array(this.B))
    return a
  }

  /** a processed block came back */
  receive(seq: number, block: Float32Array[]): void {
    // a block that arrives after its time was already played as silence is dropped
    if ((seq + 1) * this.B + this.D <= this.t) return
    this.done.set(seq, block)
  }

  process(input: Float32Array[], output: Float32Array[], n: number): void {
    const R = this.dry[0].length
    // input: into the current block, and into the ring of the dry sound
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < this.ch; c++) {
        const src = input.length ? input[Math.min(c, input.length - 1)] : null
        const v = src ? src[i] : 0
        this.cur[c][this.fill] = v
        this.dry[c][(this.t + i) % R] = v
      }
      this.fill++
      if (this.fill === this.B) {
        const seq = this.seq++
        const full = this.cur
        this.cur = this.fresh()
        this.fill = 0
        if (this.on) { this.sent++; this.send(seq, full, this.takeEvents(seq)) } else { this.takeEvents(seq); this.done.set(seq, full) }   // off: the dry sound plays
      }
    }
    // output: what the plugin made of the sound `D` samples ago, mixed with the dry sound of the same moment
    for (let i = 0; i < n; i++) {
      const s = this.t + i - this.D
      const d = s - this.L
      if (this.w !== this.wet) { const step = this.wet - this.w; this.w = Math.abs(step) < 0.0005 ? this.wet : this.w + step * 0.002 }
      let blk: Float32Array[] | undefined
      let k = 0
      if (this.on && s >= 0) {
        const b = Math.floor(s / this.B)
        blk = this.done.get(b)
        k = s - b * this.B
        if (!blk && k === 0) this.underruns++
      }
      const w = this.on ? this.w : 0
      for (let c = 0; c < output.length; c++) {
        let v = blk && w > 0 ? blk[Math.min(c, blk.length - 1)][k] * w : 0
        if (w < 1 && d >= 0) v += this.dry[Math.min(c, this.ch - 1)][d % R] * (1 - w)
        output[c][i] = v
      }
    }
    this.t += n
    // forget the blocks that have been played
    const oldest = Math.floor((this.t - this.D) / this.B) - 1
    for (const k of this.done.keys()) if (k < oldest) this.done.delete(k)
  }
}

export interface RouteLink {
  instance: number
  monitor: boolean           // the notes you play (Piano Roll, MIDI keyboard), not the song
  order: number              // counts up: a later one is the next pass of a loop, or the song started again
  last: number               // when its last block came (ms)
  over: boolean              // stopped, or the next pass has taken over: it never plays again
  reset: boolean             // wants the plugin reset with its first block that is played
  kept: number[][]           // parameter changes that came before its turn
  extra: number[][]          // notes played by hand, for its next block
}

/** One plugin makes one sound at a time. Several nodes can hang on the same copy of a plugin: the one for notes played by hand,
 *  the song, the next pass of a loop, one that has just been stopped. When each of them had its blocks processed, every node got
 *  only every second piece of the sound (a click every 512 samples, and notes that never ended; #428). So one of them leads, the others
 *  play silence: the song before the hand (whose notes join the song's), and the next pass of a loop from its first sound on.
 *  Self-contained like VstLink: the audio worker is built from its source text. */
export class VstRouter {
  leader: Map<number, RouteLink>
  sounding: Map<number, Set<number>>       // the notes each plugin is holding

  constructor() { this.leader = new Map(); this.sounding = new Map() }

  /** the events (and the reset) a block goes to the plugin with; null: not its turn, it plays silence */
  route(l: RouteLink, block: Float32Array[], events: number[][], reset: boolean, now: number): { events: number[][]; reset: boolean } | null {
    l.last = now
    if (reset) l.reset = true
    let cur = this.leader.get(l.instance)
    if (cur && cur !== l && now - cur.last > 1000) cur = undefined          // its node is gone
    let list = events
    if (cur !== l) {
      const starts = events.some((e) => ((e[1] & 0xf0) === 0x90 && e[3] > 0) || (e[1] === 0xf5 && e[2] > 0)) || block.some((c) => c.some((x) => x !== 0))
      const turn = !l.over && (!cur || cur.over || (cur.monitor ? !l.monitor || l.order > cur.order : !l.monitor && l.order > cur.order && starts))
      if (!turn) {
        if (!l.monitor) { for (const e of events) if (e[1] === 0xf4) l.kept = l.kept.filter((k) => k[2] !== e[2]).concat([[0, e[1], e[2], e[3]]]) }
        else if (cur) for (const e of events) if (e[1] < 0xf0) cur.extra.push(e)
        return null
      }
      // the notes of the one before end here
      list = [...(this.sounding.get(l.instance) ?? [])].map((n) => [0, 0x80 | (n >> 7), n & 127, 0]).concat(l.kept, events)
      l.kept = []
      if (cur) {
        if (!cur.monitor) { if (!cur.over) l.reset = false; cur.over = true }   // the next pass of a loop: what still rings may ring
        l.extra = cur.extra.concat(l.extra)
        cur.extra = []
      }
      this.leader.set(l.instance, l)
    }
    if (l.extra.length) { list = list.concat(l.extra).sort((a, b) => a[0] - b[0]); l.extra = [] }
    const held = this.sounding.get(l.instance) ?? new Set<number>()
    this.sounding.set(l.instance, held)
    for (const e of list) {
      const kind = e[1] & 0xf0, note = ((e[1] & 15) << 7) | e[2]
      if (kind === 0x90 && e[3] > 0) held.add(note)
      else if (kind === 0x80 || kind === 0x90) held.delete(note)
    }
    const first = l.reset
    l.reset = false
    return { events: list, reset: first }
  }

  /** a node has stopped for good: the events that silence its plugin (null: another one plays it now) */
  stop(l: RouteLink): number[][] | null {
    const mine = this.leader.get(l.instance) === l && !l.over
    l.over = true
    if (!mine) return null
    this.leader.delete(l.instance)
    // not every plugin listens to "all notes off": each note is ended by itself, too
    const held = [...(this.sounding.get(l.instance) ?? [])].map((n) => [0, 0x80 | (n >> 7), n & 127, 0])
    this.sounding.delete(l.instance)
    const all: number[][] = [[0, 0xf5, 0, 0]]
    for (let ch = 0; ch < 16; ch++) for (const cc of [64, 120, 123]) all.push([0, 0xb0 | ch, cc, 0])   // pedal up, sound off, notes off
    return held.concat(all)
  }

  /** a node is gone */
  drop(l: RouteLink): void { if (this.leader.get(l.instance) === l) this.leader.delete(l.instance) }
}

/** Blocks of headroom for the way to the plugin host and back, for a sound card that takes `buffer` samples at once. The audio thread
 *  makes a whole buffer in one go, and no answer can arrive meanwhile: with less headroom than that, every buffer had a silent part
 *  (at 4096 samples more than half of it; #428). One block to fill, and one of time, come on top. */
export const blocksAhead = (buffer: number, block: number, least: number): number =>
  Math.max(least, Math.ceil((Number.isFinite(buffer) ? Math.max(0, buffer) : 0) / block) + 2)

// ── the binary audio frame of the host protocol (see packages/plugin-host/src/PluginHost.h) ──
export const AUDIO_MAGIC = 0x41534d41

export const PARAM_EVENT = 0xf4                       // an automation event among the MIDI: [offset, 0xF4, parameter index, value 0..1]
export const TRANSPORT_EVENT = 0xf5                   // the song's transport: [offset, 0xF5, bpm (0: stopped), position in quarter notes]

export function packBlock(instance: number, seq: number, block: Float32Array[], reset: boolean, events: number[][] = []): ArrayBuffer {
  const midi = events.filter((e) => e[1] !== PARAM_EVENT && e[1] !== TRANSPORT_EVENT)
  const params = events.filter((e) => e[1] === PARAM_EVENT), tr = events.filter((e) => e[1] === TRANSPORT_EVENT)
  const frames = block[0].length
  const pAt = 24 + midi.length * 8                     // MIDI events (8 bytes each) between the header and the audio
  const tAt = pAt + (params.length ? 4 + params.length * 12 : 0)   // then (flag 2) the parameter changes
  const head = tAt + (tr.length ? 4 + tr.length * 16 : 0)            // then (flag 4) the transport
  const buf = new ArrayBuffer(head + block.length * frames * 4)
  const v = new DataView(buf)
  v.setUint32(0, AUDIO_MAGIC, true)
  v.setUint32(4, instance, true)
  v.setUint32(8, seq >>> 0, true)
  v.setUint16(12, block.length, true)
  v.setUint16(14, (reset ? 1 : 0) | (params.length ? 2 : 0) | (tr.length ? 4 : 0), true)
  v.setUint32(16, frames, true)
  v.setUint32(20, midi.length, true)
  midi.forEach((e, i) => { const o = 24 + i * 8; v.setUint32(o, e[0], true); v.setUint8(o + 4, e[1]); v.setUint8(o + 5, e[2]); v.setUint8(o + 6, e[3]) })
  if (params.length) {
    v.setUint32(pAt, params.length, true)
    params.forEach((e, i) => { const o = pAt + 4 + i * 12; v.setUint32(o, e[0], true); v.setUint32(o + 4, e[2], true); v.setFloat32(o + 8, e[3], true) })
  }
  if (tr.length) {
    v.setUint32(tAt, tr.length, true)
    tr.forEach((e, i) => { const o = tAt + 4 + i * 16; v.setUint32(o, e[0], true); v.setFloat32(o + 4, e[2], true); v.setFloat64(o + 8, e[3], true) })
  }
  block.forEach((c, i) => new Float32Array(buf, head + i * frames * 4, frames).set(c))
  return buf
}

export function unpackBlock(buf: ArrayBuffer): { instance: number; seq: number; latency: number; block: Float32Array[] } | null {
  if (buf.byteLength < 24) return null
  const v = new DataView(buf)
  if (v.getUint32(0, true) !== AUDIO_MAGIC) return null
  const ch = v.getUint16(12, true), frames = v.getUint32(16, true)
  if (buf.byteLength < 24 + ch * frames * 4) return null
  const block: Float32Array[] = []
  for (let c = 0; c < ch; c++) block.push(new Float32Array(buf.slice(24 + c * frames * 4, 24 + (c + 1) * frames * 4)))
  return { instance: v.getUint32(4, true), seq: v.getUint32(8, true), latency: v.getUint32(20, true), block }
}
