// Song lines sung with words, for the training of a voice: the last step of a new voice, and (AddPhrases) for one that exists.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { api, type MyVoice } from '../../lib/api'
import i18n from '../../i18n'
import { tr, trf } from '../../i18n/tr'
import { spaceKey } from '../../shortcuts/registry'
import { applyOutput, contextOptions } from '../../audio/output'
import { phrasesFor, PHRASES_LEAST, tuneFor } from './phrases'
import { speakingNote } from './plan'
import { inputDevices, startMonitor, startRecording, type Recorder, type Recording } from './recorder'
import { playNote, type Take } from './Stairs'

/** stores a recording and checks its level */
export async function keepSound(out: Recording, sing: boolean): Promise<Take> {
  const path = await window.api.files.saveTemp(out.wav, `my-voice-${Date.now()}.wav`)
  let hint = '', f0 = 0
  try { const c = await api.myvoice.check(path, sing); hint = c.hint; f0 = c.f0 ?? 0 } catch { /* the check is only a help */ }
  return { path, seconds: out.seconds, hint, f0, url: URL.createObjectURL(new Blob([out.wav as BlobPart], { type: 'audio/wav' })) }
}

export function Phrases({ speaking, device, takes, level, onLevel, onTake, onActive, hintText }: {
  speaking: number; device: string; takes: Record<number, Take>; level: number
  onLevel: (p: number) => void; onTake: (i: number, t: Take) => void; onActive: (on: boolean) => void; hintText: (hint: string) => string
}): React.ReactElement {
  const lines = phrasesFor(i18n.language)
  const [at, setAt] = useState(0)
  const [phase, setPhase] = useState<'idle' | 'hear' | 'open' | 'sing' | 'check'>('idle')
  const [secs, setSecs] = useState(0)
  const [error, setError] = useState('')
  const run = useRef(0)                                   // a new number: what an older start still does is dropped
  const rec = useRef<Recorder | null>(null)
  const ctx = useRef<AudioContext | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const main = useRef<() => void>(() => {})
  const take = takes[at]
  const missing = lines.findIndex((_, i) => i !== at && !takes[i])
  const after = lines.findIndex((_, i) => i > at && !takes[i])
  const next = after >= 0 ? after : missing

  const halt = useCallback((): void => {
    run.current++
    rec.current?.cancel(); rec.current = null
    void ctx.current?.close().catch(() => {}); ctx.current = null
    audio.current?.pause()
  }, [])
  useEffect(() => halt, [halt])
  useEffect(() => {
    if (phase !== 'sing') return
    const t0 = Date.now(), id = setInterval(() => setSecs((Date.now() - t0) / 1000), 200)
    return () => clearInterval(id)
  }, [phase])
  const rest = (): void => { setPhase('idle'); onLevel(0); onActive(false) }

  const melody = async (): Promise<void> => {
    halt()
    const me = run.current, c = new AudioContext(contextOptions())
    ctx.current = c; void applyOutput(c)
    setPhase('hear'); setError('')
    try { for (const [n, s] of tuneFor(at, speaking)) { await playNote(c, n, s); if (run.current !== me) return } } catch { /* closed */ }
    if (run.current === me) setPhase('idle')
  }
  const record = async (i: number): Promise<void> => {
    halt()
    const me = run.current
    setAt(i); setSecs(0); setError(''); setPhase('open'); onActive(true)
    try {
      const r = await startRecording(device, onLevel)
      if (run.current !== me) { r.cancel(); return }
      rec.current = r
      setPhase('sing')
    } catch (e) { if (run.current === me) { rest(); setError(trf('The microphone could not be opened: {m}', { m: (e as Error).message })) } }
  }
  /** ends the recording; `on`: the next line follows and is recorded at once (not after a recording with a warning) */
  const finish = async (on: boolean): Promise<void> => {
    const r = rec.current, i = at, me = run.current
    if (!r) return
    rec.current = null
    setPhase('check'); onLevel(0)
    try {
      const out = await r.stop()
      if (out.seconds < 1.5) { if (run.current === me) { rest(); setError(tr('That was too short: record it again.')) } return }
      const t = await keepSound(out, true)
      onTake(i, t)
      if (run.current !== me) return
      if (on && !t.hint && next >= 0) void record(next)
      else rest()
    } catch (e) { if (run.current === me) { rest(); setError((e as Error).message) } }
  }
  const play = (): void => { halt(); if (take) { audio.current = new Audio(take.url); void audio.current.play() } }
  const go = (): void => {
    if (phase === 'open' || phase === 'check') return
    if (phase === 'sing') void finish(true)
    else if (!take) void record(at)
    else if (next >= 0) void record(next)
  }
  main.current = go
  useEffect(() => { spaceKey.run = () => main.current(); return () => { spaceKey.run = null } }, [])

  const wait = phase === 'open' || phase === 'check', singing = phase === 'sing', all = lines.every((_, i) => takes[i])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {lines.map((s, i) => (
          <button key={i} disabled={singing || wait} onClick={() => { halt(); setPhase('idle'); setAt(i) }} title={s} aria-label={trf('Line {a} of {b}', { a: i + 1, b: lines.length })}
            style={{ width: i === at ? 22 : 12, height: 12, borderRadius: 6, border: '1px solid var(--border-mid)', cursor: 'pointer', padding: 0,
              background: takes[i] ? (takes[i].hint ? '#eab308' : 'var(--green)') : i === at ? 'var(--accent)' : 'var(--bg-tertiary)' }} />
        ))}
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{trf('Line {a} of {b}', { a: at + 1, b: lines.length })} · {at < 3 ? tr('low and calm') : at < 6 ? tr('a little higher') : tr('high and strong')}</span>
      </div>
      <div style={{ fontSize: 26, lineHeight: 1.3, fontWeight: 600, color: 'var(--text-primary)', minHeight: 70 }}>♪ {lines[at]}</div>
      <div style={{ height: 10, borderRadius: 5, background: 'var(--bg-tertiary)', overflow: 'hidden' }} title={tr('Level')}>
        <div style={{ height: '100%', width: `${Math.min(100, level * 100)}%`, background: level > 0.95 ? 'var(--red)' : 'var(--green)' }} />
      </div>
      <div style={{ fontSize: 13, fontWeight: 600, color: singing ? 'var(--red)' : all && phase === 'idle' ? 'var(--green)' : 'var(--text-secondary)' }}>
        {phase === 'open' ? tr('Get ready…') : phase === 'hear' ? tr('Listen…') : singing ? `● ${tr('Recording')} ${secs.toFixed(1)} s` : phase === 'check' ? '✓'
          : all ? tr('All lines are sung.') : take ? `✓ ${take.seconds.toFixed(1)} s` : tr('Press Record, or the space bar')}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button onClick={go} disabled={wait || (!singing && !!take && next < 0)} title={tr('Space bar')}
          style={{ fontFamily: 'inherit', minWidth: 210, height: 52, borderRadius: 12, border: 'none', padding: '0 18px', background: !singing && !take ? 'var(--red)' : 'var(--accent)', color: '#fff', fontSize: 16, fontWeight: 800, cursor: 'pointer', opacity: wait || (!singing && !!take && next < 0) ? 0.6 : 1 }}>
          {singing ? (next < 0 ? tr('Done') : tr('Continue →')) : !take ? `● ${tr('Record')}` : next < 0 ? tr('Done') : tr('Continue →')}</button>
        {!singing && !wait && <button className="btn btn-ghost" disabled={phase === 'hear'} onClick={() => void melody()} title={tr('Plays a simple melody at the height of your voice. You can also sing any other melody.')}>♪ {tr('Hear a melody')}</button>}
        {(singing || take) && <button className="btn btn-ghost" disabled={wait} onClick={() => void record(at)}>↺ {tr('Again')}</button>}
        {singing && <button className="btn btn-ghost" onClick={() => void finish(false)}>■ {tr('Pause')}</button>}
        {!singing && !wait && take && <button className="btn btn-ghost" onClick={play}>▶ {tr('Listen')}</button>}
      </div>
      {take?.hint && phase === 'idle' && <div style={{ fontSize: 12, color: '#eab308' }}>{hintText(take.hint)}</div>}
      {error && <div style={{ fontSize: 12, color: 'var(--red)', wordBreak: 'break-word' }}>{error}</div>}
    </div>
  )
}

/** what to do, for both places */
export const phraseGuide = (): string[] => [
  tr('Sing the line, do not speak it. Any melody will do: your own, or press Hear a melody.'),
  tr('Off-key does not matter. The app learns how your voice sounds when you sing words.'),
  tr('Press Continue or the space bar: the next line comes and is recorded at once. If you slipped, press Again.'),
]

/** sung lines for a voice that exists already: nothing else has to be recorded again */
export function AddPhrases({ voice, hintText, onDone, onCancel }: { voice: MyVoice; hintText: (h: string) => string; onDone: () => void; onCancel: () => void }): React.ReactElement {
  const [takes, setTakes] = useState<Record<number, Take>>({})
  const [device, setDevice] = useState('')
  const [devices, setDevices] = useState<Array<{ id: string; label: string }>>([])
  const [level, setLevel] = useState(0)
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const top = useRef<HTMLDivElement | null>(null)
  const good = Object.values(takes).filter((t) => t.hint !== 'empty')
  useEffect(() => { void inputDevices().then(setDevices); top.current?.scrollIntoView({ block: 'start' }) }, [])
  useEffect(() => {                                       // the meter moves before the recording too: you see that the microphone works
    if (active) return
    let stop: (() => void) | null = null, dead = false
    startMonitor(device, setLevel).then((s) => { if (dead) s(); else { stop = s; void inputDevices().then(setDevices) } })
      .catch((e: Error) => { if (!dead) setError(trf('The microphone could not be opened: {m}', { m: e.message })) })
    return () => { dead = true; stop?.(); setLevel(0) }
  }, [device, active])
  const save = async (): Promise<void> => {
    setBusy(true); setError('')
    try { await api.myvoice.addPhrases(voice.id, good.map((t) => t.path)); onDone() } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <div ref={top} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-mid)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>{trf('Sing lines for “{n}”', { n: voice.name })}</h2>
      <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: 'var(--text-secondary)' }}>{phraseGuide().map((l) => <li key={l}>{l}</li>)}</ol>
      <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', gap: 8, alignItems: 'center' }}>{tr('Microphone')}
        <select value={device} disabled={active || busy} onChange={(e) => { setError(''); setDevice(e.target.value) }}>
          <option value="">{tr('Default input (Settings → Audio)')}</option>
          {devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
      </label>
      <Phrases speaking={voice.f0 ? speakingNote([voice.f0]) : voice.gender === 'female' ? 55 : 45} device={device} takes={takes} level={level} onLevel={setLevel}
        onTake={(i, t) => setTakes((all) => ({ ...all, [i]: t }))} onActive={setActive} hintText={hintText} />
      {error && <div style={{ fontSize: 12, color: 'var(--red)', wordBreak: 'break-word' }}>{tr(error)}</div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn btn-ghost" disabled={active || busy} onClick={onCancel}>{tr('Cancel')}</button>
        <button className="btn btn-primary" disabled={active || busy || good.length < PHRASES_LEAST} onClick={() => void save()}>🎓 {busy ? tr('Working…') : tr('Save and train')}</button>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{trf('{a} of {b} lines sung. At least {c}, all are best.', { a: good.length, b: phrasesFor(i18n.language).length, c: PHRASES_LEAST })}</span>
      </div>
    </div>
  )
}
