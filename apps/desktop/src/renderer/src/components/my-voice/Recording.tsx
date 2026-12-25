// The recording of a new voice: choose how detailed, read sentences aloud, sing the notes of the staircase, make the voice.
// With `extend` only the staircase: the notes are added to a voice that exists, its sentences are kept.
import React, { useEffect, useRef, useState } from 'react'
import { api, type MyVoice } from '../../lib/api'
import { tr, trf } from '../../i18n/tr'
import { spaceKey } from '../../shortcuts/registry'
import { LENGTHS, singingOrder, speakingNote, stairs, TAKES, type Length, VOWELS } from './plan'
import { GAIN_MAX, GAIN_MIN, inputDevices, loadVolume, setVolume, startMonitor, startRecording, type Recorder, type Recording as Sound } from './recorder'
import { Stairs, takeKey, type Take } from './Stairs'

const MIN_TAKES = 4                      // sentences needed before the voice can be made (about 20 s)
const BARS = 96
const card: React.CSSProperties = { background: 'var(--bg-secondary)', border: '1px solid var(--border-mid)', borderRadius: 12, padding: 16 }
const HINTS: Record<string, string> = {
  clipped: 'Too loud: move away from the microphone or turn the microphone volume down, then record it again.',
  overload: 'The microphone itself is overloaded, so the volume here does not help: move further away, or turn the microphone down in the sound settings of your computer. Then record it again.',
  quiet: 'Too quiet: speak closer to the microphone or turn the microphone volume up, then record it again.',
  noisy: 'The room is loud: close the window, switch off fans and music, then record it again.',
  empty: 'No sung note was heard: record it again, a little louder.',
  soft: 'This note was sung very softly. Call it out, as if to somebody across the street. If your voice gets thin up there, press “Too high for me”.',
}
const hintText = (h: string): string => tr(HINTS[h] ?? '')
const TITLE: Record<string, () => string> = { short: () => tr('Short'), medium: () => tr('Medium'), long: () => tr('Detailed') }
const ABOUT: Record<string, () => string> = {
  short: () => tr('To try it out. Good enough for rap and speech.'),
  medium: () => tr('More sentences and more notes: a good middle way.'),
  long: () => tr('The app gets to know your voice best, also in high notes. Recommended for singing.'),
}

export function Recording({ sentences: every, extend, onDone, onCancel }: { sentences: string[]; extend?: MyVoice; onDone: (v: MyVoice) => void; onCancel: () => void }): React.ReactElement {
  const [length, setLength] = useState<Length | null>(extend ? LENGTHS[LENGTHS.length - 1] : null)
  const [part, setPart] = useState<'read' | 'sing'>(extend ? 'sing' : 'read')
  const [name, setName] = useState(() => tr('My voice'))
  const [gender, setGender] = useState('')
  const [devices, setDevices] = useState<Array<{ id: string; label: string }>>([])
  const [device, setDevice] = useState('')
  const [gain, setGain] = useState(() => loadVolume(''))                // the volume of the chosen microphone
  const [step, setStep] = useState(0)                                   // the sentence
  const [takes, setTakes] = useState<Record<number, Take>>({})
  const [sung, setSung] = useState<Record<string, Take>>({})
  const [speaking, setSpeaking] = useState(() => speakingNote(extend?.f0 ? [extend.f0] : []))                          // the height of the speaking voice: the stairs start there
  const [singing, setSinging] = useState(false)                         // the staircase uses the microphone
  const [recording, setRecording] = useState(false)
  const [bars, setBars] = useState<number[]>(() => new Array(BARS).fill(0))
  const [level, setLevel] = useState(0)
  const [secs, setSecs] = useState(0)
  const [opening, setOpening] = useState(false)                         // between two sentences: the microphone is being opened
  const [saving, setSaving] = useState(0)                               // recordings that are still being stored and checked
  const [warn, setWarn] = useState<{ step: number; hint: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mic, setMic] = useState<'opening' | 'ok' | 'silent' | 'error'>('opening')   // the microphone check before recording
  const [micError, setMicError] = useState('')
  const rec = useRef<Recorder | null>(null)
  const run = useRef(0)                                                 // a new number: what an older start still does is dropped
  const got = useRef(new Set<number>())                                 // the sentences that are recorded
  const bad = useRef(0)                                                 // recordings in a row with a warning
  const main = useRef<() => void>(() => {})
  const t0 = useRef(0)
  const top = useRef<HTMLDivElement | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const sentences = every.slice(0, (length ?? LENGTHS[0]).sentences)
  const n = sentences.length
  const take = takes[step]

  useEffect(() => { void inputDevices().then(setDevices) }, [])
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }) }, [length, part])       // every part starts at its instructions
  useEffect(() => () => { run.current++; rec.current?.cancel(); audio.current?.pause() }, [])
  useEffect(() => {
    if (!recording || opening) return
    const id = setInterval(() => setSecs((Date.now() - t0.current) / 1000), 200)
    return () => clearInterval(id)
  }, [recording, opening])

  // while nothing is recorded, the chosen microphone is listened to: the meter moves, so you see that it works
  useEffect(() => {
    if (recording || singing) return
    let stop: (() => void) | null = null, dead = false, heard = false
    setMic('opening'); setMicError('')
    const timer = setTimeout(() => { if (!heard && !dead) setMic('silent') }, 3000)
    startMonitor(device, (p) => {
      setLevel(p)
      if (p > 0.01 && !heard) { heard = true; setMic('ok') }
    }).then((s) => { if (dead) s(); else { stop = s; void inputDevices().then(setDevices) } })
      .catch((e: Error) => { if (!dead) { setMic('error'); setMicError(e.message) } })
    return () => { dead = true; clearTimeout(timer); stop?.(); setLevel(0) }
  }, [device, recording, singing])

  const keep = async (out: Sound, sing: boolean, openA = false): Promise<Take> => {
    const path = await window.api.files.saveTemp(out.wav, `my-voice-${Date.now()}.wav`)
    let hint = '', f0 = 0
    try { const c = await api.myvoice.check(path, sing, openA); hint = c.hint; f0 = c.f0 ?? 0 } catch { /* the check is only a help */ }
    if (out.overload) hint = 'overload'
    return { path, seconds: out.seconds, hint, f0, url: URL.createObjectURL(new Blob([out.wav as BlobPart], { type: 'audio/wav' })) }
  }
  const keepSung = async (key: string, out: Sound, openA: boolean): Promise<string> => {
    const next = await keep(out, true, openA)
    setSung((t) => { if (t[key]) URL.revokeObjectURL(t[key].url); return { ...t, [key]: next } })
    return next.hint
  }
  const toSinging = (): void => {
    if (!Object.keys(sung).length) setSpeaking(speakingNote(Object.values(takes).map((t) => t.f0)))
    setPart('sing')
  }

  /** the next sentence without a recording, after `i` first; -1 when all are recorded */
  const missing = (i: number): number => {
    const open = sentences.map((_, k) => k).filter((k) => k !== i && !got.current.has(k))
    return open.find((k) => k > i) ?? open[0] ?? -1
  }
  const idle = (): void => { run.current++; rec.current?.cancel(); rec.current = null; setRecording(false); setOpening(false); setLevel(0) }

  /** shows sentence `i` and records it */
  const record = async (i: number): Promise<void> => {
    const me = ++run.current
    audio.current?.pause()
    setError(''); setStep(i); setSecs(0); setBars(new Array(BARS).fill(0)); setOpening(true); setRecording(true)
    try {
      const r = await startRecording(device, (p) => { setLevel(p); setBars((b) => [...b.slice(1), p]) })
      if (run.current !== me) { r.cancel(); return }
      rec.current = r
      t0.current = Date.now()
      setOpening(false)
      void inputDevices().then(setDevices)                             // now the names are known
    } catch (e) {
      if (run.current !== me) return
      idle(); setError(trf('The microphone could not be opened: {m}', { m: (e as Error).message }))
    }
  }
  const store = async (i: number, out: Sound): Promise<void> => {
    setSaving((k) => k + 1)
    try {
      const next = await keep(out, false)
      setTakes((t) => { if (t[i]) URL.revokeObjectURL(t[i].url); return { ...t, [i]: next } })
      bad.current = next.hint ? bad.current + 1 : 0
      setWarn((w) => (next.hint ? { step: i, hint: next.hint } : w?.step === i ? null : w))
      if (bad.current >= 2) { bad.current = 0; idle(); setStep(i) }      // something is wrong with the level: do not go on like this
    } catch (e) { got.current.delete(i); idle(); setStep(i); setError((e as Error).message) } finally { setSaving((k) => k - 1) }
  }
  /** ends the recording; `on`: the next sentence follows and is recorded at once */
  const finish = async (on: boolean): Promise<void> => {
    const r = rec.current, i = step
    if (!r) return
    rec.current = null
    setOpening(true); setLevel(0)
    try {
      const out = await r.stop()
      if (out.seconds < 0.8) { idle(); setError(tr('That was too short: record it again.')); return }
      got.current.add(i)
      const next = on ? missing(i) : -1
      if (next >= 0) void record(next)
      else idle()
      void store(i, out)
    } catch (e) { idle(); setError((e as Error).message) }
  }
  const play = (): void => {
    if (!take) return
    audio.current?.pause()
    audio.current = new Audio(take.url)
    void audio.current.play()
  }

  const done = sentences.map((_, i) => takes[i]).filter(Boolean) as Take[]
  const total = done.reduce((s, t) => s + t.seconds, 0)
  const ready = extend ? !!Object.keys(sung).length && !singing && !busy : done.length >= MIN_TAKES && total >= 12 && !recording && !singing && !busy && !saving && name.trim().length > 0

  // one button for everything, always in the same place, and the space bar does the same
  const left = missing(step), last = left < 0
  const go = (): void => {
    if (opening || busy) return
    if (recording) void finish(true)
    else if (!take && !got.current.has(step)) void record(step)
    else if (!last) void record(left)
    else if (!saving) toSinging()
  }
  main.current = go
  const reading = !!length && part === 'read'
  useEffect(() => {
    if (!reading) return
    spaceKey.run = () => main.current()
    return () => { spaceKey.run = null }
  }, [reading])

  const notes = length ? stairs(length, speaking) : []
  const sungTakes = length ? singingOrder(notes.length).sort((a, b) => a.turn - b.turn || a.step - b.step).map((o) => sung[takeKey(o)]).filter((t) => t && t.hint !== 'empty') : []

  const makeText = extend ? tr('Add to the voice') : tr('Make the voice')
  const create = async (): Promise<void> => {
    setBusy(true); setError('')
    try {
      const v = extend ? await api.myvoice.addSinging(extend.id, sungTakes.map((t) => t.path)) : await api.myvoice.create({ name: name.trim(), speech: done.map((t) => t.path), sung: sungTakes.map((t) => t.path), gender })
      onDone(v)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const head = (nr: number, title: string, right?: string): React.ReactElement => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--accent)', color: '#fff', fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{nr}</span>
      <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: 0, flex: 1 }}>{title}</h2>
      {right && <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{right}</span>}
    </div>
  )
  const guide = (lines: string[]): React.ReactElement => (
    <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, lineHeight: 1.45, color: 'var(--text-secondary)' }}>
      {lines.map((l) => <li key={l}>{l}</li>)}
    </ol>
  )

  return (
    <div ref={top} style={{ ...card, display: 'flex', gap: 22, flexWrap: 'wrap' }}>
      {!length && <div style={{ flex: '1 1 480px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {head(1, tr('New voice: how detailed?'))}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {LENGTHS.map((l) => (
            <button key={l.id} onClick={() => setLength(l)} style={{ fontFamily: 'inherit', flex: '1 1 130px', textAlign: 'left', cursor: 'pointer', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg-panel)', color: 'var(--text-secondary)',
              border: `1px solid ${l.id === 'long' ? 'var(--accent-light)' : 'var(--border-mid)'}` }}>
              <b style={{ fontSize: 16, color: 'var(--text-primary)' }}>{TITLE[l.id]()}</b>
              <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent-light)' }}>{trf('about {n} min', { n: l.minutes })}</span>
              <span style={{ fontSize: 12.5 }}>{trf('{a} sentences to read, {b} notes to sing, each {c} times', { a: l.sentences, b: l.steps.length, c: TAKES })}</span>
              <span style={{ fontSize: 12.5 }}>{ABOUT[l.id]()}</span>
            </button>
          ))}
        </div>
        <b style={{ fontSize: 13, color: 'var(--text-primary)' }}>{tr('This is how it goes')}</b>
        {guide([
          tr('Choose your microphone on the right and speak: the bar must move.'),
          tr('Read the sentences aloud, in the language the app is set to.'),
          trf('Sing notes on “{a}”, “{b}” and “{c}”: the app plays each note first. You do not have to be able to sing.', { a: tr(VOWELS[0]), b: tr(VOWELS[1]), c: tr(VOWELS[2]) }),
          tr('Press Make the voice. The app then learns your voice by itself; this takes some minutes more, and you can do something else.'),
        ])}
      </div>}

      {length && part === 'read' && <div style={{ flex: '1 1 480px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {head(2, tr('Read the sentences aloud'), trf('Sentence {a} of {b}', { a: step + 1, b: n }))}
        {guide([
          tr('Press Record and wait until the line says Recording.'),
          tr('Read the sentence in your normal voice, not too fast.'),
          tr('Press Continue or the space bar: the next sentence comes and is recorded at once. If you slipped, press Again.'),
        ])}
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {sentences.map((s, i) => (
            <button key={i} onClick={() => !recording && setStep(i)} title={s}
              style={{ width: i === step ? 22 : 12, height: 12, borderRadius: 6, border: '1px solid var(--border-mid)', cursor: 'pointer', padding: 0,
                background: takes[i] ? (takes[i].hint ? '#eab308' : 'var(--green)') : i === step ? 'var(--accent)' : 'var(--bg-tertiary)' }} />
          ))}
        </div>
        <div style={{ fontSize: 26, lineHeight: 1.3, fontWeight: 600, color: 'var(--text-primary)', minHeight: 70 }}>{sentences[step]}</div>
        <div style={{ height: 64, borderRadius: 8, background: 'var(--bg-tertiary)', display: 'flex', alignItems: 'center', gap: 2, padding: '0 10px', overflow: 'hidden' }}>
          {bars.map((b, i) => <i key={i} style={{ width: 3, flexShrink: 0, borderRadius: 2, background: b > 0.95 ? 'var(--red)' : 'var(--accent-light)', height: Math.max(3, Math.min(54, b * 120)) }} />)}
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, color: recording && !opening ? 'var(--red)' : 'var(--text-secondary)' }}>
          {opening ? tr('Get ready…') : recording ? `● ${tr('Recording')} ${secs.toFixed(1)} s` : take ? `✓ ${take.seconds.toFixed(1)} s` : tr('Press Record, or the space bar')}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={go} disabled={opening || busy || (last && !recording && !!saving)} title={tr('Space bar')}
            style={{ fontFamily: 'inherit', minWidth: 210, height: 52, borderRadius: 12, border: 'none', padding: '0 18px', background: !recording && !take ? 'var(--red)' : 'var(--accent)', color: '#fff', fontSize: 16, fontWeight: 800, cursor: 'pointer', opacity: opening || busy ? 0.6 : 1 }}>
            {recording ? (last ? tr('Done') : tr('Continue →')) : !take ? `● ${tr('Record')}` : last ? tr('On to the singing →') : tr('Continue →')}</button>
          {(recording || take) && <button className="btn btn-ghost" disabled={opening || busy} onClick={() => { rec.current?.cancel(); rec.current = null; void record(step) }} title={tr('Record this sentence again')}>↺ {tr('Again')}</button>}
          {recording && <button className="btn btn-ghost" disabled={opening} onClick={() => void finish(false)} title={tr('Keeps this sentence and stops')}>■ {tr('Pause')}</button>}
          {!recording && take && <button className="btn btn-ghost" onClick={play}>▶ {tr('Listen')}</button>}
          <span style={{ flex: 1 }} />
          {!recording && <button className="btn btn-ghost" disabled={busy} onClick={() => (step === 0 ? setLength(null) : setStep(step - 1))}>←</button>}
          {!recording && !last && done.length >= MIN_TAKES && total >= 12 && <button className="btn btn-ghost" disabled={busy || !!saving} onClick={toSinging}>{tr('Straight to the singing')}</button>}
        </div>
        {warn && <div style={{ fontSize: 12, color: '#eab308' }}>{trf('Sentence {a}:', { a: warn.step + 1 })} {hintText(warn.hint)}</div>}
        {!warn && take?.hint && !recording && <div style={{ fontSize: 12, color: '#eab308' }}>{hintText(take.hint)}</div>}
        {error && <div style={{ fontSize: 12, color: 'var(--red)', wordBreak: 'break-word' }}>{error}</div>}
      </div>}

      {length && part === 'sing' && <div style={{ flex: '1 1 480px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {extend ? head(1, trf('Add singing to “{n}”', { n: extend.name })) : head(3, tr('Sing up the stairs'))}
        {extend && <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{tr('The sentences are kept: you only sing. Then the voice is trained again with the old and the new recordings.')}</div>}
        {guide([
          tr('Press Start singing. The app plays a note: only listen.'),
          trf('When the bar runs, sing the same height, first “{a}”, then “{b}”, then “{c}”: the app shows which one. Do not sing nicely: call it out loud, as if to somebody across the street.', { a: tr(VOWELS[0]), b: tr(VOWELS[1]), c: tr(VOWELS[2]) }),
          tr('Three times the same note, then it goes one step higher by itself, from the lowest to the highest.'),
          tr('Too high, or your voice gets thin? Press “Too high for me”: the rest is left out, what you sang before is kept.'),
        ])}
        <Stairs notes={notes} speaking={speaking} device={device} takes={sung} level={singing ? level : 0} onLevel={setLevel} onTake={keepSung} onActive={setSinging} hintText={hintText} button={makeText} />
        {!extend && <div><button className="btn btn-ghost" disabled={singing} onClick={() => setPart('read')}>← {tr('Back to the sentences')}</button></div>}
        {error && <div style={{ fontSize: 12, color: 'var(--red)', wordBreak: 'break-word' }}>{error}</div>}
      </div>}

      <div style={{ flex: '0 0 250px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>{tr('Microphone')}
          <select value={device} onChange={(e) => { setDevice(e.target.value); setGain(loadVolume(e.target.value)) }} disabled={recording || singing}>
            <option value="">{tr('Default input (Settings → Audio)')}</option>
            {devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
        <div style={{ height: 10, borderRadius: 5, background: 'var(--bg-tertiary)', overflow: 'hidden' }} title={tr('Level')}>
          <div style={{ height: '100%', width: `${Math.min(100, level * 100)}%`, backgroundImage: 'linear-gradient(90deg, var(--green) 60%, #eab308 85%, var(--red) 97%)', backgroundSize: `${100 / Math.min(1, Math.max(0.01, level))}% 100%`, transition: 'width .08s' }} />
        </div>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }} title={tr('Turn it up when the bar hardly moves, down when it gets red. Double click: back to 100 %.')}>
          <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>{tr('Microphone volume')}</span><b style={{ color: 'var(--text-primary)' }}>{Math.round(gain * 100)} %</b></span>
          <input type="range" min={GAIN_MIN * 100} max={GAIN_MAX * 100} step={5} value={Math.round(gain * 100)} style={{ width: '100%' }}
            onChange={(e) => { const g = Number(e.target.value) / 100; setGain(g); setVolume(device, g) }} onDoubleClick={() => { setGain(1); setVolume(device, 1) }} />
        </label>
        <div style={{ fontSize: 12, fontWeight: 600, color: mic === 'ok' ? 'var(--green)' : mic === 'opening' ? 'var(--text-muted)' : '#eab308' }}>
          {recording || singing ? '' : mic === 'ok' ? `● ${tr('The microphone works: speak and watch the meter.')}` : mic === 'opening' ? tr('Opening the microphone…')
            : mic === 'silent' ? tr('No signal yet: speak, check that the microphone is not muted, or choose another one.') : trf('The microphone could not be opened: {m}', { m: micError })}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tr('Quiet room, the microphone about a hand away, and the level in the green part.')}</div>
        <hr style={{ border: 0, borderTop: '1px solid var(--border-mid)', width: '100%' }} />
        {!extend && <><label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>{tr('Name of the voice')}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>{tr('Voice type')}
          <select value={gender} onChange={(e) => setGender(e.target.value)} title={tr('The music model sings the song with a voice of the same type first, so that the change stays natural.')}>
            <option value="">{tr('Find out from the recording')}</option>
            <option value="female">{tr('Female voice')}</option>
            <option value="male">{tr('Male voice')}</option>
          </select>
        </label></>}
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{!extend && <>{trf('{a} sentences recorded · {s} s', { a: done.length, s: Math.round(total) })}<br /></>}{trf('{a} notes sung', { a: sungTakes.length })}{!extend && <><br />{trf('At least {m} sentences. The more you read and sing, the better.', { m: MIN_TAKES })}</>}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('The recordings stay on your PC. Please record only your own voice, or a voice you have the permission to use.')}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" disabled={recording || singing || busy} onClick={onCancel}>{tr('Cancel')}</button>
          <button className="btn btn-primary" style={{ flex: 1 }} disabled={!ready} onClick={() => void create()}>{busy ? tr('Working…') : makeText}</button>
        </div>
      </div>
    </div>
  )
}
