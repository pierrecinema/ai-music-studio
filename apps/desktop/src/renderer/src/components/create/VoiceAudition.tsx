// Under a finished take and in the Library (for every song kept there): "Hear the voices" sings an excerpt (about 12 s, the part with the most singing) of the song with
// every voice of the Vocal Editor, one after the other; the clips appear as they are ready and can be played right away.
// "Sing the whole song" makes the full song with that voice (saved in the Library). The jobs run on in the backend when the page
// is left: they are remembered per song, so everything is there again when it is opened the next time.
import React, { useEffect, useRef, useState } from 'react'
import { api, type MusicJob, type MusicResult } from '../../lib/api'
import { tr, trf } from '../../i18n/tr'
import { voiceText } from '../../lib/voiceText'
import { ExcerptPicker } from './ExcerptPicker'
import { clockOf, type Range } from './excerptRange'
import { TakeRow } from './TakeRow'
import { DuetVoices } from './DuetVoices'

type Clip = MusicResult & { voice?: string; voice_name?: string; preview?: boolean; start?: number }
type Full = { state: 'working' | 'done' | 'error'; clip?: Clip; msg?: string; text?: string }
type Memory = { jobId: string | null; startedAt: number; marks: number[]; full: Record<string, string>; range?: Range | null }      // full: voice -> job
const memory = new Map<string, Memory>()
const remembered = (path: string): Memory => {
  let m = memory.get(path)
  if (!m) { m = { jobId: null, startedAt: 0, marks: [], full: {} }; memory.set(path, m) }
  return m
}

type SingerVoice = { id: string; name: string; singer?: string; description: string; gender: string; own?: boolean; online?: string }
const KEY = 'ams-audition-voices-2'
const MANY = 5            // from here on a note says that it takes long
/** the voices ticked last time (null = never chosen) */
function savedChoice(): string[] | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : null } catch { return null }
}
const voiceLabel = (v: SingerVoice): string => v.online ? `☁ ${v.singer ?? v.name} (ElevenLabs)` : `${v.singer ?? v.name}${v.id.endsWith('-2') ? ' 2' : ''} · ${v.description}`

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export function VoiceAudition({ path, libraryId, title, folded }: { path: string; libraryId?: string | null; title: string; folded?: boolean }): React.ReactElement {
  const mem = useRef(remembered(path)).current
  const [jobId, setJobId] = useState<string | null>(mem.jobId)
  const [job, setJob] = useState<MusicJob | null>(null)
  const [error, setError] = useState('')
  const [full, setFull] = useState<Record<string, Full>>({})
  const [card, setCard] = useState<'' | 'install' | 'failed'>('')      // what an AMD card still needs
  const [voices, setVoices] = useState<SingerVoice[]>([])
  const [chosen, setChosen] = useState<string[] | null>(savedChoice)    // null = not chosen yet
  const [open, setOpen] = useState<boolean | null>(null)               // the list of voices; null = open only while none is ticked
  // `folded`: under a new take there is only one small button, unless voices of this song are being made or were made already
  const [shown, setShown] = useState(!folded || !!mem.jobId || Object.keys(mem.full).length > 0)
  const [range, setRange] = useState<Range | null>(mem.range ?? null)  // the marked part; null = the part with the most singing
  const [steps, setSteps] = useState<number>(() => { try { return Number(localStorage.getItem('ams-audition-steps')) || 25 } catch { return 25 } })
  const alive = useRef(true)
  // time display: when the job started, and when each clip was finished (the first clip also holds the one-time vocal separation)
  const [now, setNow] = useState(Date.now())
  const startedAt = useRef(mem.startedAt)
  const marks = useRef<number[]>(mem.marks)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    let gone = false
    const load = (): void => {                    // again while the backend is still starting
      api.singer.builtin().then((b) => { if (!gone) { setVoices((b.voices ?? []) as SingerVoice[]); setCard(b.card ?? '') } })
        .catch(() => { if (!gone) t = setTimeout(load, 3000) })
    }
    load()
    return () => { gone = true; clearTimeout(t) }
  }, [])
  const ids = voices.map((v) => v.id)
  // never all voices unasked: before the first choice only the own voice, if there is exactly one, else none
  const mine = voices.filter((v) => v.own && !v.online).map((v) => v.id)
  const picked = chosen === null ? (mine.length === 1 ? mine : []) : chosen.filter((x) => ids.includes(x))
  const groups: Array<[string, SingerVoice[]]> = [
    ['My voices', [...voices.filter((v) => v.own && !v.online), ...voices.filter((v) => v.online)]],
    ['Women', voices.filter((v) => !v.own && v.gender === 'female')],
    ['Men', voices.filter((v) => !v.own && v.gender !== 'female')]
  ]
  const nameOf = (id: string): string => { const v = voices.find((x) => x.id === id); return v ? v.singer ?? v.name : id }
  const choose = (next: string[]): void => {
    setChosen(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* the choice is just not remembered */ }
  }
  useEffect(() => {
    alive.current = true
    for (const [v, id] of Object.entries(mem.full)) void followFull(v, id)      // whole songs started before the page was left
    return () => { alive.current = false }
  }, [])

  // follow the audition job
  useEffect(() => {
    if (!jobId) return
    let stop = false
    void (async () => {
      while (!stop && alive.current) {
        try {
          const j = await api.music.job(jobId)
          if (stop || !alive.current) return
          setJob(j)
          if (j.status === 'done' || j.status === 'error' || j.status === 'cancelled') return
        } catch { /* the backend is busy: ask again */ }
        await sleep(3000)
      }
    })()
    return () => { stop = true }
  }, [jobId])

  const start = async (): Promise<void> => {
    setError(''); setJob(null)
    startedAt.current = mem.startedAt = Date.now(); marks.current = mem.marks = []
    try {
      const r = await api.music.revoice({ audio_file: path, mode: 'preview', voices: picked, title, library_id: libraryId ?? null, steps, region: range })
      mem.jobId = r.jobId; setJobId(r.jobId)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  const stop = async (): Promise<void> => { if (jobId) await api.music.cancel(jobId).catch(() => undefined) }

  const followFull = async (v: string, id: string): Promise<void> => {
    setFull((f) => ({ ...f, [v]: { state: 'working' } }))
    for (;;) {
      const j = await api.music.job(id).catch(() => null)
      if (!alive.current) return
      if (j?.status === 'done' && j.results[0]) { setFull((f) => ({ ...f, [v]: { state: 'done', clip: j.results[0] as Clip } })); return }
      if (j && (j.status === 'error' || j.status === 'cancelled' || j.status === 'done')) {
        delete mem.full[v]
        setFull((f) => ({ ...f, [v]: { state: 'error', msg: j.error || j.warnings?.[0] || j.stage_text || '' } })); return
      }
      if (j) setFull((f) => ({ ...f, [v]: { state: 'working', text: j.stage_text && voiceText(j.stage_text) } }))
      await sleep(3000)
      if (!alive.current) return
    }
  }
  const singFull = async (v: string, duet?: { parts: string[]; man: string; woman: string }): Promise<void> => {
    setFull((f) => ({ ...f, [v]: { state: 'working' } }))
    try {
      const r = await api.music.revoice({ audio_file: path, voices: duet ? [] : [v], mode: 'full', title, library_id: libraryId ?? null, steps, ...duet })
      mem.full[v] = r.jobId
      if (alive.current) void followFull(v, r.jobId)
    } catch (e) { setFull((f) => ({ ...f, [v]: { state: 'error', msg: e instanceof Error ? e.message : String(e) } })) }
  }
  const stopFull = async (v: string): Promise<void> => { if (mem.full[v]) await api.music.cancel(mem.full[v]).catch(() => undefined) }

  const done = job?.progress?.done ?? 0
  useEffect(() => { while (marks.current.length < done) marks.current.push(Date.now()) }, [done])
  useEffect(() => {
    if (!jobId || !(job ? job.status === 'queued' || job.status === 'running' : true)) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [jobId, job])
  const clock = (ms: number): string => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
  // the time left is only known from the second clip on: the first one holds the separation
  const timeInfo = (): string => {
    if (!startedAt.current) return ''
    const m = marks.current
    const sinceLast = now - (m.length ? m[m.length - 1] : startedAt.current)
    let text = `${clock(sinceLast)}`
    const total = job?.progress?.total ?? 0
    if (m.length >= 2 && total > m.length) {
      const per = (m[m.length - 1] - m[0]) / (m.length - 1)
      text += ` · ${tr('about')} ${clock(per * (total - m.length) - sinceLast)} ${tr('left')}`
    } else if (m.length < 2) text += ` · ${tr('the first clip takes longer (vocal separation)')}`
    return ` · ${text}`
  }
  const running = job ? job.status === 'queued' || job.status === 'running' : !!jobId
  const clips = (job?.results ?? []) as Clip[]
  // the whole song with one voice: under its excerpt, or on its own when it was started without one
  const fullRows = (v: string): React.ReactElement | null => {
    const f = full[v]
    if (!f) return null
    return (
      <>
        {f.state === 'working' && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '2px 8px', color: 'var(--text-muted)' }}>
            <span>{f.text || tr('Singing the whole song…')}</span>
            <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => void stopFull(v)}>■ {tr('Stop')}</button>
          </div>
        )}
        {f.state === 'error' && <div style={{ color: 'var(--red)', padding: '2px 8px' }}>{f.msg}</div>}
        {f.state === 'done' && f.clip && (
          <TakeRow path={f.clip.audio_file} name={<span>✓ {f.clip.title ?? ''}</span>} meta={tr('saved in the Library')}
            actions={<button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => window.api.shell.openPath(f.clip!.audio_file)}>⋯</button>} />
        )}
      </>
    )
  }
  const only = picked.length === 1 ? picked[0] : ''
  const toggle = folded && !running && (
    <button className="btn btn-ghost" style={{ fontSize: 11 }} aria-expanded={shown} onClick={() => setShown(!shown)}
      title={tr('Let the song be sung by your own or another voice')}>🎤 {tr('Change the voice')} {shown ? '▴' : '▾'}</button>
  )
  if (!shown) return <div style={{ margin: '2px 0 6px 8px' }}>{toggle}</div>
  return (
    <div style={{ margin: '2px 0 6px 8px', fontSize: 11 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {toggle}
        {!running && (
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => void start()} disabled={picked.length === 0}
            title={tr('Sings a short excerpt (about 12 seconds, the part with the most singing) with every ticked voice, one after the other. Play the clips as they appear; the whole song comes with one more click.')}>
            🎤 {picked.length === 0 ? tr('Choose a voice first') : `${tr('Excerpt with')} ${picked.length === 1 ? nameOf(picked[0]) : `${picked.length} ${tr('voices')}`}`}
          </button>
        )}
        {!running && only && !clips.some((c) => c.voice === only) && (
          <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={full[only]?.state === 'working'} onClick={() => void singFull(only)}
            title={tr('Make the whole song with this voice. It is saved in the Library.')}>🎤 {tr('Whole song with')} {nameOf(only)}</button>
        )}
        {!running && (
          <label style={{ display: 'flex', gap: 4, alignItems: 'center', color: 'var(--text-muted)' }} title={tr('How carefully the voice is made. Best sounds closest to the voice; without a graphics card the excerpts are always made with Fast.')}>
            {tr('Voice exchange quality')}
            <select value={steps} style={{ fontSize: 11 }} onChange={(e) => { const n = Number(e.target.value); setSteps(n); try { localStorage.setItem('ams-audition-steps', String(n)) } catch { /* not remembered */ } }}>
              <option value={10}>{tr('Fast')}</option><option value={25}>{tr('Normal')}</option><option value={40}>{tr('Best (slower)')}</option>
            </select>
          </label>
        )}
        {running && (
          <>
            <span style={{ color: 'var(--text-muted)' }}>{job?.stage_text ? voiceText(job.stage_text) : tr('Starting')}{job?.progress ? ` (${job.progress.done}/${job.progress.total})` : ''}{timeInfo()}</span>
            <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => void stop()}>■ {tr('Stop')}</button>
          </>
        )}
        {job?.status === 'error' && <span style={{ color: 'var(--red)' }}>{job.error}</span>}
        {error && <span style={{ color: 'var(--red)' }}>{error}</span>}
      </div>
      {!running && card && (
        <div style={{ color: 'var(--yellow)', padding: '2px 0' }}>
          {card === 'install' ? tr('Much faster with your AMD graphics card: Settings → AI Engines, tick Voice exchange and press Install selected (3.1 GB, once).')
            : tr('The graphics card stopped twice during the voice exchange, so the processor does it (slow). To try the card again: Settings → AI Engines, tick Voice exchange and press Install selected.')}
        </div>
      )}
      {!running && <DuetVoices libraryId={libraryId} voices={voices} label={(v) => voiceLabel(v as SingerVoice)} busy={full.duet?.state === 'working'} onSing={(parts, man, woman) => void singFull('duet', { parts, man, woman })} />}
      {!running && <ExcerptPicker path={path} range={range} onChange={(r) => { mem.range = r; setRange(r) }} />}
      {!running && picked.length >= MANY && <div style={{ color: 'var(--yellow)', padding: '2px 0' }}>{trf('{n} voices are sung one after the other: without an NVIDIA card this can take long.', { n: picked.length })}</div>}
      {!running && voices.length > 0 && (
        <details style={{ margin: '4px 0' }} open={open ?? picked.length === 0}>
          <summary style={{ cursor: 'pointer' }} onClick={(e) => { e.preventDefault(); setOpen(!(open ?? picked.length === 0)) }}>{tr('Choose the voices')}: {picked.length} {tr('of')} {voices.length}</summary>
          <div style={{ display: 'flex', gap: 6, margin: '4px 0', flexWrap: 'wrap' }}>
            <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => choose([])}>{tr('None')}</button>
            <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => choose(voices.filter((v) => !v.online).map((v) => v.id))}>{tr('All')}</button>
          </div>
          <div style={{ maxHeight: 260, overflowY: 'auto', display: 'grid', gap: 2 }}>
            {groups.filter(([, list]) => list.length > 0).map(([label, list]) => (
              <React.Fragment key={label}>
                <b style={{ color: 'var(--text-muted)', marginTop: 4 }}>{tr(label)}</b>
                {list.map((v) => (
                  <div key={v.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" checked={picked.includes(v.id)}
                        onChange={(e) => choose(e.target.checked ? [...picked, v.id] : picked.filter((x) => x !== v.id))} />
                      {voiceLabel(v)}
                    </label>
                    {!(picked.length === 1 && picked[0] === v.id) && (
                      <button className="btn btn-ghost" style={{ fontSize: 10, padding: '0 7px' }} title={tr('Tick only this voice')} onClick={() => choose([v.id])}>{tr('only this one')}</button>
                    )}
                  </div>
                ))}
              </React.Fragment>
            ))}
          </div>
        </details>
      )}
      {clips.map((c) => {
        const f = full[c.voice ?? '']
        return (
          <div key={c.audio_file}>
            <TakeRow path={c.audio_file} name={<span>🎤 {c.voice_name ?? c.voice}</span>} meta={c.start === undefined ? tr('excerpt') : `${tr('excerpt')} ${clockOf(c.start)} – ${clockOf(c.start + (c.duration ?? 0))}`}
              actions={
                <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={f?.state === 'working'} onClick={() => void singFull(c.voice ?? '')}
                  title={tr('Make the whole song with this voice. It is saved in the Library.')}>
                  {f?.state === 'working' ? tr('Singing the whole song…') : `🎤 ${tr('Sing the whole song')}`}
                </button>
              } />
            {fullRows(c.voice ?? '')}
          </div>
        )
      })}
      {Object.keys(full).filter((v) => !clips.some((c) => c.voice === v)).map((v) => <div key={v}>{fullRows(v)}</div>)}
      {job?.warnings?.length ? <div style={{ color: 'var(--text-muted)', padding: '2px 8px' }}>{job.warnings.join(' · ')}</div> : null}
    </div>
  )
}
