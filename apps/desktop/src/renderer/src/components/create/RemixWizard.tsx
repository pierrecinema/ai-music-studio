import React from 'react'
import { tr } from '../../i18n/tr'
import { REMIX_STYLES, withStyle } from './remixStyles'

// Create → Remix, step by step (layout option 3): what, which song, the singing, which style, tempo and length, make it.
// A club version of any song: with the original vocals, with a new voice or without singing (services/club_remix.py).
const LENGTHS: Array<[string, string]> = [['', 'Like the song'], ['60', '1:00'], ['120', '2:00'], ['180', '3:00'], ['240', '4:00'], ['300', '5:00'], ['360', '6:00']]

interface Props {
  songPicker: React.ReactNode
  hasSong: boolean
  prompt: string
  onPrompt: (v: string) => void
  pitch: number                  // the original vocals higher or lower, in semitones
  onPitch: (v: number) => void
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
  canKeep: boolean               // the fast engine: the only one that can make music around the original vocals
  fastName: string               // a fast engine that is installed here ('' = none)
  onUseFast: () => void
  lyrics: string
  onLyrics: (v: string) => void
  busy: boolean
  canCreate: boolean
  onCreate: () => void
}

const stepNum: React.CSSProperties = {
  width: 22, height: 22, borderRadius: '50%', background: 'var(--accent)', color: '#1a1204', fontWeight: 700, fontSize: 12,
  display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none'
}
const hintStyle: React.CSSProperties = { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }

export function RemixWizard(p: Props): React.ReactElement {
  const step = (n: number, title: string, body: React.ReactNode): React.ReactElement => (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
      <div style={stepNum}>{n}</div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <b style={{ fontSize: 13 }}>{title}</b>
        {body}
      </div>
    </div>
  )
  const pill = (label: string, on: boolean, soon = false): React.ReactElement => (
    <span title={soon ? tr('Comes in one of the next versions') : undefined}
      style={{ padding: '2px 10px', borderRadius: 999, fontSize: 11, border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
        color: on ? 'var(--accent-light)' : 'var(--text-muted)', opacity: soon ? 0.55 : 1 }}>
      {label}{soon ? ` (${tr('soon')})` : ''}
    </span>
  )
  return (
    <div style={{ padding: '14px 18px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {step(1, tr('What do you want?'), (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {pill(tr('A remix of one song'), true)}
          {pill(tr('A mashup of two songs'), false, true)}
          {pill(tr('Same notes, new instruments'), false, true)}
        </div>
      ))}
      <div style={{ fontSize: 11.5, lineHeight: 1.45, padding: '7px 10px', borderRadius: 6, border: '1px solid var(--yellow)', color: 'var(--text-secondary)' }}>
        <b style={{ color: 'var(--yellow)' }}>{tr('Not tested yet.')}</b>{' '}
        {tr('Remix is new and could not be tested on every graphics card. It needs an ACE-Step model; on a card with less than 8 GB of memory it takes longer (long songs run in one piece on the processor). Please tell us how it worked: github.com/pierrecinema/ai-music-studio/issues (text is best).')}
      </div>
      {step(2, tr('Choose the song'), (
        <>
          {p.songPicker}
          <span style={hintStyle}>{tr('A file of your computer, or drag a song from the Library or the takes onto the button.')}</span>
        </>
      ))}
      {step(3, tr('What about the singing?'), (
        <>
          {([['keep', tr('Keep the original vocals'), tr('The voice of the song stays and is fitted to the new tempo. The music around it is new.')],
            ['sing', tr('A new voice sings the lyrics'), tr('The song is sung again from the lyrics below.')],
            ['none', tr('No vocals'), tr('Only music, made from the song without its voice.')]] as Array<['keep' | 'sing' | 'none', string, string]>).map(([id, name, text]) => (
            <label key={id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, cursor: 'pointer' }}>
              <input type="radio" name="remix-vocals" checked={p.vocals === id} onChange={() => p.onVocals(id)} style={{ marginTop: 2 }} />
              <span>{name}<span style={{ ...hintStyle, display: 'block' }}>{text}</span></span>
            </label>
          ))}
          {p.vocals === 'keep' && p.canKeep && (
            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {tr('Pitch of the vocals')}: {p.pitch === 0 ? tr('Original') : `${p.pitch > 0 ? '+' : ''}${p.pitch} ${tr('semitones')}`}
              <input type="range" min={-12} max={12} step={1} value={p.pitch} onChange={(e) => p.onPitch(Number(e.target.value))} style={{ width: '100%' }} />
              <span style={hintStyle}>{tr('Original: only the tempo of the vocals changes. Otherwise they sing in another key, and the music follows.')}</span>
            </label>
          )}
          {p.vocals === 'keep' && !p.canKeep && (
            <div style={{ fontSize: 11.5, color: 'var(--yellow)', lineHeight: 1.45 }}>
              {tr('Keeping the original vocals needs the fast ACE-Step engine.')}{' '}
              {p.fastName ? <button className="btn btn-ghost" style={{ fontSize: 11, padding: '1px 8px' }} onClick={p.onUseFast}>{tr('Switch to')} {p.fastName}</button>
                : tr('Install it in Settings → AI Engines → ACE-Step fast.')}
            </div>
          )}
          {p.vocals === 'sing' && (
            <textarea value={p.lyrics} onChange={(e) => p.onLyrics(e.target.value)} rows={3} style={{ width: '100%', resize: 'vertical' }}
              placeholder={tr('Lyrics of the song (the voice is sung again from them; leave empty to let the model decide)')} />
          )}
        </>
      ))}
      {step(4, tr('Which style?'), (
        <>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {REMIX_STYLES.map(([g, bpm]) => {
              const on = p.prompt.split(',').some((x) => x.trim().toLowerCase() === g)
              return (
                <button key={g} className="btn btn-ghost" title={`${bpm} BPM`} style={{ fontSize: 11, padding: '2px 9px', ...(on ? { color: 'var(--accent-light)', borderColor: 'var(--accent)' } : {}) }}
                  onClick={() => { p.onPrompt(withStyle(p.prompt, g)); if (!p.plainOnly) p.onBpm(String(bpm)) }}>{g}</button>
              )
            })}
          </div>
          <textarea value={p.prompt} onChange={(e) => p.onPrompt(e.target.value)} rows={2} style={{ width: '100%', resize: 'vertical' }}
            placeholder={tr('e.g. dark techno, 130 bpm, rolling bass')} />
          {!p.plainOnly && <span style={hintStyle}>{tr('A style also sets its usual tempo. You can change it below.')}</span>}
          {p.vocals === 'sing' && <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {tr('How close to the original')}: {Math.round(p.strength * 100)} %
            <input type="range" min={0.1} max={1} step={0.05} value={p.strength} onChange={(e) => p.onStrength(Number(e.target.value))} style={{ width: '100%' }} />
            <span style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}><span>{tr('Free')}</span><span>{tr('Close')}</span></span>
          </label>}
        </>
      ))}
      {step(5, tr('Tempo and length'), p.plainOnly ? (
        <span style={hintStyle}>{tr('ACE-Step v1 keeps the tempo and the length of the song. The fast models and ACE-Step 1.5 can change both.')}</span>
      ) : (
        <>
          <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={p.bpm === ''} onChange={(e) => p.onBpm(e.target.checked ? '' : '124')} />
            {tr('Tempo of the song')}
          </label>
          {p.bpm !== '' && (
            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {tr('Tempo')}: {p.bpm} BPM
              <input type="range" min={60} max={180} step={1} value={Number(p.bpm) || 124} onChange={(e) => p.onBpm(e.target.value)} style={{ width: '100%' }} />
            </label>
          )}
          <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', gap: 8, alignItems: 'center' }}>
            {tr('Length')}
            <select value={p.seconds} onChange={(e) => p.onSeconds(e.target.value)}>
              {LENGTHS.map(([v, name]) => <option key={v} value={v}>{v === '' ? tr(name) : name}</option>)}
            </select>
          </label>
          <span style={hintStyle}>{p.vocals === 'sing' ? tr('A longer remix gets an intro, a break and an ending without vocals. A shorter one takes the part with the most singing.')
            : tr('The app plans a track of its own: intro, verse, build-up, drop and break. The chorus of the song goes into the drops.')}</span>
        </>
      ))}
      {step(6, tr('Make the remix'), (
        <>
          {!p.canCover && (
            <div style={{ fontSize: 11.5, color: 'var(--yellow)', lineHeight: 1.45 }}>
              {p.engineName} {tr('cannot work from a source song yet, so it would ignore your song.')} {tr('A remix needs an ACE-Step model: v1, 1.5 Turbo or one of the fast Turbo models.')}{' '}
              {p.switchName && <button className="btn btn-ghost" style={{ fontSize: 11, padding: '1px 8px' }} onClick={p.onUseCoverEngine}>{tr('Switch to')} {p.switchName}</button>}
            </div>
          )}
          {p.canCover && p.vramGb > 0 && p.vramGb < 8 && (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
              {tr('This graphics card has')} {p.vramGb} GB {tr('of memory. A remix works here too, but it takes longer. If a long song does not fit with the XL model, the app takes the smaller Turbo model on the graphics card, and the processor only when nothing else works.')}
            </div>
          )}
          <div>
            <button className="btn btn-primary" disabled={!p.canCreate || p.busy || !p.hasSong || !p.canCover || p.tooSmall || (p.vocals === 'keep' && !p.canKeep)} onClick={p.onCreate}>
              {p.busy ? tr('Working…') : `⇄ ${tr('Make remix')}`}
            </button>
          </div>
          <span style={hintStyle}>{tr('The finished remix appears in the list on the right, with the buttons for the Studio, Mastering and the Library.')}</span>
        </>
      ))}
    </div>
  )
}
