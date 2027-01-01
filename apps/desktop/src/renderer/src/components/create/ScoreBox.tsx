// "Score first" for ACE Music v1 Flash: the model writes melody and chords, they are edited in the Studio, and the song follows them.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { useScore } from '../../stores/score.store'
import { useProjectStore } from '../../stores/project.store'
import { useUIStore } from '../../stores/ui.store'
import { chordNotes, currentScore, scoreSeconds, scoreToStudio, voiceLabel } from '../../lib/scoreStudio'
import { writeAbc } from '../../lib/abcScore'
import { writeMidi } from '../../lib/midiFile'
import { tr, trf } from '../../i18n/tr'

const small: React.CSSProperties = { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`

export function ScoreBox({ request, title }: { request: () => Record<string, unknown>; title: string }): React.ReactElement {
  const { abc, use, job, tracks, set } = useScore()
  const project = useProjectStore((s) => s.project)
  const [error, setError] = useState<string | null>(null)
  const [sheet, setSheet] = useState(false)
  const now = useMemo(() => { try { return abc ? currentScore() : null } catch { return null } }, [abc, tracks, project])

  useEffect(() => {
    if (!job) return
    let misses = 0
    const t = window.setInterval(async () => {
      try {
        const j = await api.music.score(job.id)
        misses = 0
        if (j.status === 'running') { if (j.text !== useScore.getState().job?.text) set({ job: { id: job.id, text: j.text } }); return }
        set(j.status === 'done' ? { job: null, abc: j.abc, use: true, tracks: {}, chordTrack: '', offset: 0 } : { job: null })
        if (j.status === 'error') setError(j.error)
      } catch (e) {
        if (/not found/i.test((e as Error).message) || ++misses > 30) { set({ job: null }); setError((e as Error).message) }
      }
    }, 1000)
    return () => clearInterval(t)
  }, [job?.id])    // eslint-disable-line react-hooks/exhaustive-deps

  const write = async (): Promise<void> => {
    setError(null)
    try { const { jobId } = await api.music.writeScore(request()); set({ job: { id: jobId, text: 'ACE Music: starting' } }) } catch (e) { setError((e as Error).message) }
  }
  const toStudio = (): void => { scoreToStudio(abc); useUIStore.getState().setActiveView('timeline') }
  const notes = now?.score.voices.reduce((n, v) => n + v.notes.length, 0) ?? 0

  return (
    <div style={{ padding: '4px 8px 8px', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 11.5, color: 'var(--text-secondary)', flex: 1 }}>🎼 {tr('Score first')}</b>
        {job ? <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => void api.music.cancelScore(job.id)}>✕ {tr('Cancel')}</button>
          : <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => void write()}>{now ? tr('Write a new one') : tr('Write the score')}</button>}
      </div>
      {job && <span style={small}>{tr(job.text)}</span>}
      {!job && !now && <span style={small}>{tr('The model writes only melody and chords. You edit them in the Studio, then it makes the song from your notes.')}</span>}
      {!job && now && <>
        <span style={small}>{trf('{bpm} BPM · {key} · {len} · {n} notes', { bpm: Math.round(now.score.bpm), key: now.score.key, len: mmss(scoreSeconds(now.score)), n: notes })}
          {now.edited ? ` · ${tr('with your changes from the Studio')}` : ''}</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {now.inStudio
            ? <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => useUIStore.getState().setActiveView('timeline')}>{tr('Open the Studio')}</button>
            : <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={toStudio} title={tr('One MIDI track per voice and one for the chords, from bar 1')}>{tr('Edit in the Studio')}</button>}
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setSheet(true)}>{tr('Sheet music')}</button>
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => set({ abc: '', tracks: {}, chordTrack: '' })} title={tr('The tracks in the Studio stay')}>{tr('Remove')}</button>
        </div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11.5 }}>
          <input type="checkbox" checked={use} onChange={(e) => set({ use: e.target.checked })} />{tr('Make the next song from this score')}
        </label>
        {use && <span style={small}>{tr('Length, tempo, key and time come from the score.')}</span>}
      </>}
      {error && <span style={{ ...small, color: 'var(--red)' }}>{error}</span>}
      {sheet && now && <Sheet title={title} onClose={() => setSheet(false)} />}
    </div>
  )
}

function Sheet({ title, onClose }: { title: string; onClose: () => void }): React.ReactElement {
  const paper = useRef<HTMLDivElement>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const now = useMemo(() => currentScore()!, [])
  const name = title.trim() || tr('Score')
  useEffect(() => {
    void import('abcjs').then((m) => {
      const lib = (m as unknown as { default?: typeof m }).default ?? m
      if (paper.current) lib.renderAbc(paper.current, writeAbc({ ...now.score, voices: now.score.voices.map((v) => ({ ...v, name: voiceLabel(v.name) })) }, true).replace(/^T:.*$/m, `T:${name.replace(/\n/g, ' ')}`), { staffwidth: 720, wrap: { minSpacing: 1.5, maxSpacing: 2.7, preferredMeasuresPerLine: 4 }, paddingtop: 10, paddingbottom: 10 })
    })
  }, [now, name])
  useEffect(() => {
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const print = (): void => {
    const f = document.createElement('iframe')
    f.style.cssText = 'position:fixed;width:0;height:0;border:0'
    document.body.appendChild(f)
    const w = f.contentWindow!, d = w.document
    d.title = name
    const style = d.createElement('style')
    style.textContent = '@page { margin: 12mm } body { margin: 0 } svg { width: 100%; height: auto }'
    d.head.appendChild(style)
    for (const svg of paper.current?.querySelectorAll('svg') ?? []) {
      const c = d.importNode(svg, true)
      if (!c.getAttribute('viewBox')) c.setAttribute('viewBox', `0 0 ${svg.getAttribute('width')} ${svg.getAttribute('height')}`)
      c.removeAttribute('height'); c.removeAttribute('width')
      d.body.appendChild(c)
    }
    w.onafterprint = () => f.remove()
    w.focus(); w.print()
  }
  const save = async (ext: 'mid' | 'abc'): Promise<void> => {
    const path = await window.api.exporter.saveDialog(`${name.replace(/[\\/:*?"<>|]/g, '_')}.${ext}`, ext)
    if (!path) return
    const s = now.score
    const voices = s.voices.map((v, i) => ({ name: voiceLabel(v.name), channel: i, notes: v.notes.map((n) => ({ ...n, velocity: 96 })) }))
    const chords = chordNotes(s).map((n) => ({ ...n, velocity: 64 }))
    await window.api.exporter.write(path, ext === 'abc' ? new TextEncoder().encode(now.abc) : writeMidi([...voices, { name: tr('Chords'), channel: voices.length, notes: chords }].filter((t) => t.notes.length), s.bpm))
    setSaved(trf('Saved: {file}', { file: path }))
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(860px, 100%)', maxHeight: '100%', background: 'var(--bg-primary)', border: '1px solid var(--border-mid)', borderRadius: 10, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 15, color: 'var(--text-primary)', flex: 1 }}>{tr('Sheet music')}</b>
          <button className="btn btn-primary" onClick={print}>{tr('Print…')}</button>
          <button className="btn btn-ghost" onClick={() => void save('mid')}>{tr('Save as MIDI…')}</button>
          <button className="btn btn-ghost" onClick={() => void save('abc')}>{tr('Save as ABC…')}</button>
          <button className="btn btn-ghost" onClick={onClose}>{tr('Close')}</button>
        </div>
        {saved && <span style={{ ...small, color: 'var(--green)' }}>{saved}</span>}
        <div style={{ overflow: 'auto', background: '#fff', borderRadius: 6, padding: '0 20px', color: '#000' }}><div ref={paper} /></div>
      </div>
    </div>
  )
}
