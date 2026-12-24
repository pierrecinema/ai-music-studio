// The online way of the voice exchange: a voice of the user's own ElevenLabs account becomes one of "My Voices".
// Optional and paid. The key goes to the local server, which stores it; it is never shown again.
import React, { useCallback, useEffect, useState } from 'react'
import { api, type AccountVoice, type MyVoice } from '../../lib/api'
import { tr, trf } from '../../i18n/tr'

export function OnlineVoice({ added, onAdded }: { added: string[]; onAdded: (v: MyVoice) => void }): React.ReactElement {
  const [connected, setConnected] = useState<boolean | null>(null)
  const [credits, setCredits] = useState<{ used: number; limit: number } | null>(null)
  const [voices, setVoices] = useState<AccountVoice[]>([])
  const [key, setKey] = useState('')
  const [pick, setPick] = useState('')
  const [busy, setBusy] = useState(false)
  const [playing, setPlaying] = useState('')               // the voice whose example plays
  const [error, setError] = useState('')

  // one step at a time: the buttons wait, and an error is shown in the panel
  const run = useCallback(async (work: () => Promise<void>): Promise<void> => {
    setBusy(true); setError('')
    try { await work() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }, [])
  const load = useCallback(async (): Promise<void> => {
    const s = await api.myvoice.online()
    setConnected(s.connected); setCredits(s.credits)
    if (s.connected) setVoices((await api.myvoice.onlineVoices()).voices)
  }, [])
  useEffect(() => { void run(load) }, [run, load])

  const connect = (): Promise<void> => run(async () => { await api.myvoice.onlineKey(key.trim()); setKey(''); await load() })
  const disconnect = (): Promise<void> => run(async () => { await api.myvoice.onlineKey(''); setVoices([]); setPick(''); await load() })
  const add = (): Promise<void> => run(async () => {
    const v = voices.find((x) => x.voice_id === pick)
    if (v) { onAdded(await api.myvoice.onlineAdd(v)); setPick('') }
  })

  /** the example of the chosen voice: made by ElevenLabs, playing it costs nothing */
  const hear = async (): Promise<void> => {
    const m = await import('../../audio/engine')
    if (playing) { m.stopPreview(); setPlaying(''); return }
    const id = pick
    await run(async () => {
      const { file } = await api.myvoice.onlineSample(id)
      const r = await m.previewSample(file)
      if (!r) throw new Error('The example of this voice could not be played.')
      setPlaying(id)
      void r.ended.then(() => setPlaying((cur) => (cur === id ? '' : cur)))
    })
  }
  const choose = (id: string): void => {
    setPick(id)
    if (playing) { void import('../../audio/engine').then((m) => m.stopPreview()); setPlaying('') }
  }

  const own = voices.filter((v) => v.category === 'cloned' || v.category === 'professional')
  const others = voices.filter((v) => !own.includes(v))
  const options = (list: AccountVoice[]): React.ReactElement[] =>
    list.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}{added.includes(v.voice_id) ? ` (${tr('added')})` : ''}</option>)

  return (
    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-mid)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 720, fontSize: 12.5, color: 'var(--text-secondary)' }}>
      <b style={{ fontSize: 14, color: 'var(--text-primary)' }}>☁ {tr('Online voice (ElevenLabs)')}</b>
      <div>{tr('An optional paid service of another company, with your own account. It is quick on every PC, also without a graphics card. The voices recorded in this app stay on your PC and keep working without it.')}</div>
      <div style={{ color: '#eab308' }}>{tr('When a song is sung by an online voice, its vocals are sent over the internet to ElevenLabs and cost credits of your account. The music, the lyrics and your recordings are not sent.')}</div>
      {connected === false && (
        <>
          <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 3 }}>
            <li>{tr('Make your voice in your ElevenLabs account (Voices → clone your voice).')} <a href="https://elevenlabs.io" target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>elevenlabs.io</a></li>
            <li>{tr('Create an API key there. It needs the permissions Voices (read) and Voice Changer; User (read) only shows the credits here.')}</li>
            <li>{tr('Paste the key here. It is stored only on this PC.')}</li>
          </ol>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={tr('ElevenLabs API key')} autoComplete="off" style={{ flex: 1, fontSize: 12.5 }}
              onKeyDown={(e) => { if (e.key === 'Enter' && key.trim() && !busy) void connect() }} />
            <button className="btn btn-primary" disabled={busy || !key.trim()} onClick={() => void connect()}>{busy ? '…' : tr('Connect')}</button>
          </div>
        </>
      )}
      {connected && (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select value={pick} onChange={(e) => choose(e.target.value)} disabled={busy} style={{ flex: 1, minWidth: 200, fontSize: 12.5 }}>
              <option value="">{tr('Choose a voice of your account…')}</option>
              {own.length > 0 && <optgroup label={tr('My voices')}>{options(own)}</optgroup>}
              {others.length > 0 && <optgroup label={tr('Other voices')}>{options(others)}</optgroup>}
            </select>
            <button className="btn btn-ghost" disabled={busy || !pick} onClick={() => void hear()} title={tr('Plays the example ElevenLabs has for this voice. It costs no credits.')}>{playing ? `■ ${tr('Stop')}` : `▶ ${tr('Listen')}`}</button>
            <button className="btn btn-primary" disabled={busy || !pick || added.includes(pick)} onClick={() => void add()}>{tr('Add')}</button>
            <button className="btn btn-ghost" disabled={busy} onClick={() => void run(load)} title={tr('Read the voices of the account again')}>↻</button>
            <button className="btn btn-ghost" disabled={busy} onClick={() => void disconnect()} title={tr('Removes the key from this PC')}>{tr('Disconnect')}</button>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            {tr('Connected.')} {credits ? trf('Credits used: {a} of {b}.', { a: credits.used.toLocaleString(), b: credits.limit.toLocaleString() }) : ''}
          </div>
        </>
      )}
      {error && <div style={{ color: 'var(--red)', wordBreak: 'break-word' }}>{tr(error)}</div>}
    </div>
  )
}
