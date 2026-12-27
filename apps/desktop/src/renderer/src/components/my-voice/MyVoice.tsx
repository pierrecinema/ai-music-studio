// My Voice: record your own voice (read a few sentences, optionally sing a few notes) and use it as a singer for the
// voice exchange (Create → Singer, Seed-VC). Layout: the gallery of the voices on top, the recording (Recording.tsx) below.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type MyVoice } from '../../lib/api'
import { tr, trf } from '../../i18n/tr'
import { askText } from '../common/AskText'
import { OnlineVoice } from './OnlineVoice'
import { Recording } from './Recording'
import { UploadVoice } from './UploadVoice'
import { sentencesFor } from './sentences'

const card: React.CSSProperties = { background: 'var(--bg-secondary)', border: '1px solid var(--border-mid)', borderRadius: 12, padding: 16 }
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
// the singing is only moved by whole octaves (a value from 1.0.158 is rounded)
const octave = (v: MyVoice): number => Math.round((v.shift ?? 0) / 12) * 12 || 0
const SLOW_PC = 'No NVIDIA graphics card: the voice exchange runs on the processor, so the sample is rough (few steps) and takes some minutes. You can keep working meanwhile.'

export function MyVoicePage(): React.ReactElement {
  const { i18n } = useTranslation()
  const sentences = sentencesFor(i18n.language)
  const [voices, setVoices] = useState<MyVoice[]>([])
  const [convert, setConvert] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [gpu, setGpu] = useState<boolean | null>(null)         // an NVIDIA card: the voice exchange needs it to be quick (null: not known yet)
  const [quick, setQuick] = useState(true)                     // a card (also AMD over Vulkan) does the voice exchange
  const [adding, setAdding] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [singMore, setSingMore] = useState<string | null>(null)   // the voice that gets more sung notes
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
  // the backend may still be starting (right after the app or an update): the voices are asked for again until it answers
  useEffect(() => {
    if (!offline) return
    const t = setInterval(refresh, 3000)
    return () => clearInterval(t)
  }, [offline, refresh])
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

  // after a training the engine measures in the background which setting is most like the recording (services/voicefit.py)
  const [fitting, setFitting] = useState<Array<{ id: string; fit: string; progress: number }>>([])
  const measured = useRef(0)
  const lookFit = useCallback((): void => {
    api.myvoice.fitting().then((r) => { if (r.jobs.length < measured.current) refresh(); measured.current = r.jobs.length; setFitting(r.jobs) }).catch(() => {})
  }, [refresh])
  useEffect(() => { if (!training) lookFit() }, [training, lookFit])
  useEffect(() => {
    if (!fitting.length) return
    const t = setInterval(lookFit, 3000)
    return () => clearInterval(t)
  }, [fitting.length, lookFit])
  const fit = (v: MyVoice): void => { void api.myvoice.fit(v.id).then(lookFit).catch((e: Error) => setMsg({ ok: false, text: e.message })) }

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
    const name = (await askText(tr('Rename this voice'), tr('New name of the voice:'), v.name))?.trim()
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
      {offline && <div style={{ fontSize: 12, color: 'var(--red)' }}>{tr('The program is still starting. Your voices appear by themselves in a moment.')}</div>}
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
              {v.fit && <span title={tr('Measured after the training: how much sung examples in this voice sound like your recording. A stranger reaches about 30 to 45 %, a good result is about 65 % or more. High singing always gets less. The best setting is used for your songs.')}> · {trf('Likeness {n} %', { n: v.fit.like })}</span>}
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
              {!v.online && <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={!!training} onClick={() => { setAdding(false); setUploading(false); setSingMore(singMore === v.id ? null : v.id) }}
                title={tr('Sing notes for this voice, about 2 minutes. The sentences are kept, and the voice is trained again. To be safe, export the voice first.')}>🎵 {tr('Add singing')}</button>}
              {!v.online && <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => void exportVoice(v)} title={tr('Save this voice as one file to copy it to another PC')}>⤓ {tr('Export')}</button>}
              {v.sample && <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={blocked(v) || !!testing || !!training} onClick={() => void test(v, true)} title={tr('Make the sample new')}>↻</button>}
              <button className="btn btn-ghost" style={{ fontSize: 11, color: 'var(--red)' }} disabled={training?.id === v.id} onClick={() => void remove(v)} title={tr('Delete this voice')}>×</button>
            </div>
            {training?.id === v.id && <div style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-tertiary)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${training.progress}%`, background: 'var(--accent)', transition: 'width .5s' }} /></div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ flex: 1 }}>{training.progress} % · {training.text}</span>
                <button className="btn btn-ghost" style={{ fontSize: 10.5 }} onClick={() => void api.myvoice.cancel(training.job)}>{tr('Cancel')}</button></div>
            </div>}
            {(() => {
              const f = fitting.find((j) => j.fit === v.id)
              if (f) return (
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', gap: 8, alignItems: 'center' }} title={tr('You can already use the voice. Songs go first: the measurement then waits.')}>
                  <span style={{ flex: 1 }}>{trf('Finding the best setting: {n} %', { n: f.progress })}</span>
                  <button className="btn btn-ghost" style={{ fontSize: 10.5 }} onClick={() => void api.myvoice.cancel(f.id).then(lookFit).catch(() => {})}>{tr('Cancel')}</button>
                </div>
              )
              return v.trained && !v.online && v.fit?.v !== 3 && !convert && quick && training?.id !== v.id
                ? <button className="btn btn-ghost" style={{ fontSize: 11, alignSelf: 'flex-start' }} onClick={() => fit(v)} title={tr('Makes a few sung examples and measures which setting sounds most like your recording. A few minutes in the background, no new recording.')}>🎯 {tr('Find the best setting')}</button>
                : null
            })()}
            {testing?.id === v.id && <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 8, alignItems: 'center' }}>{testing.text}{job && <button className="btn btn-ghost" style={{ fontSize: 10.5 }} onClick={() => void api.myvoice.cancel(job)}>{tr('Cancel')}</button>}</div>}
            {!v.online && !convert && !quick && !testing && !training && <div style={{ fontSize: 11, color: '#eab308' }}>{tr(SLOW_PC)}</div>}
            {v.online && <div style={{ fontSize: 11, color: '#eab308' }}>{tr('Online: the vocals of the song are sent to ElevenLabs and cost credits of your account.')}</div>}
            {blocked(v) && <div style={{ fontSize: 11, color: '#eab308' }}>{tr('Test sung needs the voice exchange: Settings → AI Engines → Voice exchange (and the Singer).')}</div>}
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('Use it in Create → Singer.')}</div>
          </div>
        ))}
        <button onClick={() => { setSingMore(null); setUploading(false); setAdding((a) => !a) }}
          style={{ ...card, width: 250, height: 150, borderStyle: 'dashed', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: adding ? 'var(--accent-dim)' : 'var(--bg-secondary)' }}>
          <span style={{ fontSize: 32, lineHeight: 1 }}>＋</span>{tr('Make a new voice')}
        </button>
        <button onClick={() => { setAdding(false); setSingMore(null); setUploading((u) => !u) }} style={{ ...card, width: 150, height: 150, color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: uploading ? 'var(--accent-dim)' : 'var(--bg-secondary)' }}
          title={tr('Use an audio file of a voice, without recording and training')}>
          <span style={{ fontSize: 26, lineHeight: 1 }}>🎵</span>{tr('Voice from an audio file')}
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

      {online && <OnlineVoice added={voices.flatMap((v) => [v.online_id, v.library_id].filter((x): x is string => !!x))} mine={voices.filter((v) => !v.online)} onAdded={(v) => { refresh(); setMsg({ ok: true, text: trf('The online voice “{n}” was added. Choose it in Create → Singer, or press Test sung to hear it.', { n: v.name }) }) }} />}

      {(() => {
        const v = voices.find((x) => x.id === singMore)
        return v && <Recording key={v.id} sentences={sentences} extend={v} onDone={(n) => {
          setSingMore(null); refresh()
          if (!convert && !training) void train(n)
          else setMsg({ ok: true, text: tr('The singing was added. Press Train again, so that the voice learns it.') })
        }} onCancel={() => setSingMore(null)} />
      })()}
      {uploading && <UploadVoice onCancel={() => setUploading(false)} onDone={(v, noisy) => {
        setUploading(false); refresh()
        setMsg({ ok: true, text: `${trf('The voice “{n}” is ready. Choose it in Create → Singer, or press Test sung to hear it.', { n: v.name })}${noisy ? ` ${tr('The file has hardly any quiet pauses. If there is music or noise in it, the voice will sound worse.')}` : ''}` })
      }} />}
      {adding && <Recording sentences={sentences} onDone={(v) => {
        setAdding(false); refresh()
        if (!convert && !training) void train(v)                  // the new voice is trained at once
        else setMsg({ ok: true, text: trf('The voice “{n}” is ready. Choose it in Create → Singer, or press Test sung to hear it.', { n: v.name }) })
      }} onCancel={() => setAdding(false)} />}
    </div>
  )
}
