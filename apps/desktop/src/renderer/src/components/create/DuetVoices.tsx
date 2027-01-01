// In "Change the voice" for a song that is a duet: one voice for the man and one for the woman, in one go. Who sings what comes from the lyrics.
import React, { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { duetParts } from '../../lib/lyrics'
import { tr } from '../../i18n/tr'

type Voice = { id: string; name: string; gender: string; own?: boolean; online?: string }
const KEY = 'ams-duet-voices'
const saved = (): [string, string] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return [String(v[0] ?? ''), String(v[1] ?? '')] } catch { return ['', ''] }
}

export function DuetVoices({ libraryId, voices, label, busy, onSing }: {
  libraryId?: string | null; voices: Voice[]; label: (v: Voice) => string; busy: boolean; onSing: (parts: string[], man: string, woman: string) => void
}): React.ReactElement | null {
  const [song, setSong] = useState<{ lyrics: string; settings?: Record<string, unknown> } | null>(null)
  const [pair, setPair] = useState(saved)
  useEffect(() => {
    let gone = false
    if (libraryId) api.library.list().then((r) => { if (!gone) { const t = r.tracks.find((x) => x.id === libraryId); setSong(t ? { lyrics: t.lyrics ?? '', settings: (t.settings ?? undefined) as Record<string, unknown> | undefined } : null) } }).catch(() => undefined)
    return () => { gone = true }
  }, [libraryId])
  const [man, woman] = pair.map((id) => (voices.some((v) => v.id === id) ? id : ''))
  const parts = song ? duetParts(song.lyrics, song.settings, man, woman) : []
  if (!parts.length || !voices.length) return null
  const pick = (next: [string, string]): void => { setPair(next); try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* not remembered */ } }
  const select = (sex: 'male' | 'female', value: string, onChange: (v: string) => void): React.ReactElement => {
    const fits = voices.filter((v) => !v.gender || v.gender === sex)
    return (
      <label style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
        {sex === 'male' ? tr('Man') : tr('Woman')}
        <select value={value} disabled={busy} style={{ fontSize: 11, maxWidth: 210 }} onChange={(e) => onChange(e.target.value)}>
          <option value="">{tr('stays as in the song')}</option>
          <optgroup label={tr('My voices')}>{fits.filter((v) => v.own || v.online).map((v) => <option key={v.id} value={v.id}>{label(v)}</option>)}</optgroup>
          <optgroup label={sex === 'male' ? tr('Men') : tr('Women')}>{fits.filter((v) => !v.own && !v.online).map((v) => <option key={v.id} value={v.id}>{label(v)}</option>)}</optgroup>
        </select>
      </label>
    )
  }
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', margin: '4px 0', padding: '6px 8px', border: '1px solid var(--border-mid)', borderRadius: 6 }}>
      <b title={tr('This song is a duet: the man and the woman each get their own voice. The music stays as it is.')}>{tr('Duet: both voices')}</b>
      {select('male', man, (v) => pick([v, woman]))}
      {select('female', woman, (v) => pick([man, v]))}
      <button className="btn btn-primary" style={{ fontSize: 11 }} disabled={busy || (!man && !woman)} onClick={() => onSing(parts, man, woman)}
        title={tr('Make the whole song with these voices. It is saved in the Library.')}>🎤 {tr('Whole duet')}</button>
      {voices.some((v) => v.online && (v.id === man || v.id === woman)) && (
        <span style={{ color: '#eab308' }}>{tr('Online: the vocals of the song are sent to ElevenLabs and cost credits of your account.')}</span>
      )}
    </div>
  )
}
