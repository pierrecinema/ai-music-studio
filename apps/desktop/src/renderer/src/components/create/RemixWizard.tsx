import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api, type SongFacts } from '../../lib/api'
import { tr } from '../../i18n/tr'
import { REMIX_STYLES, joinPrompt, nearestStyle, powerWord, previewWave, splitPrompt, styleName, suggest } from './remixStyles'

// Create → Remix (layout option 6, docs/mockups/song-analysis): the app listens to the song, suggests three remixes, and everything can be
// set by hand: the style on a map, tempo, power, length, the singing and own words (services/club_remix.py, services/song_analysis.py).

interface Props {
  songPicker: React.ReactNode
  song: string                   // the file ('' = none yet)
  prompt: string                 // the style first, then the user's own words
  onPrompt: (v: string) => void
  pitch: number                  // the original vocals higher or lower, in semitones
  onPitch: (v: number) => void
  level: number                  // the original vocals louder or quieter, in dB
  onLevel: (v: number) => void
  power: number                  // 0 relaxed … 100 peak time
  onPower: (v: number) => void
  freedom: number                // 0 close to the song … 3 new chords too
  onFreedom: (v: number) => void
  strength: number
  onStrength: (v: number) => void
  engineName: string
  canCover: boolean               // the chosen model can work from a source track
  tooSmall: boolean               // the fast engines: the graphics card has less than 8 GB (a remix keeps the whole song in its memory)
  vramGb: number
  switchName: string               // a model that can do it and is usable here ('' = none)
  onUseCoverEngine: () => void
  vocals: 'keep' | 'sing' | 'none'
  onVocals: (v: 'keep' | 'sing' | 'none') => void
  bpm: string                    // '' = the tempo of the song
  onBpm: (v: string) => void
  seconds: string                // '' = as long as the song
  onSeconds: (v: string) => void
  plainOnly: boolean             // ACE-Step v1: no tempo, length or original vocals
  flash: boolean                 // ACE Music v1 Flash: does not hear the song, only its chords, and cannot sing it anew
  canKeep: boolean               // the fast engine: the only one that can make music around the original vocals
  better: string                 // the XL model, when the smaller one is chosen ('' = nothing better here)
  onUseBetter: () => void
  fastName: string               // a fast engine that is installed here ('' = none)
  onUseFast: () => void
  lyrics: string
  onLyrics: (v: string) => void
  busy: boolean
  canCreate: boolean
  onCreate: () => void
}

const hint: React.CSSProperties = { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.45 }
const box: React.CSSProperties = { background: 'var(--bg-secondary)', border: '1px solid var(--border-mid)', borderRadius: 10, padding: 12, minWidth: 0 }
const chip: React.CSSProperties = { fontSize: 11, padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border-mid)', background: 'var(--bg-tertiary)', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }
const warn: React.CSSProperties = { fontSize: 11.5, color: 'var(--yellow)', lineHeight: 1.45 }
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

const VOICES: Record<string, string> = { low: 'Low voice', high: 'High voice', voice: 'With vocals', none: 'No vocals' }

// how far the new music goes from the song (params.ts, remixFreedom), and what that means
const FREEDOM: [string, string][] = [
  ['Closer to the song', 'The new music follows the melody and the chords of the song.'],
  ['More freedom', 'The new music goes its own way more. The vocals may fit it a little less.'],
  ['Much freedom', 'Only the chords of the song stay, everything else is new. The vocals may fit less well in places.'],
  ['Mega much freedom', 'New chords too, chosen to fit the vocals. Sounds least like the original, and the vocals may be off in places.']
]

const known = new Map<string, SongFacts>()       // a song is listened to once, also when the page is left in between

/** what the app has found out about the song; the voice comes later (its vocals are separated for that, which the remix needs anyway) */
function useSong(song: string, busy: boolean): { facts: SongFacts | null; state: '' | 'listening' | 'voice' | 'failed' } {
  const [facts, setFacts] = useState<SongFacts | null>(known.get(song) ?? null)
  const [state, setState] = useState<'' | 'listening' | 'voice' | 'failed'>('')
  const working = useRef(busy)
  working.current = busy
  useEffect(() => {
    let here = true
    const have = known.get(song) ?? null
    setFacts(have)
    setState('')
    if (!song) return
    void (async () => {
      let f = have
      try {
        if (!f) {
          setState('listening')
          f = await api.music.analyzeSong(song)
          known.set(song, f)
          if (!here) return
          setFacts(f)
        }
      } catch { if (here) setState('failed'); return }
      if (f.voice || working.current) { setState(''); return }
      setState('voice')
      try {
        const { voice } = await api.music.songVoice(song)
        known.set(song, { ...f, voice })
        if (here) setFacts({ ...f, voice })
      } catch { /* the song can be remixed all the same */ }
      if (here) setState('')
    })()
    return () => { here = false }
  }, [song])
  return { facts, state }
}

/** a track as it looks on the other pages: a fine wave form, mirrored around the middle */
const Wave = React.memo(function Wave({ peaks, color, height }: { peaks: number[]; color: string; height: number }): React.ReactElement {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const seen = new ResizeObserver(() => setWidth(Math.round(el.clientWidth)))
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  const d = useMemo(() => {
    const n = Math.min(peaks.length, Math.round(width * Math.min(2, window.devicePixelRatio || 1)))      // one line per pixel of the screen
    let up = ''
    for (let x = 0; x < n; x++) {
      const a = Math.floor(x / n * peaks.length), b = Math.max(a + 1, Math.floor((x + 1) / n * peaks.length))
      let top = 0.01
      for (let k = a; k < b; k++) if (peaks[k] > top) top = peaks[k]
      up += `M${x + 0.5} ${(50 - 47 * top).toFixed(1)}V${(50 + 47 * top).toFixed(1)}`
    }
    return { up, n }
  }, [peaks, width])
  return (
    <div ref={box} style={{ height, background: 'var(--bg-primary)', borderRadius: 6, overflow: 'hidden' }}>
      {d.n > 0 && <svg width="100%" height="100%" viewBox={`0 0 ${d.n} 100`} preserveAspectRatio="none" style={{ display: 'block' }} aria-hidden="true"><path d={d.up} stroke={color} strokeWidth={1} /></svg>}
    </div>
  )
})

/** the styles on a map: soft to hard, dark to bright. The point can be dragged; it always lands on a style. */
function StyleMap({ chosen, song, onChoose }: { chosen: string; song: string; onChoose: (name: string) => void }): React.ReactElement {
  const area = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const at = REMIX_STYLES.find((s) => s.name === chosen), from = REMIX_STYLES.find((s) => s.name === song)
  const point = drag ?? at
  const place = (e: React.PointerEvent): { x: number; y: number } => {
    const r = area.current!.getBoundingClientRect(), to = (v: number): number => Math.max(0, Math.min(100, v))
    return { x: to((e.clientX - r.left) / r.width * 100), y: to(100 - (e.clientY - r.top) / r.height * 100) }
  }
  const lit = drag ? nearestStyle(drag.x, drag.y).name : chosen
  const corner = (text: string, where: React.CSSProperties): React.ReactElement => (
    <span style={{ position: 'absolute', fontSize: 9.5, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', pointerEvents: 'none', ...where }}>{text}</span>
  )
  return (
    <div ref={area} role="application" aria-label={tr('Style map')}
      onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); setDrag(place(e)) } }}
      onPointerMove={(e) => { if (drag) setDrag(place(e)) }}
      onPointerUp={(e) => { if (drag) { const p = place(e); setDrag(null); onChoose(nearestStyle(p.x, p.y).name) } }}
      onPointerCancel={() => setDrag(null)}
      style={{ position: 'relative', height: 330, borderRadius: 8, border: '1px solid var(--border-mid)', touchAction: 'none', cursor: 'crosshair', userSelect: 'none', overflow: 'hidden',
        background: `radial-gradient(circle at ${point?.x ?? 50}% ${100 - (point?.y ?? 50)}%, color-mix(in srgb, var(--accent) 26%, var(--bg-primary)), var(--bg-primary) 62%)` }}>
      {corner(tr('bright'), { left: 10, top: 7 })}{corner(tr('soft'), { left: 10, bottom: 7 })}{corner(tr('hard'), { right: 10, bottom: 7 })}
      {from && point && (
        <svg style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <line x1={from.x} y1={100 - from.y} x2={point.x} y2={100 - point.y} stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {REMIX_STYLES.map((s) => (
        <button key={s.name} type="button" title={`${tr(s.text)} ${s.bpm} BPM`} aria-pressed={s.name === lit}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChoose(s.name) } }}
          style={{ position: 'absolute', left: `${s.x}%`, top: `${100 - s.y}%`, transform: 'translate(-50%, -5px)', background: 'none', border: 0, padding: 0, cursor: 'pointer',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: s.name === chosen || s.name === song ? 12 : 4, fontSize: 11, whiteSpace: 'nowrap',
            color: s.name === lit ? 'var(--accent-light)' : 'var(--text-secondary)', fontWeight: s.name === lit ? 700 : 500 }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: s.name === lit ? 'var(--accent)' : 'var(--text-muted)' }} />
          {styleName(s.name)}
        </button>
      ))}
      {from && <span style={{ position: 'absolute', left: `${from.x}%`, top: `${100 - from.y}%`, width: 22, height: 22, margin: -11, border: '3px solid #7fc4ff', borderRadius: '50%', pointerEvents: 'none' }} />}
      {point && <span style={{ position: 'absolute', left: `${point.x}%`, top: `${100 - point.y}%`, width: 30, height: 30, margin: -15, border: '4px solid var(--accent)', borderRadius: '50%', pointerEvents: 'none' }} />}
    </div>
  )
}

export function RemixWizard(p: Props): React.ReactElement {
  const { facts, state } = useSong(p.song, p.busy)
  const [round, setRound] = useState(0)
  useEffect(() => setRound(0), [p.song])
  const { style, own } = splitPrompt(p.prompt)
  const ideas = useMemo(() => suggest(facts?.styles ?? [], facts?.bpm ?? 0, round), [facts?.styles, facts?.bpm, round])
  const waves = useMemo(() => ideas.map((s) => previewWave(facts?.wave ?? [], facts?.seconds ?? 0, facts?.bpm ?? 0, s.seconds, s.style.bpm)), [ideas, facts])
  const songBpm = Math.round(facts?.bpm ?? 0)
  const choose = (name: string): void => {
    p.onPrompt(joinPrompt(name, own))
    const s = REMIX_STYLES.find((x) => x.name === name)
    if (s && !p.plainOnly) p.onBpm(String(s.bpm))
  }
  const freedom = p.flash ? Math.max(2, p.freedom) : p.freedom          // ACE Music v1 Flash gets only the chords of the song
  const ready = p.canCreate && !p.busy && !!p.song && p.canCover && !p.tooSmall && !(p.vocals === 'keep' && !p.canKeep)
  const vocalNames = { keep: tr('Keep the original'), sing: tr('New voice'), none: tr('No vocals') }
  const summary = [style ? styleName(style) : '', p.plainOnly ? '' : p.bpm ? `${p.bpm} BPM` : tr('Tempo of the song'), p.plainOnly ? '' : p.seconds ? clock(Number(p.seconds)) : tr('Length of the song'), vocalNames[p.vocals]].filter(Boolean).join(', ')
  return (
    <div style={{ padding: 12, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ ...box, display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ minWidth: 220 }}>{p.songPicker}</div>
          {facts && <span style={hint}>{clock(facts.seconds)}</span>}
          <span style={{ flex: 1 }} />
          {facts?.genres?.[0] && <span style={chip} title={`${tr('Sounds like')}: ${facts.genres.map(styleName).join(', ')}`}>{styleName(facts.genres[0])}</span>}
          {songBpm > 0 && <span style={chip}>{songBpm} BPM</span>}
          {facts?.key && <span style={chip}>{facts.key.replace(/(major|minor)$/, (m) => tr(m))}</span>}
          {facts?.mood && <span style={chip}>{tr(facts.mood)}</span>}
          {facts?.voice && <span style={chip} title={tr('Measured from the pitch of the vocals')}>{tr(VOICES[facts.voice])}</span>}
        </div>
        {facts ? <Wave peaks={facts.wave} color="var(--text-muted)" height={56} /> : null}
        {!p.song && <span style={hint}>{tr('Choose the song you want to remix, or drag it from the Library or the takes onto the button.')}</span>}
        {state === 'listening' && <span style={hint}>{tr('The app is listening to the song … (the first time it downloads two small models, together 160 MB)')}</span>}
        {state === 'voice' && <span style={hint}>{tr('The vocals are being separated already, so the remix starts faster. You can press Make remix at any time.')}</span>}
        {state === 'failed' && <span style={hint}>{tr('The song could not be analyzed. You can choose everything yourself below.')}</span>}
        {facts?.voice === 'none' && p.vocals === 'keep' && <div style={warn}>{tr('No vocals were found in this song.')} <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '1px 7px' }} onClick={() => p.onVocals('none')}>{tr('No vocals')}</button></div>}
      </div>

      {p.song && state !== 'listening' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
          {ideas.map((s, i) => {
            const on = s.style.name === style
            const take = (): void => { choose(s.style.name); p.onPower(s.power); if (!p.plainOnly) p.onSeconds(String(s.seconds)) }
            return (
              <div key={s.style.name} style={{ ...box, display: 'flex', flexDirection: 'column', gap: 9, ...(on ? { borderColor: 'var(--accent)', boxShadow: 'inset 0 0 0 1px var(--accent)' } : {}) }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <b style={{ fontSize: 14 }}>{styleName(s.style.name)}</b>
                  {!p.plainOnly && <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 13, color: '#7fc4ff', background: '#000', borderRadius: 5, padding: '2px 8px' }}>{s.style.bpm}</span>}
                </div>
                {waves[i].length > 0 && <Wave peaks={waves[i]} color="var(--accent)" height={44} />}
                <span style={{ ...hint, flex: 1 }}>{tr(s.style.text)}</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{!p.plainOnly && <span style={chip}>{clock(s.seconds)}</span>}<span style={chip}>{tr(powerWord(s.power))}</span></div>
                <div><button className={`btn ${on ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={on} onClick={take}>{on ? `✓ ${tr('Chosen')}` : tr('Choose this')}</button></div>
              </div>
            )
          })}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ ...box, flex: '1.55 1 440px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 9 }}>
            <b style={{ fontSize: 13 }}>{tr('Or set it yourself: drag the point')}</b>
            <span style={hint}>{facts?.styles?.[0] ? <><span style={{ color: '#7fc4ff' }}>◯</span> {tr('your song')} &nbsp;</> : null}<span style={{ color: 'var(--accent)' }}>◯</span> {tr('the remix')}</span>
          </div>
          <StyleMap chosen={style} song={facts?.styles?.[0] ?? ''} onChoose={choose} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, flex: '1 1 250px' }}>
          {p.plainOnly ? <div style={box}><span style={hint}>{tr('ACE-Step v1 keeps the tempo and the length of the song. The fast models and ACE-Step 1.5 can change both.')}</span></div>
            : p.vocals !== 'sing' && (
              <div role="group" aria-label={tr('How close to the song')} style={{ ...box, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <b style={{ fontSize: 13 }}>{tr('How close to the song')}</b>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {FREEDOM.map(([name], v) => (!p.flash || v >= 2) && (
                    <button key={name} className={`btn ${freedom === v ? 'btn-primary' : 'btn-ghost'}`} style={{ flex: '1 1 40%', justifyContent: 'center' }} aria-pressed={freedom === v} onClick={() => p.onFreedom(v)}>{tr(name)}</button>
                  ))}
                </div>
                <span style={hint}>{tr((FREEDOM[freedom] ?? FREEDOM[0])[1])}</span>
              </div>
            )}
          {!p.plainOnly && p.vocals !== 'sing' && (
              <label style={{ ...box, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><b style={{ fontSize: 13 }}>{tr('Power')}</b><span style={hint}>{p.power} % · {tr(powerWord(p.power))}</span></span>
                <input type="range" min={0} max={100} step={5} value={p.power} onChange={(e) => p.onPower(Number(e.target.value))} style={{ width: '100%' }} />
              </label>
            )}
          <div style={{ ...box, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <b style={{ fontSize: 13 }}>{tr('Vocals')}</b>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['keep', 'sing', 'none'] as const).filter((id) => id !== 'sing' || !p.flash || p.vocals === 'sing').map((id) => (
                <button key={id} className="btn btn-ghost" aria-pressed={p.vocals === id} onClick={() => p.onVocals(id)}
                  style={{ fontSize: 11.5, padding: '3px 10px', ...(p.vocals === id ? { color: 'var(--accent-light)', borderColor: 'var(--accent)' } : {}) }}>{vocalNames[id]}</button>
              ))}
            </div>
            {p.vocals === 'keep' && p.canKeep && (
              <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {tr('Volume of the vocals')}: {p.level === 0 ? tr('Normal') : `${p.level > 0 ? '+' : ''}${p.level} dB`}
                <input type="range" min={-12} max={6} step={1} value={p.level} onChange={(e) => p.onLevel(Number(e.target.value))} style={{ width: '100%' }} />
              </label>
            )}
            {p.vocals === 'keep' && p.canKeep && (
              <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {tr('Pitch of the vocals')}: {p.pitch === 0 ? tr('Original') : `${p.pitch > 0 ? '+' : ''}${p.pitch} ${tr('semitones')}`}
                <input type="range" min={-12} max={12} step={1} value={p.pitch} onChange={(e) => p.onPitch(Number(e.target.value))} style={{ width: '100%' }} />
              </label>
            )}
            {p.vocals === 'keep' && !p.canKeep && (
              <div style={warn}>
                {tr('Keeping the original vocals needs the fast ACE-Step engine.')}{' '}
                {p.fastName ? <button className="btn btn-ghost" style={{ fontSize: 11, padding: '1px 8px' }} onClick={p.onUseFast}>{tr('Switch to')} {p.fastName}</button>
                  : tr('Install it in Settings → AI Engines → ACE-Step fast.')}
              </div>
            )}
            {p.vocals === 'sing' && p.flash && <div style={warn}>{tr('This model cannot sing the song anew. Choose “Keep the original” or “No vocals”.')}</div>}
            {p.vocals === 'sing' && !p.flash && (
              <>
                <textarea value={p.lyrics} onChange={(e) => p.onLyrics(e.target.value)} rows={3} style={{ width: '100%', resize: 'vertical' }}
                  placeholder={tr('Lyrics of the song (the voice is sung again from them; leave empty to let the model decide)')} />
                <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  {tr('How close to the original')}: {Math.round(p.strength * 100)} %
                  <input type="range" min={0.1} max={1} step={0.05} value={p.strength} onChange={(e) => p.onStrength(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
              </>
            )}
          </div>
          <div style={{ ...box, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
            <b style={{ fontSize: 13 }}>{tr('Your own prompt')} <span style={{ ...hint, fontWeight: 400 }}>({tr('optional')})</span></b>
            <textarea value={own} onChange={(e) => p.onPrompt(joinPrompt(style, e.target.value))} rows={2} style={{ width: '100%', resize: 'vertical', flex: 1 }}
              placeholder={tr('e.g. with saxophone, dark, a warm bass')} />
          </div>
        </div>
      </div>

      {!p.canCover && (
        <div style={warn}>
          {p.engineName} {tr('cannot work from a source song yet, so it would ignore your song.')} {tr('A remix needs an ACE-Step model: v1, 1.5 Turbo or one of the fast Turbo models.')}{' '}
          {p.switchName && <button className="btn btn-ghost" style={{ fontSize: 11, padding: '1px 8px' }} onClick={p.onUseCoverEngine}>{tr('Switch to')} {p.switchName}</button>}
        </div>
      )}
      {p.better && (
        <div style={warn}>
          {tr('This smaller model makes thin remixes with less music. The XL model sounds much better.')}{' '}
          <button className="btn btn-ghost" style={{ fontSize: 11, padding: '1px 8px' }} onClick={p.onUseBetter}>{tr('Switch to')} {p.better}</button>
        </div>
      )}
      {p.canCover && p.vramGb > 0 && p.vramGb < 8 && (
        <span style={hint}>
          {tr('This graphics card has')} {p.vramGb} GB {tr('of memory. A remix works here too, but it takes longer. If a long song does not fit with the XL model, the app takes the smaller Turbo model on the graphics card, and the processor only when nothing else works.')}
        </span>
      )}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn btn-primary" disabled={!ready} onClick={p.onCreate}>{p.busy ? tr('Working…') : `⇄ ${tr('Make remix')}`}</button>
        {p.song && <button className="btn btn-ghost" disabled={state === 'listening'} onClick={() => setRound(round + 1)}>↻ {tr('Other suggestions')}</button>}
        <span style={hint}>{summary}</span>
      </div>
    </div>
  )
}
