// My Voice: record your own voice (read a few sentences, optionally sing a few notes) and use it as a singer for the
// voice exchange (Create → Singer, Seed-VC). Layout: the gallery of the voices on top, the recording below (mock-up E + B).
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type MyVoice } from '../../lib/api'
import { tr, trf } from '../../i18n/tr'
import { OnlineVoice } from './OnlineVoice'
import { inputDevices, startMonitor, startRecording, type Recorder } from './recorder'
import { sentencesFor, singHintFor } from './sentences'

interface Take { path: string; seconds: number; hint: string; url: string }
const MIN_TAKES = 4                      // sentences needed before the voice can be made (about 20 s)
const BARS = 96

const card: React.CSSProperties = { background: 'var(--bg-secondary)', border: '1px solid var(--border-mid)', borderRadius: 12, padding: 16 }
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
// the singing is only moved by whole octaves (a value from 1.0.158 is rounded)
const octave = (v: MyVoice): number => Math.round((v.shift ?? 0) / 12) * 12 || 0
const SLOW_PC = 'No NVIDIA graphics card: the voice exchange runs on the processor, so the sample is rough (few steps) and takes some minutes. You can keep working meanwhile.'
const HINTS: Record<string, string> = {
  clipped: 'Too loud: move away from the microphone or turn the input level down, then record it again.',
  quiet: 'Too quiet: speak closer to the microphone or turn the input level up, then record it again.',
  noisy: 'The room is loud: close the window, switch off fans and music, then record it again.',
}

export function MyVoicePage(): React.ReactElement {
  const { i18n } = useTranslation()
  const sentences = sentencesFor(i18n.language)
  const [voices, setVoices] = useState<MyVoice[]>([])
  const [convert, setConvert] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [gpu, setGpu] = useState<boolean | null>(null)         // an NVIDIA card: the voice exchange needs it to be quick (null: not known yet)
  const [quick, setQuick] = useState(true)                     // a card (also AMD over Vulkan) does the voice exchange
  const [adding, setAdding] = useState(false)
  const [online, setOnline] = useState(false)                  // the panel of the online voice (ElevenLabs)
  const [playing, setPlaying] = useState<string | null>(null)
  const [testing, setTesting] = useState<{ id: string; text: string } | null>(null)
  const [job, setJob] = useState<string | null>(null)
  const [training, setTraining] = useState<{ id: string; job: string; text: string; progress: number } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const refresh = useCallback(() => {
    api.myvoice.list().then((r) => { setVoices(r.voices); setConvert(r.convert); setQuick(r.quick !== false); setOffline(false) }).catch(() => setOffline(true))
  }, [])
  useEffect(() => { refresh() }, [refresh])
  useEffect(() => { api.system.capabilities().then((c) => setGpu(!!c.machine.cuda)).catch(() => setGpu(null)) }, [])
  const local = voices.some((v) => !v.online)
  // the voice exchange is loaded in the background while the page is open: the sample then starts at once
  useEffect(() => { if (local && !convert && gpu) void api.myvoice.warmup().catch(() => {}) }, [local, convert, gpu])
  useEffect(() => () => { void import('../../audio/engine').then((m) => m.stopPreview()) }, [])

  // the training runs in the engine: it goes on when this page is left, and the page finds it again
  const watching = useRef<string | null>(null)
  const follow = useCallback(async (id: string, jobId: string): Promise<void> => {
    if (watching.current === jobId) return
    watching.current = jobId
    setTraining({ id, job: jobId, text: tr('Starting…'), progress: 0 })
    try {
      while (watching.current === jobId) {
        const j = await api.myvoice.job(jobId)
        if (watching.current !== jobId) return
        if (j.status !== 'running') {
          setTraining(null); refresh()
          if (j.status === 'done') setMsg({ ok: true, text: tr('The voice is trained. Press Test sung to hear it, or make a song with it.') })
          else if (j.status !== 'cancelled') setMsg({ ok: false, text: tr(j.error ?? 'The training failed.') })
          break
        }
        const rest = j.left == null ? '' : ` · ${j.left > 45 ? trf('about {n} min left', { n: Math.max(1, Math.round(j.left / 60)) }) : tr('less than a minute left')}`
        setTraining({ id, job: jobId, text: `${tr(j.text)}${rest}`, progress: j.progress })
        await new Promise((r) => setTimeout(r, 1000))
      }
    } catch (e) { setTraining(null); setMsg({ ok: false, text: (e as Error).message }) }
    if (watching.current === jobId) watching.current = null
  }, [refresh])
  useEffect(() => {
    api.myvoice.training().then(({ job: j }) => { if (j) void follow(j.train, j.id) }).catch(() => {})
    return () => { watching.current = null }
  }, [follow])
  const train = async (v: MyVoice): Promise<void> => {
    setMsg(null)
    try { const { jobId } = await api.myvoice.train(v.id); void follow(v.id, jobId) } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
  }

  const blocked = (v: MyVoice): boolean => !v.online && !!convert       // an online voice does not need the voice exchange

  const listen = (key: string, file: string | null | undefined): void => {
    void import('../../audio/engine').then(async (m) => {
      if (playing === key || !file) { m.stopPreview(); setPlaying(null); return }
      setPlaying(key)
      const r = await m.previewSample(file)
      if (!r) { setPlaying(null); return }
      void r.ended.then(() => setPlaying((cur) => (cur === key ? null : cur)))
    })
  }

  const remove = async (v: MyVoice): Promise<void> => {
    if (!window.confirm(trf(v.online ? 'Remove the online voice “{n}” from this list? It stays in your ElevenLabs account.' : 'Delete the voice “{n}”? Its recording is removed from this PC.', { n: v.name }))) return
    try { await api.myvoice.remove(v.id); refresh() } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
  }

  const setPitch = async (v: MyVoice, shift: number): Promise<void> => {
    if (shift < -12 || shift > 12) return
    try { await api.myvoice.setPitch(v.id, shift); refresh() } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
  }
  const renameVoice = async (v: MyVoice): Promise<void> => {
    const name = window.prompt(tr('New name of the voice:'), v.name)?.trim()
    if (!name || name === v.name) return
    try { await api.myvoice.rename(v.id, name); refresh() } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
  }
  const exportVoice = async (v: MyVoice): Promise<void> => {
    setMsg(null)
    const path = await window.api.dialog.saveMyVoice?.(`${v.name}.amsvoice`)
    if (!path) return
    try { await api.myvoice.exportVoice(v.id, path); setMsg({ ok: true, text: trf('Saved: {p}. Copy this file to the other PC and import it there.', { p: path }) }) }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
  }
  const importVoice = async (): Promise<void> => {
    setMsg(null)
    const path = await window.api.dialog.openMyVoice?.()
    if (!path) return
    try { const v = await api.myvoice.importVoice(path); refresh(); setMsg({ ok: true, text: trf('The voice “{n}” was imported.', { n: v.name }) }) }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
  }

  // `again`: make the sample new; otherwise the stored one is played (nothing is computed)
  const test = async (v: MyVoice, again = false): Promise<void> => {
    setMsg(null)
    if (v.sample && !again) { listen(`test:${v.id}`, v.sample); return }
    try {
      const { jobId } = await api.myvoice.test(v.id, quick ? 20 : 4)
      setJob(jobId)
      const t0 = Date.now()
      setTesting({ id: v.id, text: tr('Starting…') })
      for (;;) {
        await new Promise((r) => setTimeout(r, 1000))
        const j = await api.myvoice.job(jobId)
        if (j.status === 'running') { setTesting({ id: v.id, text: `${tr(j.text)} · ${Math.round((Date.now() - t0) / 1000)} s` }); continue }
        setTesting(null); setJob(null)
        if (j.status === 'done' && j.result) { refresh(); listen(`test:${v.id}`, j.result.file) }
        else setMsg({ ok: false, text: j.error ?? tr('The test failed.') })
        break
      }
    } catch (e) { setTesting(null); setMsg({ ok: false, text: (e as Error).message }) }
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '20px 26px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', margin: 0, flex: 1 }}>{tr('My Voices')}</h1>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{tr('Only your own voice, or a voice you have the permission to use.')}</span>
      </div>
      {offline && <div style={{ fontSize: 12, color: 'var(--red)' }}>{tr('The program is still starting. Try again in a moment.')}</div>}
      {convert && <div style={{ fontSize: 12, color: '#eab308' }}>{tr(convert)} {tr('You can record your voice now; it can be used as soon as the voice exchange is installed.')}</div>}
      {msg && <div style={{ fontSize: 12, color: msg.ok ? 'var(--green)' : 'var(--red)', wordBreak: 'break-word' }}>{msg.text}</div>}

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {voices.map((v) => (
          <div key={v.id} style={{ ...card, width: 250, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🎤</div>
              <b style={{ fontSize: 14, color: 'var(--text-primary)', minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={v.name}>{v.name}</b>
              <button className="btn btn-ghost" style={{ fontSize: 12, padding: '2px 7px' }} onClick={() => void renameVoice(v)} title={tr('Rename this voice')}>✎</button>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {v.online ? '☁ ElevenLabs' : mmss(v.seconds ?? 0)}{v.sung ? ` · ${tr('with sung notes')}` : ''}
              {v.trained ? <b style={{ color: 'var(--green)', whiteSpace: 'nowrap' }}> ✓ {tr('trained')}</b> : null}
              {v.created ? <><br />{tr('Made')} {v.created}</> : null}
            </div>
            <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', gap: 6, alignItems: 'center' }} title={tr('The song is first sung by a model singer of this type. A wrong type sounds squeaky or too deep.')}>{tr('Voice type')}
              <select value={v.gender === 'male' || v.gender === 'female' ? v.gender : ''} style={{ fontSize: 11.5 }}
                onChange={(e) => void api.myvoice.setGender(v.id, e.target.value).then(refresh).catch((er: Error) => setMsg({ ok: false, text: er.message }))}>
                {v.gender !== 'male' && v.gender !== 'female' && <option value="">–</option>}
                <option value="male">{tr('Male voice')}</option>
                <option value="female">{tr('Female voice')}</option>
              </select>
            </label>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', gap: 6, alignItems: 'center' }}
              title={tr('Moves the singing by a whole octave (12 semitones): smaller steps would be out of key with the music. For a voice that sounds far too high or too deep. Then make the sample new (↻).')}>
              {tr('Pitch')}
              <button className="btn btn-ghost" style={{ fontSize: 12, padding: '0 8px' }} onClick={() => void setPitch(v, octave(v) - 12)}>−</button>
              <b style={{ minWidth: 38, textAlign: 'center', color: 'var(--text-primary)' }}>{octave(v) > 0 ? '+' : ''}{octave(v)} {tr('st')}</b>
              <button className="btn btn-ghost" style={{ fontSize: 12, padding: '0 8px' }} onClick={() => void setPitch(v, octave(v) + 12)}>+</button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {!v.online && <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => listen(`rec:${v.id}`, v.demo)} title={tr('Hear your recording')}>{playing === `rec:${v.id}` ? '■' : '▶'} {tr('My recording')}</button>}
              <button className="btn btn-primary" style={{ fontSize: 11 }} disabled={blocked(v) || !!testing || !!training} onClick={() => void test(v)}
                title={v.online ? tr('Sends a 10 second sung example to ElevenLabs (costs a few credits). The result is stored: listening again is free.') : convert ? tr(convert) : !quick ? tr(SLOW_PC) : tr('A short sung sample turned into your voice: to hear what the voice can do')}>
                {testing?.id === v.id ? '…' : playing === `test:${v.id}` ? '■' : '▶'} {tr('Test sung')}
              </button>
              {!v.online && <button className={v.trained ? 'btn btn-ghost' : 'btn btn-primary'} style={{ fontSize: 11 }} disabled={blocked(v) || !!testing || !!training} onClick={() => void train(v)}
                title={tr('The voice exchange learns your voice from your recording: it then sounds much more like you. Once per voice, a few minutes, on this PC. No new recording is needed.')}>🎓 {v.trained ? tr('Train again') : tr('Train the voice')}</button>}
              {!v.online && <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => void exportVoice(v)} title={tr('Save this voice as one file to copy it to another PC')}>⤓ {tr('Export')}</button>}
              {v.sample && <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={blocked(v) || !!testing || !!training} onClick={() => void test(v, true)} title={tr('Make the sample new')}>↻</button>}
              <button className="btn btn-ghost" style={{ fontSize: 11, color: 'var(--red)' }} disabled={training?.id === v.id} onClick={() => void remove(v)} title={tr('Delete this voice')}>×</button>
            </div>
            {training?.id === v.id && <div style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-tertiary)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${training.progress}%`, background: 'var(--accent)', transition: 'width .5s' }} /></div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ flex: 1 }}>{training.progress} % · {training.text}</span>
                <button className="btn btn-ghost" style={{ fontSize: 10.5 }} onClick={() => void api.myvoice.cancel(training.job)}>{tr('Cancel')}</button></div>
            </div>}
            {testing?.id === v.id && <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 8, alignItems: 'center' }}>{testing.text}{job && <button className="btn btn-ghost" style={{ fontSize: 10.5 }} onClick={() => void api.myvoice.cancel(job)}>{tr('Cancel')}</button>}</div>}
            {!v.online && !convert && !quick && !testing && !training && <div style={{ fontSize: 11, color: '#eab308' }}>{tr(SLOW_PC)}</div>}
            {v.online && <div style={{ fontSize: 11, color: '#eab308' }}>{tr('Online: the vocals of the song are sent to ElevenLabs and cost credits of your account.')}</div>}
            {blocked(v) && <div style={{ fontSize: 11, color: '#eab308' }}>{tr('Test sung needs the voice exchange: Settings → AI Engines → Voice exchange (and the Singer).')}</div>}
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('Use it in Create → Singer.')}</div>
          </div>
        ))}
        <button onClick={() => setAdding((a) => !a)}
          style={{ ...card, width: 250, height: 150, borderStyle: 'dashed', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: adding ? 'var(--accent-dim)' : 'var(--bg-secondary)' }}>
          <span style={{ fontSize: 32, lineHeight: 1 }}>＋</span>{tr('Make a new voice')}
        </button>
        <button onClick={() => void importVoice()} style={{ ...card, width: 150, height: 150, color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          title={tr('Read a voice file (.amsvoice) made on another PC')}>
          <span style={{ fontSize: 26, lineHeight: 1 }}>⤒</span>{tr('Import a voice file…')}
        </button>
        <button onClick={() => setOnline((o) => !o)} style={{ ...card, width: 150, height: 150, color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: online ? 'var(--accent-dim)' : 'var(--bg-secondary)' }}
          title={tr('Optional: use a voice of your own ElevenLabs account. Quick on every PC, but online and paid.')}>
          <span style={{ fontSize: 26, lineHeight: 1 }}>☁</span>{tr('Online voice (ElevenLabs)')}
        </button>
      </div>

      {online && <OnlineVoice added={voices.flatMap((v) => (v.online_id ? [v.online_id] : []))} onAdded={(v) => { refresh(); setMsg({ ok: true, text: trf('The online voice “{n}” was added. Choose it in Create → Singer, or press Test sung to hear it.', { n: v.name }) }) }} />}

      {adding && <Recording sentences={sentences} lang={i18n.language} onDone={(v) => {
        setAdding(false); refresh()
        if (!convert && !training) void train(v)                  // the new voice is trained at once
        else setMsg({ ok: true, text: trf('The voice “{n}” is ready. Choose it in Create → Singer, or press Test sung to hear it.', { n: v.name }) })
      }} onCancel={() => setAdding(false)} />}
    </div>
  )
}

// ── the recording ─────────────────────────────────────────────────────────────────────────────────────────────

function Recording({ sentences, lang, onDone, onCancel }: { sentences: string[]; lang: string; onDone: (v: MyVoice) => void; onCancel: () => void }): React.ReactElement {
  const [name, setName] = useState(() => tr('My voice'))
  const [gender, setGender] = useState('')
  const [devices, setDevices] = useState<Array<{ id: string; label: string }>>([])
  const [device, setDevice] = useState('')
  const [step, setStep] = useState(0)                                   // 0..n-1 sentences, n = the optional notes
  const [takes, setTakes] = useState<Record<number, Take>>({})
  const [recording, setRecording] = useState(false)
  const [bars, setBars] = useState<number[]>(() => new Array(BARS).fill(0))
  const [level, setLevel] = useState(0)
  const [secs, setSecs] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mic, setMic] = useState<'opening' | 'ok' | 'silent' | 'error'>('opening')   // the microphone check before recording
  const [micError, setMicError] = useState('')
  const rec = useRef<Recorder | null>(null)
  const t0 = useRef(0)
  const audio = useRef<HTMLAudioElement | null>(null)
  const n = sentences.length
  const isSing = step === n
  const take = takes[step]

  useEffect(() => { void inputDevices().then(setDevices) }, [])
  useEffect(() => () => { rec.current?.cancel(); audio.current?.pause() }, [])
  useEffect(() => {
    if (!recording) return
    const id = setInterval(() => setSecs((Date.now() - t0.current) / 1000), 200)
    return () => clearInterval(id)
  }, [recording])

  // while nothing is recorded, the chosen microphone is listened to: the meter moves, so you see that it works
  useEffect(() => {
    if (recording) return
    let stop: (() => void) | null = null, dead = false, heard = false
    setMic('opening'); setMicError('')
    const timer = setTimeout(() => { if (!heard && !dead) setMic('silent') }, 3000)
    startMonitor(device, (p) => {
      setLevel(p)
      if (p > 0.01 && !heard) { heard = true; setMic('ok') }
    }).then((s) => { if (dead) s(); else { stop = s; void inputDevices().then(setDevices) } })
      .catch((e: Error) => { if (!dead) { setMic('error'); setMicError(e.message) } })
    return () => { dead = true; clearTimeout(timer); stop?.(); setLevel(0) }
  }, [device, recording])

  const start = async (): Promise<void> => {
    setError('')
    try {
      setBars(new Array(BARS).fill(0)); setSecs(0)
      rec.current = await startRecording(device, (p) => { setLevel(p); setBars((b) => [...b.slice(1), p]) })
      t0.current = Date.now()
      setRecording(true)
      void inputDevices().then(setDevices)                             // now the names are known
    } catch (e) { setError(trf('The microphone could not be opened: {m}', { m: (e as Error).message })) }
  }
  const stop = async (): Promise<void> => {
    const r = rec.current
    if (!r) return
    rec.current = null
    setRecording(false); setLevel(0); setBusy(true)
    try {
      const out = await r.stop()
      if (out.seconds < 0.8) { setError(tr('That was too short: record it again.')); return }
      const path = await window.api.files.saveTemp(out.wav, `my-voice-${Date.now()}.wav`)
      let hint = ''
      try { hint = (await api.myvoice.check(path)).hint } catch { /* the check is only a help */ }
      const url = URL.createObjectURL(new Blob([out.wav as BlobPart], { type: 'audio/wav' }))
      setTakes((t) => { if (t[step]) URL.revokeObjectURL(t[step].url); return { ...t, [step]: { path, seconds: out.seconds, hint, url } } })
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const play = (): void => {
    if (!take) return
    audio.current?.pause()
    audio.current = new Audio(take.url)
    void audio.current.play()
  }

  const done = sentences.map((_, i) => takes[i]).filter(Boolean) as Take[]
  const total = done.reduce((s, t) => s + t.seconds, 0)
  const ready = done.length >= MIN_TAKES && total >= 12 && !recording && !busy && name.trim().length > 0

  const create = async (): Promise<void> => {
    setBusy(true); setError('')
    try {
      const v = await api.myvoice.create({ name: name.trim(), speech: done.map((t) => t.path), sung: takes[n] ? [takes[n].path] : [], gender })
      onDone(v)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div style={{ ...card, display: 'flex', gap: 22, flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 480px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', margin: 0, flex: 1 }}>{tr('New voice: read the sentences')}</h2>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{isSing ? tr('Optional: a few notes') : trf('Sentence {a} of {b}', { a: step + 1, b: n })}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {Array.from({ length: n + 1 }, (_, i) => (
            <button key={i} onClick={() => !recording && setStep(i)} title={i === n ? tr('A few sung notes (optional)') : sentences[i]}
              style={{ width: i === step ? 22 : 12, height: 12, borderRadius: 6, border: '1px solid var(--border-mid)', cursor: 'pointer', padding: 0,
                background: takes[i] ? (takes[i].hint ? '#eab308' : 'var(--green)') : i === step ? 'var(--accent)' : 'var(--bg-tertiary)' }} />
          ))}
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{isSing ? tr('Sing a few notes. It helps a lot for singing, but you can skip it.') : tr('Read this sentence aloud in your normal voice:')}</div>
        <div style={{ fontSize: 26, lineHeight: 1.3, fontWeight: 600, color: 'var(--text-primary)', minHeight: 70 }}>{isSing ? singHintFor(lang) : sentences[step]}</div>
        <div style={{ height: 64, borderRadius: 8, background: 'var(--bg-tertiary)', display: 'flex', alignItems: 'center', gap: 2, padding: '0 10px', overflow: 'hidden' }}>
          {bars.map((b, i) => <i key={i} style={{ width: 3, flexShrink: 0, borderRadius: 2, background: b > 0.95 ? 'var(--red)' : 'var(--accent-light)', height: Math.max(3, Math.min(54, b * 120)) }} />)}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={() => void (recording ? stop() : start())} disabled={busy} title={recording ? tr('Stop') : tr('Record')}
            style={{ width: 52, height: 52, borderRadius: '50%', border: '4px solid rgba(255,255,255,.25)', background: 'var(--red)', color: '#fff', fontSize: 18, cursor: 'pointer' }}>{recording ? '■' : '●'}</button>
          <span style={{ fontSize: 12, color: recording ? 'var(--red)' : 'var(--text-secondary)', minWidth: 80 }}>{recording ? `${tr('Recording')} ${secs.toFixed(1)} s` : take ? `${take.seconds.toFixed(1)} s` : tr('Press the red button')}</span>
          <button className="btn btn-ghost" disabled={!take || recording} onClick={play}>▶ {tr('Listen')}</button>
          <span style={{ flex: 1 }} />
          <button className="btn btn-ghost" disabled={step === 0 || recording} onClick={() => setStep(step - 1)}>←</button>
          <button className="btn btn-primary" disabled={isSing || recording} onClick={() => setStep(step + 1)}>{step === n - 1 ? tr('Sing a few notes →') : tr('Next sentence →')}</button>
        </div>
        {take?.hint && <div style={{ fontSize: 12, color: '#eab308' }}>{tr(HINTS[take.hint] ?? '')}</div>}
        {error && <div style={{ fontSize: 12, color: 'var(--red)', wordBreak: 'break-word' }}>{error}</div>}
      </div>

      <div style={{ flex: '0 0 250px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>{tr('Microphone')}
          <select value={device} onChange={(e) => setDevice(e.target.value)} disabled={recording}>
            <option value="">{tr('Default input (Settings → Audio)')}</option>
            {devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
        <div style={{ height: 10, borderRadius: 5, background: 'var(--bg-tertiary)', overflow: 'hidden' }} title={tr('Level')}>
          <div style={{ height: '100%', width: `${Math.min(100, level * 100)}%`, background: 'linear-gradient(90deg, var(--green), #eab308 80%, var(--red))', transition: 'width .08s' }} />
        </div>
        <div style={{ fontSize: 12, fontWeight: 600, color: mic === 'ok' ? 'var(--green)' : mic === 'opening' ? 'var(--text-muted)' : '#eab308' }}>
          {recording ? '' : mic === 'ok' ? `● ${tr('The microphone works: speak and watch the meter.')}` : mic === 'opening' ? tr('Opening the microphone…')
            : mic === 'silent' ? tr('No signal yet: speak, check that the microphone is not muted, or choose another one.') : trf('The microphone could not be opened: {m}', { m: micError })}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tr('Quiet room, the microphone about a hand away, and the level in the green part.')}</div>
        <hr style={{ border: 0, borderTop: '1px solid var(--border-mid)', width: '100%' }} />
        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>{tr('Name of the voice')}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>{tr('Voice type')}
          <select value={gender} onChange={(e) => setGender(e.target.value)} title={tr('The music model sings the song with a voice of the same type first, so that the change stays natural.')}>
            <option value="">{tr('Find out from the recording')}</option>
            <option value="female">{tr('Female voice')}</option>
            <option value="male">{tr('Male voice')}</option>
          </select>
        </label>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{trf('{a} sentences recorded · {s} s', { a: done.length, s: Math.round(total) })}<br />{trf('At least {m} sentences; about 30 seconds is best.', { m: MIN_TAKES })}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('The recordings stay on your PC. Please record only your own voice, or a voice you have the permission to use.')}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" disabled={recording || busy} onClick={onCancel}>{tr('Cancel')}</button>
          <button className="btn btn-primary" style={{ flex: 1 }} disabled={!ready} onClick={() => void create()}>{busy ? tr('Working…') : tr('Make the voice')}</button>
        </div>
      </div>
    </div>
  )
}
