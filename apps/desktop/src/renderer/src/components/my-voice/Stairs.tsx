// The singing part of a new voice: a staircase of notes. The app plays a note, the user sings it, then the next one follows by itself.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { applyOutput, contextOptions, outputBus } from '../../audio/output'
import { tr, trf } from '../../i18n/tr'
import { noteHz, NOTE_SECONDS, READ_SECONDS, ROUND_TRIP, singingOrder, TAKES, VOWELS } from './plan'
import { startRecording, type Recorder, type Recording } from './recorder'

export interface Take { path: string; seconds: number; hint: string; url: string; f0: number }
export const takeKey = (o: { step: number; turn: number }): string => `${o.step}:${o.turn}`
type Phase = 'idle' | 'hear' | 'open' | 'sing' | 'check'
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** the name of a step: no note names, they say nothing to people who do not make music */
const stepName = (step: number, count: number): string => (step === 0 ? tr('Lowest note') : step === count - 1 ? tr('Highest note') : trf('Note {n}', { n: step + 1 }))

/** the note as a soft voice-like tone with overtones, so that small loudspeakers can play low notes too */
async function playNote(ctx: AudioContext, midi: number, seconds: number): Promise<void> {
  if (ctx.state === 'suspended') await ctx.resume()
  const t = ctx.currentTime + 0.05
  const osc = ctx.createOscillator(), low = ctx.createBiquadFilter(), gain = ctx.createGain()
  osc.type = 'sawtooth'; osc.frequency.value = noteHz(midi)
  low.type = 'lowpass'; low.frequency.value = 900
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(0.28, t + 0.06)
  gain.gain.setValueAtTime(0.28, t + seconds - 0.2)
  gain.gain.linearRampToValueAtTime(0, t + seconds)
  osc.connect(low).connect(gain).connect(outputBus(ctx))
  osc.start(t); osc.stop(t + seconds + 0.02)
  await wait((seconds + 0.1) * 1000)
}

export function Stairs({ notes, speaking, device, takes, level, onLevel, onTake, onActive, hintText, button }: {
  notes: number[]; speaking: number; device: string; takes: Record<string, Take>; level: number
  onLevel: (p: number) => void; onTake: (key: string, r: Recording, openA: boolean) => Promise<string>; onActive: (on: boolean) => void; hintText: (hint: string) => string; button: string
}): React.ReactElement {
  const [at, setAt] = useState(0)                         // place in the order
  const [top, setTop] = useState(notes.length)            // the steps that are comfortable ("too high" makes it smaller)
  const [phase, setPhase] = useState<Phase>('idle')
  const [secs, setSecs] = useState(0)
  const [count, setCount] = useState(0)                   // the seconds until the next recording
  const [note, setNote] = useState('')                    // a message under the buttons
  const run = useRef(0)                                   // a new number ends the running loop
  const rec = useRef<Recorder | null>(null)
  const ctx = useRef<AudioContext | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const order = singingOrder(notes.length, top)
  const now = order[Math.min(at, order.length - 1)]
  const busy = phase !== 'idle'
  const mine = order.filter((o) => o.step === now.step).flatMap((o) => takes[takeKey(o)] ?? [])      // the takes of the chosen note
  const recorded = order.filter((o) => takes[takeKey(o)]).length
  const all = recorded === order.length

  const halt = useCallback((): void => {
    run.current++
    rec.current?.cancel(); rec.current = null
    void ctx.current?.close().catch(() => {}); ctx.current = null
    audio.current?.pause()
  }, [])
  useEffect(() => halt, [halt])
  useEffect(() => {
    if (phase !== 'sing') return
    const t0 = Date.now(), id = setInterval(() => setSecs((Date.now() - t0) / 1000), 100)
    return () => clearInterval(id)
  }, [phase])

  const speaker = (): AudioContext => {
    if (!ctx.current) { ctx.current = new AudioContext(contextOptions()); void applyOutput(ctx.current) }
    return ctx.current
  }
  const pause = (): void => { halt(); setPhase('idle'); onLevel(0); onActive(false) }

  /** sings from place `from` on; `only`: just the takes of this one note */
  const sing = async (from: number, only = false): Promise<void> => {
    halt()
    const me = run.current, list = order
    const gone = (): boolean => run.current !== me
    let silent = 0, again = -1                             // `again`: the place that is sung a second time because it was too soft
    setNote(''); onActive(true)
    try {
      for (let i = from; i < list.length; i++) {
        const o = list[i]
        setAt(i); setSecs(0); setPhase('hear')
        const heard = playNote(speaker(), notes[o.step], o.turn === 0 || i === from ? 1.6 : 0.8)       // from the second vowel on just a reminder
        heard.catch(() => {})
        for (let c = READ_SECONDS; c > 0; c--) {                  // the vowel stands there while the note plays
          setCount(c)
          await wait(1000)
          if (gone()) return
        }
        await heard
        if (gone()) return
        setPhase('open')
        const r = await startRecording(device, onLevel)
        if (gone()) { r.cancel(); return }
        rec.current = r
        setPhase('sing')
        await wait(NOTE_SECONDS * 1000)
        if (gone()) return
        rec.current = null
        setPhase('check'); onLevel(0)
        const hint = await onTake(takeKey(o), await r.stop(), o.turn === 0)      // the first vowel is the open one
        if (gone()) return
        silent = hint === 'empty' || hint === 'quiet' ? silent + 1 : 0
        if (silent >= 2) { setNote(tr('I could not hear you twice. Check the microphone, move closer and press Go on.')); break }
        if (hint === 'soft' && again !== i) {                    // once more, louder; the second time it is kept as it is
          again = i--
          setNote(tr('That was very soft. Once more, louder: call it out, as if to somebody across the street.'))
          await wait(600)
          if (gone()) return
          continue
        }
        setNote('')
        if (only && o.turn === TAKES - 1) break
        await wait(o.turn === TAKES - 1 ? 400 : 150)
        if (gone()) return
      }
    } catch (e) { if (!gone()) setNote(trf('The microphone could not be opened: {m}', { m: (e as Error).message })) }
    if (!gone()) pause()
  }
  const first = (step: number): number => Math.max(0, order.findIndex((o) => o.step === step))
  const tooHigh = (): void => { pause(); setTop(Math.max(1, now.step)); setAt(first(Math.max(0, now.step - 1))) }     // left out from here on
  const hearNote = async (): Promise<void> => { halt(); const me = run.current; setCount(0); setPhase('hear'); onActive(true); await playNote(speaker(), notes[now.step], 1.6); if (run.current === me) pause() }
  const hearTakes = (list = mine): void => {               // one after the other
    audio.current?.pause()
    if (!list.length) return
    const a = new Audio(list[0].url)
    void applyOutput(a)
    audio.current = a
    a.onended = () => { if (audio.current === a) hearTakes(list.slice(1)) }
    void a.play()
  }

  const vowel = tr(VOWELS[now.turn % VOWELS.length])
  const big = phase === 'hear' ? (count ? vowel : tr('Listen…')) : phase === 'open' ? vowel : phase === 'check' ? '✓' : vowel
  const next = order.findIndex((o) => !takes[takeKey(o)])
  const left = order.filter((o) => !takes[takeKey(o)]).length * ROUND_TRIP
  const bad = mine.find((t) => t.hint)

  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 235px', minWidth: 0, display: 'flex', flexDirection: 'column-reverse', gap: 6, background: 'var(--bg-panel)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
        {notes.map((n, step) => {
          const got = Array.from({ length: TAKES }, (_, turn) => takes[takeKey({ step, turn })]).filter(Boolean), poor = got.some((t) => t.hint), cur = step === now.step && step < top, off = step >= top
          return (
            <button key={step} disabled={busy || off} onClick={() => setAt(first(step))}
              title={off ? tr('Left out: too high') : tr('Choose this note to hear it or to sing it again')}
              style={{ fontFamily: 'inherit', marginLeft: `${step * (20 / Math.max(1, notes.length - 1))}%`, width: '80%', height: 34, borderRadius: 8, padding: '0 9px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, cursor: busy || off ? 'default' : 'pointer', textAlign: 'left',
                border: `1px solid ${cur ? 'var(--accent-light)' : poor ? '#eab308' : 'transparent'}`, opacity: off ? 0.4 : 1,
                background: cur ? 'var(--accent)' : got.length ? 'color-mix(in srgb, var(--green) 20%, var(--bg-tertiary))' : 'var(--bg-tertiary)', color: cur ? '#fff' : got.length ? 'var(--text-primary)' : 'var(--text-muted)' }}>
              <b style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{stepName(step, notes.length)}</b>
              <span style={{ fontSize: 11, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1, textAlign: 'right' }}>{n === speaking ? tr('your speaking voice') : ''}</span>
              <span style={{ fontSize: 11, whiteSpace: 'nowrap', flexShrink: 0 }}>
                {poor ? '⚠' : '✓'.repeat(got.length)}
              </span>
            </button>
          )
        })}
      </div>

      <div style={{ flex: '1 1 215px', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 13, textAlign: 'center', background: 'var(--bg-panel)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          {trf('Step {a} of {b}, {c}. time of {d}', { a: now.step + 1, b: Math.min(top, notes.length), c: now.turn + 1, d: TAKES })}{left > 0 ? ` · ${trf('about {n} s left', { n: left })}` : ''}
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {phase === 'hear' ? (count ? trf('Next comes this one. Read it and listen to the note, do not sing yet: {n}', { n: count }) : ' ') : phase === 'sing' ? tr('Call it out loud, as long as the bar runs:') : trf('Every note is sung on: {v}', { v: VOWELS.map((v) => tr(v)).join(', ') })}
        </div>
        <div style={{ fontSize: 46, fontWeight: 800, lineHeight: 1.1, color: phase === 'sing' ? 'var(--accent-light)' : phase === 'hear' ? 'var(--text-secondary)' : 'var(--text-primary)' }}>{big}</div>
        <div style={{ width: '100%', height: 10, borderRadius: 5, background: 'var(--bg-tertiary)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${phase === 'sing' ? Math.min(100, (secs / NOTE_SECONDS) * 100) : 0}%`, background: 'var(--accent)' }} />
        </div>
        <div style={{ width: '100%', height: 6, borderRadius: 3, background: 'var(--bg-tertiary)', overflow: 'hidden' }} title={tr('Level')}>
          <div style={{ height: '100%', width: `${Math.min(100, level * 100)}%`, background: level > 0.95 ? 'var(--red)' : 'var(--green)' }} />
        </div>
        {busy
          ? <button className="btn" onClick={pause} style={{ height: 46, padding: '0 26px', fontSize: 15, fontWeight: 700, background: 'var(--red)', color: '#fff' }}>■ {tr('Pause')}</button>
          : <button className="btn btn-primary" onClick={() => void (all ? sing(first(now.step), true) : sing(Math.max(0, next)))} style={{ height: 46, padding: '0 26px', fontSize: 15, fontWeight: 700 }}>
              {all ? `↺ ${tr('Sing this note again')}` : `● ${recorded ? tr('Go on') : tr('Start singing')}`}</button>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {!busy && <button className="btn btn-ghost" onClick={() => void hearNote()}>▶ {tr('Hear the note')}</button>}
          {!busy && mine.length > 0 && <button className="btn btn-ghost" onClick={() => hearTakes()}>▶ {tr('Hear yourself')}</button>}
          {!busy && mine.length > 0 && !all && <button className="btn btn-ghost" onClick={() => void sing(first(now.step), true)}>↺ {tr('Sing this note again')}</button>}
          {now.step > 0 && !all && <button className="btn btn-ghost" onClick={tooHigh}>{tr('Too high for me: leave out from here')}</button>}
          {!busy && top < notes.length && <button className="btn btn-ghost" onClick={() => setTop(notes.length)}>{tr('Bring back the high notes')}</button>}
        </div>
        {!busy && bad && <div style={{ fontSize: 12, color: '#eab308' }}>{hintText(bad.hint)}</div>}
        {note && <div style={{ fontSize: 12, color: '#eab308' }}>{note}</div>}
        {all && !busy && <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>{trf('All notes are recorded. Now press “{b}” on the right.', { b: button })}</div>}
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tr('Off-key does not matter: the app learns the sound of your voice, not the melody. Loud is good, but it must not hurt.')}</div>
      </div>
    </div>
  )
}
