// End-to-end test of the plugin host with the test VST3s: an effect (gain 0.5, latency 64), an instrument and a MIDI effect:
//   node test/e2e.mjs <path to ams-plugin-host> <folder with AMS Test Gain.vst3, AMS Test Synth.vst3 and AMS Test Arp.vst3>
// Linux needs a display for the editor part (xvfb-run).
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

const [exe, folderArg] = process.argv.slice(2)
const folder = resolve(folderArg)            // the host only searches absolute folders
const token = 'test-' + Math.random().toString(36).slice(2)
const host = spawn(exe, [], { env: { ...process.env, AMS_HOST_TOKEN: token }, stdio: ['pipe', 'pipe', 'inherit'] })
const port = await new Promise((res, rej) => {
  let buf = ''
  host.stdout.on('data', (d) => { buf += d; const m = buf.match(/AMS_PLUGIN_HOST_PORT (\d+)/); if (m) res(Number(m[1])) })
  host.on('exit', (c) => rej(new Error('host exited ' + c)))
  setTimeout(() => rej(new Error('no port')), 20000)
})
const ws = new WebSocket(`ws://127.0.0.1:${port}`)
ws.binaryType = 'arraybuffer'
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
let next = 1
const pending = new Map(), events = [], audio = []
ws.onmessage = (e) => {
  if (typeof e.data !== 'string') { audio.shift()?.(e.data); return }
  const m = JSON.parse(e.data)
  if (m.event) { events.push(m); return }
  pending.get(m.id)?.(m); pending.delete(m.id)
}
const call = (cmd, args = {}, ms = 120000) => new Promise((res, rej) => {
  const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, cmd, ...args }))
  setTimeout(() => rej(new Error('timeout ' + cmd)), ms)
})
// params: [offset, parameter index, value 0..1] (flag 2: after the MIDI, u32 count then 12 bytes each)
// transport: [offset, bpm, quarter notes] (flag 4: after that, u32 count then 16 bytes each)
const block = (instance, chans, flags = 0, midi = [], params = [], transport = []) => new Promise((res) => {
  if (params.length) flags |= 2
  if (transport.length) flags |= 4
  const frames = chans[0].length, pAt = 24 + midi.length * 8, tAt = pAt + (params.length ? 4 + params.length * 12 : 0)
  const head = tAt + (transport.length ? 4 + transport.length * 16 : 0)
  const buf = new ArrayBuffer(head + chans.length * frames * 4), v = new DataView(buf)
  v.setUint32(0, 0x41534D41, true); v.setUint32(4, instance, true); v.setUint32(8, 1, true)
  v.setUint16(12, chans.length, true); v.setUint16(14, flags, true); v.setUint32(16, frames, true); v.setUint32(20, midi.length, true)
  midi.forEach((e, i) => { const o = 24 + i * 8; v.setUint32(o, e[0], true); v.setUint8(o + 4, e[1]); v.setUint8(o + 5, e[2]); v.setUint8(o + 6, e[3]) })
  if (params.length) { v.setUint32(pAt, params.length, true); params.forEach((e, i) => { const o = pAt + 4 + i * 12; v.setUint32(o, e[0], true); v.setUint32(o + 4, e[1], true); v.setFloat32(o + 8, e[2], true) }) }
  if (transport.length) { v.setUint32(tAt, transport.length, true); transport.forEach((e, i) => { const o = tAt + 4 + i * 16; v.setUint32(o, e[0], true); v.setFloat32(o + 4, e[1], true); v.setFloat64(o + 8, e[2], true) }) }
  chans.forEach((c, i) => new Float32Array(buf, head + i * frames * 4, frames).set(c))
  audio.push(res); ws.send(buf)
})

const bad = await call('formats'); assert.equal(bad.ok, false, 'commands need hello first')
// the host closed that connection; open a new one
ws.close()
const ws2 = new WebSocket(`ws://127.0.0.1:${port}`); ws2.binaryType = 'arraybuffer'
await new Promise((r, j) => { ws2.onopen = r; ws2.onerror = j })
ws2.onmessage = ws.onmessage; Object.assign(ws, { send: (d) => ws2.send(d) })

{ const h = await call('hello', { token }); assert.equal(h.ok, true, JSON.stringify(h)) }
const fm = await call('formats'); console.log('formats', fm.formats)
const sc = await call('scan', { paths: [folder] })
console.log('scan', sc.plugins.map((p) => `${p.name} (${p.format}, ${p.vendor})`), 'failed', sc.failed.length, 'events', events.length)
assert.equal(sc.plugins.length, 3)
const gainP = sc.plugins.find((p) => p.name === 'AMS Test Gain'), synthP = sc.plugins.find((p) => p.name === 'AMS Test Synth')
const arpP = sc.plugins.find((p) => p.name === 'AMS Test Arp')
assert.ok(arpP, 'the MIDI effect is found')
assert.ok(gainP && !gainP.isInstrument, 'the gain is an effect')
assert.ok(synthP && synthP.isInstrument, 'the synth is an instrument')
const ld = await call('load', { xml: gainP.xml, sampleRate: 48000, blockSize: 512 })
console.log('load', ld)
assert.equal(ld.ok, true); assert.equal(ld.latency, 64)
const n = 512, L = new Float32Array(n).fill(0.8), R = new Float32Array(n).fill(-0.4)
const out = await block(ld.instance, [L, R])
const v = new DataView(out)
assert.equal(v.getUint32(20, true), 64, 'latency in the reply')
const oL = new Float32Array(out, 24, n), oR = new Float32Array(out, 24 + n * 4, n)
assert.ok(Math.abs(oL[100] - 0.4) < 1e-6 && Math.abs(oR[100] + 0.2) < 1e-6, `gain 0.5: ${oL[100]} ${oR[100]}`)
const st = await call('getState', { instance: ld.instance })
// change the gain through the state (0.25) and check that it applies
// the state goes back into a freshly loaded copy of the plugin (what opening a saved project does)
assert.ok(st.ok && st.state.length > 0)
const ld2 = await call('load', { xml: gainP.xml, sampleRate: 48000, blockSize: 512 })
assert.equal((await call('setState', { instance: ld2.instance, state: st.state })).ok, true)
assert.equal((await call('setState', { instance: ld2.instance, state: '%%%' })).ok, false, 'bad state is refused')
const o2 = new Float32Array(await block(ld2.instance, [L, R]), 24, n)
assert.ok(Math.abs(o2[10] - 0.4) < 1e-6)
assert.equal((await call('unload', { instance: ld2.instance })).ok, true)
// parameters: the list, and automation inside a block (gain 1.0 from sample 256 on, back to 0.5 at 400)
const pl = await call('params', { instance: ld.instance })
const gp = pl.params?.find((q) => q.name === 'Gain')
assert.ok(pl.ok && gp && gp.i === 0 && Math.abs(gp.value - 0.5) < 1e-6, JSON.stringify(pl))
const pt = await call('paramText', { instance: ld.instance, index: 0, value: 0.25 }); assert.ok(pt.ok && pt.text.length > 0, JSON.stringify(pt))
const autoOut = await block(ld.instance, [L, R], 0, [], [[256, 0, 1.0], [400, 0, 0.5]])
assert.equal(new DataView(autoOut).getUint16(14, true) & 2, 0, 'the reply has no parameter flag')
const oa = new Float32Array(autoOut, 24, n)
assert.ok(Math.abs(oa[255] - 0.4) < 1e-6 && Math.abs(oa[256] - 0.8) < 1e-6 && Math.abs(oa[399] - 0.8) < 1e-6 && Math.abs(oa[400] - 0.4) < 1e-6, `automation: ${oa[255]} ${oa[256]} ${oa[399]} ${oa[400]}`)
console.log('automation inside a block: ok')
assert.equal((await call('setParam', { instance: ld.instance, index: 0, value: 0.25 })).ok, true)
{ const o = new Float32Array(await block(ld.instance, [L, R]), 24, n); assert.ok(Math.abs(o[10] - 0.2) < 1e-6, `setParam 0.25: ${o[10]}`) }
// recording automation: the knob that was moved is told with its name and value; the automation of a lane is not
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
await wait(200)
{
  const mv = events.filter((e) => e.event === 'moved' && e.instance === ld.instance)
  const q = mv.at(-1)?.params?.[0]
  assert.ok(q && q.i === 0 && q.name === 'Gain' && Math.abs(q.value - 0.25) < 1e-6 && q.held === false, 'moved: ' + JSON.stringify(mv))
  const before = events.filter((e) => e.event === 'moved').length
  await block(ld.instance, [L, R], 0, [], [[0, 0, 0.7], [200, 0, 0.8]]); await wait(200)
  assert.equal(events.filter((e) => e.event === 'moved').length, before, 'automation of a lane is no movement by hand')
  console.log('moved knobs: ok')
}
await call('setParam', { instance: ld.instance, index: 0, value: 0.5 })
// a long block (larger than the block size) is processed in parts
const big = new Float32Array(3000).fill(1)
const out3 = new Float32Array(await block(ld.instance, [big, big]), 24, 3000)
assert.ok(Math.abs(out3[2999] - 0.5) < 1e-6)
// timing: 200 blocks of 512 at 48 kHz
const t0 = performance.now()
for (let i = 0; i < 200; i++) await block(ld.instance, [L, R])
const ms = (performance.now() - t0) / 200
console.log(`round trip per 512-sample block: ${ms.toFixed(3)} ms (real time: ${(512 / 48).toFixed(2)} ms)`)
if (process.env.DISPLAY) {
  const ed = await call('editor', { instance: ld.instance, show: true, title: 'test' }); console.log('editor', ed.ok)
  await call('editor', { instance: ld.instance, show: false })
  // opened again after closing: a fresh window (after a state change too)
  assert.equal((await call('setState', { instance: ld.instance, state: st.state })).ok, true)
  assert.equal((await call('editor', { instance: ld.instance, show: true, title: 'test' })).ok, true)
  await call('editor', { instance: ld.instance, show: false })
}
console.log('stats', await call('stats'))
assert.equal((await call('unload', { instance: ld.instance })).ok, true)
// an instrument: MIDI in the frame plays at its sample, across blocks, and the reply carries no MIDI
{
  const sy = await call('load', { xml: synthP.xml, sampleRate: 48000, blockSize: 512 })
  assert.equal(sy.ok, true, JSON.stringify(sy))
  const z = new Float32Array(512)
  const r1 = await block(sy.instance, [z, z], 0, [[100, 0x90, 60, 127]])
  assert.equal(r1.byteLength, 24 + 2 * 512 * 4, 'reply without the MIDI events')
  const a1 = new Float32Array(r1, 24, 512)
  assert.ok(a1[99] === 0 && Math.abs(a1[100] - 0.5) < 1e-6, `note on at sample 100: ${a1[99]} ${a1[100]}`)
  const a2 = new Float32Array(await block(sy.instance, [z, z], 0, [[200, 0x80, 60, 0]]), 24, 512)
  assert.ok(Math.abs(a2[199] - 0.5) < 1e-6 && a2[200] === 0, `held into the next block, off at 200: ${a2[199]} ${a2[200]}`)
  // a long block is split by the host: an event in the second part still lands on its sample
  const big2 = new Float32Array(3000)
  const a3 = new Float32Array(await block(sy.instance, [big2, big2], 0, [[2000, 0x90, 62, 64]]), 24, 3000)
  assert.ok(a3[1999] === 0 && a3[2000] > 0.2, `event at 2000 in a long block: ${a3[1999]} ${a3[2000]}`)
  assert.equal((await call('unload', { instance: sy.instance })).ok, true)
  console.log('instrument: MIDI OK')
}
// a MIDI effect in front of an instrument: its MIDI output is what the instrument plays, and it sees the transport
{
  const sy = await call('load', { xml: synthP.xml, sampleRate: 48000, blockSize: 512 })
  const ar = await call('load', { xml: arpP.xml, sampleRate: 48000, blockSize: 512 })
  assert.ok(sy.ok && ar.ok, JSON.stringify([sy, ar]))
  assert.equal((await call('midiChain', { instance: sy.instance, chain: [ar.instance] })).chain, 1)
  assert.equal((await call('midiChain', { instance: sy.instance, chain: [sy.instance] })).ok, false, 'not in its own chain')
  const z = new Float32Array(512)
  const c1 = new Float32Array(await block(sy.instance, [z, z], 0, [[100, 0x90, 60, 127]]), 24, 512)
  assert.ok(c1[99] === 0 && Math.abs(c1[100] - 63 / 254) < 1e-6, `through the MIDI effect (velocity 63): ${c1[100]}`)
  const ms = await call('midiStats', { instance: sy.instance })
  assert.ok(ms.ok && ms.in === 1 && ms.out === 1 && ms.chain === 1, JSON.stringify(ms))
  // the song plays at 120 BPM from quarter 0.99: the next beat is 0.01 quarters = 240 samples later
  await block(sy.instance, [z, z], 0, [[0, 0x80, 60, 0]])
  const c2 = new Float32Array(await block(sy.instance, [z, z], 0, [], [], [[0, 120, 0.99]]), 24, 512)
  assert.ok(c2[239] === 0 && Math.abs(c2[240] - 100 / 254) < 1e-6, `beat note from the transport at 240: ${c2[239]} ${c2[240]}`)
  // the position goes on by itself: 0.99 + 512 samples; the next beat (2) is far away: nothing new in the next block
  const c3 = new Float32Array(await block(sy.instance, [z, z], 0, [[0, 0x80, 72, 0]]), 24, 512)
  assert.ok(c3[10] === 0 && c3[511] === 0, 'no extra beat note')
  // stopped (bpm 0): no beat notes
  await block(sy.instance, [z, z], 0, [], [], [[0, 0, 0]])
  // unloading the effect takes it out of the chain: the instrument plays the notes unchanged again
  assert.equal((await call('unload', { instance: ar.instance })).ok, true)
  const c4 = new Float32Array(await block(sy.instance, [z, z], 0, [[0, 0x90, 60, 127]]), 24, 512)
  assert.ok(Math.abs(c4[0] - 0.5) < 1e-6, `after unloading the effect: ${c4[0]}`)
  assert.equal((await call('unload', { instance: sy.instance })).ok, true)
  console.log('MIDI chain and transport: OK')
}
// sound output (Settings → Audio, ASIO): the device list answers; master frames without an open device are dropped
{
  const dv = await call('audioDevices')
  assert.equal(dv.ok, true); assert.ok(Array.isArray(dv.types))
  console.log('audio device types', dv.types.map((t) => `${t.type} (${t.devices.length})`))
  const st0 = await call('audioStats'); assert.equal(st0.ok, true); assert.equal(st0.open, false)
  const z = new Float32Array(512), b = new ArrayBuffer(24 + 2 * 512 * 4), v = new DataView(b)
  v.setUint32(0, 0x41534D41, true); v.setUint32(4, 0xFFFFFFF0, true); v.setUint16(12, 2, true); v.setUint32(16, 512, true)
  ws.send(b)
  const st1 = await call('audioStats'); assert.equal(st1.fill, 0, 'nothing kept while no device is open')
}
// unknown instance: the sound passes through unchanged
const pass = new Float32Array(await block(999, [L, R]), 24, n)
assert.equal(pass[0], L[0])
host.stdin.end()   // the app is gone: the host quits by itself
const code = await new Promise((r) => { host.on('exit', r); setTimeout(() => r('still running'), 5000) })
assert.equal(code, 0, 'host exit: ' + code)
console.log('E2E OK')
process.exit(0)
