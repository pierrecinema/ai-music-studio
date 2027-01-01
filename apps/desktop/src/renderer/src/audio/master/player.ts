// Mastering playback: plays the loaded file through the chain, switches between before and after (A/B at matched
// loudness), loops a region and feeds the live meters (loudness meter worklet, spectrum, goniometer).
import { applyOutput, onAudioSettings, outputBus } from '../output'
import { buildChain, chainShape, type Chain, type ChainNodes, type Reductions } from './chain'
import { kWeighting, truePeakTaps, type MeterReport } from './dsp'
import { loadWorklets } from './worklets'
import type { BigSong } from '../bigSong'

type Listener = () => void

class MasterPlayer {
  ctx: AudioContext | null = null
  buffer: AudioBuffer | null = null
  big: BigSong | null = null               // a song too big for memory: played from the disk in pieces
  private bigSrcs: AudioBufferSourceNode[] = []
  private bigSegs: Array<{ when: number; pos: number; len: number }> = []
  private bigToken = 0
  chain: ChainNodes | null = null
  shape = ''
  src: AudioBufferSourceNode | null = null
  startedAt = 0                 // context time at which offset 0 would have started
  offset = 0                    // seconds into the file when paused
  playing = false
  loop: { start: number; end: number } | null = null
  loopOn = false
  bypass = false                // A/B: true = before (original)
  matchDb = 0                   // gain for "before" so both sound equally loud
  mono = false                  // left and right together (only for listening)
  private heard: GainNode | null = null
  matchOn = true                // off: "before" plays at its own level (hear how much louder the master is)
  // nodes
  dryGain: GainNode | null = null
  wetGain: GainNode | null = null
  dryDelay: DelayNode | null = null
  monDry: GainNode | null = null
  monWet: GainNode | null = null
  preAnalyser: AnalyserNode | null = null
  postAnalyser: AnalyserNode | null = null
  goniL: AnalyserNode | null = null
  goniR: AnalyserNode | null = null
  meter: AudioWorkletNode | null = null
  report: MeterReport | null = null
  reduction: Reductions = { limiter: 1, comp: 0, bands: [0, 0, 0], dyneq: 0, units: {} }
  listeners = new Set<Listener>()

  on(l: Listener): () => void { this.listeners.add(l); return () => this.listeners.delete(l) }
  emit(): void { for (const l of this.listeners) l() }

  async ensure(): Promise<AudioContext> {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'playback' })
      void applyOutput(this.ctx)                                     // Settings → Audio: output device
      await loadWorklets(this.ctx)
      const c = this.ctx
      this.dryGain = c.createGain(); this.wetGain = c.createGain(); this.dryDelay = c.createDelay(1)
      this.preAnalyser = c.createAnalyser(); this.postAnalyser = c.createAnalyser()
      for (const a of [this.preAnalyser, this.postAnalyser]) { a.fftSize = 8192; a.smoothingTimeConstant = 0.8 }
      const split = c.createChannelSplitter(2)
      this.goniL = c.createAnalyser(); this.goniR = c.createAnalyser()
      this.goniL.fftSize = 1024; this.goniR.fftSize = 1024
      this.meter = new AudioWorkletNode(c, 'ams-fx', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit',
        processorOptions: { kind: 'meter', k: kWeighting(c.sampleRate), tp: truePeakTaps() },
      })
      this.meter.port.onmessage = (e) => { if (e.data.report) { this.report = e.data.report; this.emit() } }
      // heard: original (dry) or master (wet), one of them turned down for "Same loudness" (never up: no clipping)
      const out = c.createGain()
      this.heard = out; out.channelCountMode = 'explicit'; out.channelCount = this.mono ? 1 : 2
      this.dryDelay.connect(this.dryGain); this.dryGain.connect(out); this.wetGain.connect(out)
      out.connect(outputBus(c))
      // measured: the real signal of the side that is heard, without the loudness matching
      this.monDry = c.createGain(); this.monWet = c.createGain()
      const mon = c.createGain()
      this.dryDelay.connect(this.monDry); this.monDry.connect(mon); this.monWet.connect(mon)
      const silent = c.createGain(); silent.gain.value = 0
      mon.connect(this.meter); this.meter.connect(silent); silent.connect(c.destination)   // pulled, not heard
      mon.connect(split)
      split.connect(this.goniL, 0); split.connect(this.goniR, 1)
      this.applyAB()
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    return this.ctx
  }

  setMono(on: boolean): void { this.mono = on; if (this.heard) this.heard.channelCount = on ? 1 : 2; this.emit() }

  /** A new file: stops, keeps the chain. */
  async load(buf: AudioBuffer | null): Promise<void> {
    this.stopSource()
    this.buffer = buf
    this.big = null
    this.offset = 0
    this.playing = false
    this.loop = null
    this.resetMeter()
    this.emit()
  }

  // one rebuild at a time: two at once would leave two chains feeding the output (twice as loud)
  private queue: Promise<void> = Promise.resolve()
  setChain(chain: Chain): Promise<void> {
    this.queue = this.queue.then(() => this.applyChain(chain)).catch(() => undefined)
    return this.queue
  }

  private async applyChain(chain: Chain): Promise<void> {
    const c = await this.ensure()
    const shape = chainShape(chain)
    if (this.chain && shape === this.shape) { this.chain.update(chain); return }
    const old = this.chain
    const nodes = await buildChain(c, chain)
    nodes.onReduction = (r) => { this.reduction = { ...r }; }
    nodes.output.connect(this.wetGain!)
    nodes.output.connect(this.monWet!)
    nodes.output.connect(this.postAnalyser!)
    this.dryDelay!.delayTime.value = nodes.latency
    this.chain = nodes
    this.shape = shape
    if (this.src) { try { this.src.disconnect() } catch { /* */ } this.connectSource(this.src) }
    old?.dispose()
  }

  connectSource(src: AudioBufferSourceNode): void {
    src.connect(this.preAnalyser!)
    src.connect(this.dryDelay!)
    if (this.chain) src.connect(this.chain.input)
  }

  setMatch(db: number): void { this.matchDb = db; this.applyAB() }
  setBypass(b: boolean): void { this.bypass = b; this.applyAB(); this.emit() }
  setMatchOn(on: boolean): void { this.matchOn = on; this.applyAB(); this.emit() }

  applyAB(): void {
    if (!this.ctx || !this.dryGain || !this.wetGain) return
    const t = this.ctx.currentTime
    const m = this.matchOn && Number.isFinite(this.matchDb) ? this.matchDb : 0      // master minus original, dB
    const dry = this.bypass ? (m < 0 ? Math.pow(10, m / 20) : 1) : 0
    const wet = this.bypass ? 0 : (m > 0 ? Math.pow(10, -m / 20) : 1)
    this.dryGain.gain.setTargetAtTime(dry, t, 0.01)
    this.wetGain.gain.setTargetAtTime(wet, t, 0.01)
    this.monDry!.gain.setTargetAtTime(this.bypass ? 1 : 0, t, 0.01)
    this.monWet!.gain.setTargetAtTime(this.bypass ? 0 : 1, t, 0.01)
  }

  /** A song on the disk (see audio/bigSong.ts): stops, keeps the chain. */
  async loadBig(song: BigSong | null): Promise<void> {
    this.stopSource()
    this.buffer = null
    this.big = song
    this.offset = 0
    this.playing = false
    this.loop = null
    this.resetMeter()
    this.emit()
  }

  get duration(): number { return this.buffer?.duration ?? this.big?.duration ?? 0 }

  position(): number {
    if (this.big) {
      if (!this.playing || !this.ctx) return this.offset
      const now = this.ctx.currentTime
      let seg = this.bigSegs[0]
      for (const sg of this.bigSegs) { if (sg.when <= now) seg = sg; else break }
      return seg ? Math.min(this.big.duration, seg.pos + Math.max(0, Math.min(seg.len, now - seg.when))) : this.offset
    }
    if (!this.buffer) return 0
    if (!this.playing || !this.ctx) return this.offset
    let p = this.ctx.currentTime - this.startedAt
    if (this.loopOn && this.loop && p >= this.loop.start) {
      const len = this.loop.end - this.loop.start
      if (len > 0.05) p = this.loop.start + ((p - this.loop.start) % len)
    }
    return Math.min(p, this.buffer.duration)
  }

  stopSource(): void {
    this.bigToken++
    for (const b of this.bigSrcs) { b.onended = null; try { b.stop() } catch { /* */ } try { b.disconnect() } catch { /* */ } }
    this.bigSrcs = []; this.bigSegs = []
    if (this.src) { this.src.onended = null; try { this.src.stop() } catch { /* */ } try { this.src.disconnect() } catch { /* */ } this.src = null }
  }

  /** Plays the song from the disk: pieces of 20 s are read, put one after the other without a gap and kept about a minute ahead. */
  private async playBig(from?: number): Promise<void> {
    const song = this.big
    if (!song) return
    const c = await this.ensure()
    this.stopSource()
    const token = this.bigToken
    let at = from ?? this.offset
    if (at >= song.duration - 0.05) at = 0
    if (this.loopOn && this.loop && this.loop.end - this.loop.start > 0.05 && (at < this.loop.start || at >= this.loop.end)) at = this.loop.start
    this.playing = true
    this.emit()
    let pos = at
    let when = c.currentTime + 0.2
    this.startedAt = when - at
    const PIECE = 20
    while (token === this.bigToken && this.playing) {
      if (when - c.currentTime > 60) { await new Promise((r) => setTimeout(r, 500)); continue }
      const lp = this.loopOn && this.loop && this.loop.end - this.loop.start > 0.05 ? this.loop : null
      const end = lp ? lp.end : song.duration
      const len = Math.min(PIECE, end - pos)
      if (len <= 0.001) {
        if (lp) { pos = lp.start; continue }
        break
      }
      const buf = await song.read(pos, len)
      if (token !== this.bigToken) return
      const src = c.createBufferSource()
      src.buffer = buf
      this.connectSource(src)
      const startAt = Math.max(when, c.currentTime)      // fell behind (slow disk): start now rather than in the past
      src.start(startAt)
      this.bigSrcs.push(src); this.bigSegs.push({ when: startAt, pos, len: buf.duration })
      src.onended = () => { this.bigSrcs = this.bigSrcs.filter((x) => x !== src) }
      when = startAt + buf.duration
      pos += buf.duration
      if (this.bigSegs.length > 6) this.bigSegs.shift()
    }
    // all pieces are scheduled: the end is reached when the last one has played
    if (token === this.bigToken && !this.loopOn) {
      const last = this.bigSrcs[this.bigSrcs.length - 1]
      if (last) last.onended = () => { if (token === this.bigToken) { this.playing = false; this.offset = 0; this.bigSrcs = []; this.bigSegs = []; this.emit() } }
    }
  }

  async play(from?: number): Promise<void> {
    if (this.big) return this.playBig(from)
    if (!this.buffer) return
    const c = await this.ensure()
    this.stopSource()
    let at = from ?? this.offset
    if (at >= this.buffer.duration - 0.05) at = 0
    const src = c.createBufferSource()
    src.buffer = this.buffer
    if (this.loopOn && this.loop && this.loop.end - this.loop.start > 0.05) {
      src.loop = true; src.loopStart = this.loop.start; src.loopEnd = this.loop.end
      if (at < this.loop.start || at >= this.loop.end) at = this.loop.start
    }
    this.connectSource(src)
    src.start(0, at)
    src.onended = () => { if (this.src === src) { this.playing = false; this.offset = 0; this.src = null; this.emit() } }
    this.src = src
    this.startedAt = c.currentTime - at
    this.playing = true
    this.emit()
  }

  pause(): void {
    if (!this.playing) return
    this.offset = this.position()
    this.stopSource()
    this.playing = false
    this.emit()
  }

  seek(t: number): void {
    if (!this.buffer && !this.big) return
    const to = Math.max(0, Math.min(this.duration, t))
    if (this.playing) void this.play(to)
    else { this.offset = to; this.emit() }
  }

  setLoop(region: { start: number; end: number } | null, on?: boolean): void {
    this.loop = region
    if (on !== undefined) this.loopOn = on
    if (this.playing) void this.play(this.position())
    this.emit()
  }

  resetMeter(): void { this.report = null; this.meter?.port.postMessage({ reset: true }) }
}

export const masterPlayer = new MasterPlayer()
;(globalThis as unknown as { __amsMaster?: MasterPlayer }).__amsMaster = masterPlayer   // for tests and diagnosis

// a new output device in Settings → Audio: the Mastering player follows at once
onAudioSettings(() => { void applyOutput(masterPlayer.ctx) })
