// The online way of the voice exchange (ElevenLabs, the user's own account): optional and paid. The key goes to the local
// server, which stores it; it is never shown again. Once connected: filters on the left, the voices in the middle (the public
// library or the account), the chosen voice on the right; besides that a clone of a voice of this app, and a described voice.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { api, type AccountVoice, type LibraryQuery, type LibraryVoice, type MyVoice } from '../../lib/api'
import { useUIStore } from '../../stores/ui.store'
import i18n from '../../i18n'
import { tr, trf } from '../../i18n/tr'

const LANGUAGES: Array<[string, string]> = [['de', 'Deutsch'], ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['it', 'Italiano'], ['pt', 'Português'], ['ru', 'Русский'], ['tr', 'Türkçe'], ['pl', 'Polski'], ['ja', '日本語'], ['zh', '中文']]
const GENDERS: Array<[string, string]> = [['', 'All'], ['female', 'Woman'], ['male', 'Man']]
const KINDS: Array<[string, string]> = [['', 'All'], ['singer', 'Singers'], ['rapper', 'Rappers']]
const AGES: Array<[string, string]> = [['', 'All'], ['young', 'young'], ['middle_aged', 'middle-aged'], ['old', 'old']]
const COLORS = ['#c026d3', '#0284c7', '#ea580c', '#16a34a', '#dc2626', '#ca8a04', '#0d9488', '#7c3aed', '#db2777']
const colorOf = (id: string): string => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length]
const START: LibraryQuery = { search: '', gender: '', age: '', language: '', kind: '', page: 0 }
const box: React.CSSProperties = { border: '1px solid var(--border-mid)', borderRadius: 10, padding: 10, background: 'var(--bg-primary)', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }
const genderWord = (g: string): string => (g === 'female' ? tr('Woman') : g === 'male' ? tr('Man') : '')
const ageWord = (a: string): string => (AGES.some(([k]) => k && k === a) ? tr(AGES.find(([k]) => k === a)![1]) : '')
/** the name of a language, also of one that is not in the filter ("hi" → Hindi) */
const languageName = (code: string): string => {
  const known = LANGUAGES.find(([k]) => k === code)
  if (known) return known[1]
  try { return new Intl.DisplayNames([i18n.language || 'en'], { type: 'language' }).of(code) ?? code } catch { return code }
}
const details = (v: Partial<LibraryVoice>): string =>
  [genderWord(v.gender ?? ''), ageWord((v.age ?? '').replace('-', '_')), v.language ? languageName(v.language) : ''].filter(Boolean).join(' · ')

function Face({ id, name, size }: { id: string; name: string; size: number }): React.ReactElement {
  return <span aria-hidden style={{ width: size, height: size, borderRadius: '50%', background: colorOf(id), color: '#fff', fontWeight: 800, fontSize: size * 0.42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{[...name.trim()][0]?.toUpperCase() ?? '?'}</span>
}

function Choice({ label, options, value, onChange }: { label: string; options: Array<[string, string]>; value: string; onChange: (v: string) => void }): React.ReactElement {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{tr(label)}</div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {options.map(([k, text]) => (
          <button key={k} className={`btn ${value === k ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={value === k} style={{ fontSize: 11, padding: '3px 8px' }} onClick={() => onChange(k)}>{tr(text)}</button>
        ))}
      </div>
    </div>
  )
}

type Panel = 'library' | 'account' | 'clone' | 'design'

export function OnlineVoice({ added, mine, onAdded }: { added: string[]; mine: MyVoice[]; onAdded: (v: MyVoice) => void }): React.ReactElement {
  const [connected, setConnected] = useState<boolean | null>(null)
  const [credits, setCredits] = useState<{ used: number; limit: number } | null>(null)
  const [key, setKey] = useState('')
  const [panel, setPanel] = useState<Panel>('library')
  const [account, setAccount] = useState<AccountVoice[]>([])
  const [collections, setCollections] = useState<Array<{ id: string; title: string }>>([])      // made by the user on elevenlabs.io
  const [collection, setCollection] = useState('')
  const [inside, setInside] = useState<AccountVoice[] | null>(null)                            // the voices of the chosen one
  const [query, setQuery] = useState<LibraryQuery>(START)
  const [text, setText] = useState('')                     // the search field; searched a moment after the last key
  const [found, setFound] = useState<LibraryVoice[]>([])
  const [more, setMore] = useState(false)
  const [searching, setSearching] = useState(false)
  const [pick, setPick] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [playing, setPlaying] = useState('')               // the voice whose example plays
  const [error, setError] = useState('')
  const [done, setDone] = useState('')                     // the voice added last: it can be tried with a song
  const [cloneOf, setCloneOf] = useState('')
  const [consent, setConsent] = useState(false)
  const [wish, setWish] = useState('')
  const [wishName, setWishName] = useState('')
  const [wishGender, setWishGender] = useState('')
  const [made, setMade] = useState<{ wish: string; voices: Array<{ id: string; file: string; seconds: number }> }>({ wish: '', voices: [] })

  // one step at a time: the buttons wait, and an error is shown in the panel
  const run = useCallback(async (work: () => Promise<void>): Promise<void> => {
    setBusy(true); setError('')
    try { await work() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }, [])
  const load = useCallback(async (): Promise<void> => {
    const s = await api.myvoice.online()
    setConnected(s.connected); setCredits(s.credits)
    if (!s.connected) return
    setAccount((await api.myvoice.onlineVoices()).voices)
    setCollections((await api.myvoice.onlineCollections()).collections)
    setCollection(''); setInside(null)
  }, [])
  useEffect(() => { void run(load) }, [run, load])

  const connect = (): Promise<void> => run(async () => { await api.myvoice.onlineKey(key.trim()); setKey(''); await load() })
  const disconnect = (): Promise<void> => run(async () => { quiet(); await api.myvoice.onlineKey(''); setAccount([]); setCollections([]); setCollection(''); setInside(null); setFound([]); setPick(null); await load() })

  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.search === text.trim() ? q : { ...q, search: text.trim(), page: 0 })), 500)
    return () => clearTimeout(t)
  }, [text])
  const asked = useRef(0)
  useEffect(() => {
    if (!connected || panel !== 'library') return
    const mineNow = ++asked.current                         // a slow older answer does not replace a newer one
    setSearching(true); setError('')
    api.myvoice.onlineLibrary(query)
      .then((r) => { if (mineNow === asked.current) { setFound((old) => (query.page ? [...old, ...r.voices.filter((v) => !old.some((o) => o.voice_id === v.voice_id))] : r.voices)); setMore(r.more) } })
      .catch((e: Error) => { if (mineNow === asked.current) { setError(e.message); if (!query.page) setFound([]); setMore(false) } })
      .finally(() => { if (mineNow === asked.current) setSearching(false) })
  }, [connected, panel, query])
  const filter = (part: Partial<LibraryQuery>): void => setQuery((q) => ({ ...q, ...part, page: 0 }))

  const openCollection = (id: string): Promise<void> => run(async () => {
    setCollection(id); setInside(id ? [] : null); setPick(null)
    if (id) setInside((await api.myvoice.onlineVoices(id)).voices)
  })

  const quiet = (): void => { if (playing) { void import('../../audio/engine').then((m) => m.stopPreview()); setPlaying('') } }
  /** an example made by ElevenLabs: playing it costs nothing */
  const hear = async (id: string, file?: string): Promise<void> => {
    const m = await import('../../audio/engine')
    if (playing === id) { m.stopPreview(); setPlaying(''); return }
    await run(async () => {
      const path = file ?? (await api.myvoice.onlineSample(id)).file
      const r = await m.previewSample(path)
      if (!r) throw new Error('The example of this voice could not be played.')
      setPlaying(id)
      void r.ended.then(() => setPlaying((cur) => (cur === id ? '' : cur)))
    })
  }
  const finished = (v: MyVoice): void => { onAdded(v); setDone(v.name); void api.myvoice.onlineVoices().then((r) => setAccount(r.voices)).catch(() => {}) }
  const add = (v: AccountVoice): Promise<void> => run(async () => { finished(panel === 'library' ? await api.myvoice.onlineLibraryAdd(v.voice_id) : await api.myvoice.onlineAdd(v)) })
  const clone = (): Promise<void> => run(async () => {
    const v = await api.myvoice.onlineClone(cloneOf, consent)
    setConsent(false); finished(v)
    if (v.verify) setError('ElevenLabs wants to check this voice first: confirm it once on elevenlabs.io (Voices).')
  })
  const design = (): Promise<void> => run(async () => { quiet(); const w = wish.trim(); setMade({ wish: w, voices: (await api.myvoice.onlineDesign(w)).voices }); setCredits((await api.myvoice.online()).credits) })
  const keep = (id: string): Promise<void> => run(async () => { finished(await api.myvoice.onlineDesignAdd(id, wishName.trim() || tr('Described voice'), made.wish, wishGender)); setMade((d) => ({ ...d, voices: d.voices.filter((x) => x.id !== id) })) })
  const show = (p: Panel): void => { quiet(); setPanel(p); setPick(null); setError(''); setDone('') }

  const needle = text.trim().toLowerCase()
  const list: Array<AccountVoice & Partial<LibraryVoice>> = panel === 'library' ? found : (inside ?? account).filter((v) => (!needle || v.name.toLowerCase().includes(needle)) && (!query.gender || v.gender === query.gender))
  const chosen = list.find((v) => v.voice_id === pick) ?? null
  const seconds = (v: MyVoice): number => v.recorded ?? v.seconds ?? 0
  const source = mine.find((v) => v.id === cloneOf)
  const tab = (p: Panel, label: string): React.ReactElement => (
    <button className={`btn ${panel === p ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={panel === p} style={{ fontSize: 12, justifyContent: 'flex-start' }} onClick={() => show(p)}>{label}</button>
  )

  return (
    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-mid)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, maxWidth: connected ? undefined : 720, fontSize: 12.5, color: 'var(--text-secondary)' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14, color: 'var(--text-primary)', flex: 1 }}>☁ {tr('Online voice (ElevenLabs)')}</b>
        {connected && (
          <>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{credits ? trf('Credits used: {a} of {b}.', { a: credits.used.toLocaleString(), b: credits.limit.toLocaleString() }) : tr('Connected.')}</span>
            <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={busy} onClick={() => void run(load)} title={tr('Read the voices of the account again')}>↻</button>
            <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={busy} onClick={() => void disconnect()} title={tr('Removes the key from this PC')}>{tr('Disconnect')}</button>
          </>
        )}
      </div>
      {!connected && <div>{tr('An optional paid service of another company, with your own account. It is quick on every PC, also without a graphics card. The voices recorded in this app stay on your PC and keep working without it.')}</div>}
      <div style={{ color: '#eab308' }}>{tr('When a song is sung by an online voice, its vocals are sent over the internet to ElevenLabs and cost credits of your account. The music and the lyrics are not sent; your recordings only when you clone a voice.')}</div>
      {connected === false && (
        <>
          <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 3 }}>
            <li>{tr('Make an ElevenLabs account.')} <a href="https://elevenlabs.io" target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>elevenlabs.io</a></li>
            <li>{tr('Create an API key there. It needs the permissions Voices (read and write) and Voice Changer; Voice Generation for described voices; User (read) only shows the credits here.')}</li>
            <li>{tr('Paste the key here. It is stored only on this PC.')}</li>
          </ol>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={tr('ElevenLabs API key')} autoComplete="off" style={{ flex: 1, fontSize: 12.5 }}
              onKeyDown={(e) => { if (e.key === 'Enter' && key.trim() && !busy) void connect() }} />
            <button className="btn btn-primary" disabled={busy || !key.trim()} onClick={() => void connect()}>{busy ? '…' : tr('Connect')}</button>
          </div>
        </>
      )}
      {error && <div role="alert" style={{ color: 'var(--red)', wordBreak: 'break-word' }}>{tr(error)}</div>}
      {done && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', color: 'var(--green)' }}>
          {trf('“{n}” was added to your voices.', { n: done })}
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => useUIStore.getState().setActiveView('library')} title={tr('In the Library press 🎤 Change the voice under a song and make an excerpt with this voice')}>🎵 {tr('Try it with a song')}</button>
        </div>
      )}
      {connected && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'stretch', flexWrap: 'wrap' }}>
          <div style={{ width: 172, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {tab('library', `🔎 ${tr('Voice library')}`)}
            {tab('account', `👤 ${tr('My account')}`)}
            {tab('clone', `🎤 ${tr('Clone a voice')}`)}
            {tab('design', `✨ ${tr('Describe a voice')}`)}
            {(panel === 'library' || panel === 'account') && (
              <div style={{ ...box, marginTop: 4 }}>
                {panel === 'account' && collections.length > 0 && (
                  <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('Collection')}
                    <select value={collection} disabled={busy} onChange={(e) => void openCollection(e.target.value)} title={tr('Your collections from elevenlabs.io')} style={{ width: '100%', marginTop: 4, fontSize: 12 }}>
                      <option value="">{tr('All')}</option>
                      {collections.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                    </select>
                  </label>
                )}
                {panel === 'library' && <Choice label="Kind of voice" options={KINDS} value={query.kind} onChange={(kind) => filter({ kind })} />}
                <Choice label="Gender" options={GENDERS} value={query.gender} onChange={(gender) => filter({ gender })} />
                {panel === 'library' && (
                  <>
                    <Choice label="Age" options={AGES} value={query.age} onChange={(age) => filter({ age })} />
                    <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('Language')}
                      <select value={query.language} onChange={(e) => filter({ language: e.target.value })} style={{ width: '100%', marginTop: 4, fontSize: 12 }}>
                        <option value="">{tr('All')}</option>
                        {LANGUAGES.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                      </select>
                    </label>
                  </>
                )}
              </div>
            )}
          </div>

          {(panel === 'library' || panel === 'account') && (
            <>
              <div style={{ ...box, flex: '100 1 300px' }}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('Search: name or style')} aria-label={tr('Search: name or style')} style={{ fontSize: 12.5 }} />
                <div style={{ height: 380, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {list.map((v) => (
                    <div key={v.voice_id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 8, background: pick === v.voice_id ? 'var(--accent-dim)' : undefined }}>
                      <button onClick={() => setPick(v.voice_id)} aria-pressed={pick === v.voice_id} style={{ all: 'unset', cursor: 'pointer', flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 9 }}>
                        <Face id={v.voice_id} name={v.name} size={30} />
                        <span style={{ minWidth: 0, flex: 1 }}>
                          <b style={{ display: 'block', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name}{added.includes(v.voice_id) ? ' ✓' : ''}</b>
                          <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{[details(v), v.style].filter(Boolean).join(' · ')}</span>
                        </span>
                      </button>
                      <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={busy} onClick={() => { setPick(v.voice_id); void hear(v.voice_id) }} title={tr('Plays the example ElevenLabs has for this voice. It costs no credits.')} aria-label={`${playing === v.voice_id ? tr('Stop') : tr('Listen')}: ${v.name}`}>{playing === v.voice_id ? '■' : '▶'}</button>
                    </div>
                  ))}
                  {(searching || (busy && panel === 'account' && !list.length)) && <div style={{ color: 'var(--text-muted)', padding: 8 }}>{tr('Searching…')}</div>}
                  {!searching && !(busy && panel === 'account') && !list.length && !error && <div style={{ color: 'var(--text-muted)', padding: 8 }}>{tr('No voice found. Take away a filter or search for something else.')}</div>}
                  {panel === 'library' && more && !searching && <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}>{tr('More voices')}</button>}
                </div>
                {panel === 'library' && query.kind && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('ElevenLabs has no list of singers and rappers: these are the voices whose name or description says so.')}</div>}
              </div>
              <div style={{ ...box, flex: '1 0 clamp(200px, 24%, 420px)', alignItems: 'center', textAlign: 'center', gap: 10 }}>
                {chosen ? (
                  <>
                    <Face id={chosen.voice_id} name={chosen.name} size={72} />
                    <b style={{ fontSize: 15, color: 'var(--text-primary)', wordBreak: 'break-word' }}>{chosen.name}</b>
                    <div>{details(chosen)}{chosen.accent ? ` · ${chosen.accent}` : ''}</div>
                    {chosen.description && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', maxHeight: 120, overflowY: 'auto', wordBreak: 'break-word' }}>{chosen.description}</div>}
                    <button className="btn btn-ghost" style={{ width: '100%' }} disabled={busy} onClick={() => void hear(chosen.voice_id)}>{playing === chosen.voice_id ? `■ ${tr('Stop')}` : `▶ ${tr('Listen')}`}</button>
                    <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy || added.includes(chosen.voice_id)} onClick={() => void add(chosen)}>{added.includes(chosen.voice_id) ? `✓ ${tr('added')}` : `＋ ${tr('Add')}`}</button>
                  </>
                ) : <div style={{ color: 'var(--text-muted)', margin: 'auto' }}>{tr('Choose a voice in the list to see and hear more of it.')}</div>}
              </div>
            </>
          )}

          {panel === 'clone' && (
            <div style={{ ...box, flex: '1 1 320px', gap: 10, padding: 14 }}>
              <b style={{ color: 'var(--text-primary)', fontSize: 14 }}>{tr('Clone a voice you recorded here')}</b>
              <div>{tr('ElevenLabs makes a voice from the recording you already have. No new recording is needed.')}</div>
              {!mine.length && <div style={{ color: 'var(--text-muted)' }}>{tr('There is no recorded voice yet: press Make a new voice first.')}</div>}
              {mine.map((v) => (
                <label key={v.id} style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer', border: `1px solid ${cloneOf === v.id ? 'var(--accent)' : 'var(--border-mid)'}`, borderRadius: 8, padding: '8px 10px' }}>
                  <input type="radio" name="clone-of" checked={cloneOf === v.id} disabled={seconds(v) < 20} onChange={() => { setCloneOf(v.id); setConsent(false) }} />
                  <b style={{ flex: 1, color: 'var(--text-primary)' }}>{v.name}</b>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{Math.floor(seconds(v) / 60)}:{String(Math.floor(seconds(v) % 60)).padStart(2, '0')} · {seconds(v) < 20 ? tr('too short') : seconds(v) < 60 ? tr('short: one minute or more is better') : tr('well suited')}</span>
                </label>
              ))}
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', color: '#eab308' }}>
                <input type="checkbox" checked={consent} disabled={!source} onChange={(e) => setConsent(e.target.checked)} />
                {tr('The recording of this voice may be sent to ElevenLabs over the internet. It is my own voice, or the person has agreed to it.')}
              </label>
              <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy || !source || !consent} onClick={() => void clone()}>{busy ? tr('Sending the recording…') : `☁ ${tr('Clone the voice')}`}</button>
            </div>
          )}

          {panel === 'design' && (
            <div style={{ ...box, flex: '1 1 320px', gap: 10, padding: 14 }}>
              <b style={{ color: 'var(--text-primary)', fontSize: 14 }}>{tr('Describe a voice that does not exist yet')}</b>
              <textarea value={wish} maxLength={1000} rows={3} onChange={(e) => setWish(e.target.value)} style={{ fontSize: 12.5, resize: 'vertical' }} aria-label={tr('Describe a voice')} placeholder={tr('For example: a raspy woman of about 40, warm and a little smoky, soul singer')} />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" disabled={busy || wish.trim().length < 20} onClick={() => void design()}>{busy ? '…' : `✨ ${tr('Make suggestions')}`}</button>
                <span style={{ fontSize: 11.5, color: '#eab308' }}>{tr('Costs credits of your account.')} {wish.trim().length < 20 ? tr('At least 20 characters; English works best.') : ''}</span>
              </div>
              {made.voices.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input value={wishName} maxLength={40} onChange={(e) => setWishName(e.target.value)} placeholder={tr('Name of the voice')} aria-label={tr('Name of the voice')} style={{ flex: 1, minWidth: 140, fontSize: 12.5 }} />
                  <select value={wishGender} onChange={(e) => setWishGender(e.target.value)} aria-label={tr('Gender')} style={{ fontSize: 12.5 }}>
                    <option value="">{tr('Woman or man?')}</option><option value="female">{tr('Woman')}</option><option value="male">{tr('Man')}</option>
                  </select>
                </div>
              )}
              {made.voices.map((v, i) => (
                <div key={v.id} style={{ display: 'flex', gap: 8, alignItems: 'center', border: '1px solid var(--border-mid)', borderRadius: 8, padding: '8px 10px' }}>
                  <b style={{ flex: 1, color: 'var(--text-primary)' }}>{trf('Suggestion {n}', { n: i + 1 })}</b>
                  <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={busy} onClick={() => void hear(v.id, v.file)}>{playing === v.id ? `■ ${tr('Stop')}` : `▶ ${tr('Listen')}`}</button>
                  <button className="btn btn-primary" style={{ fontSize: 11 }} disabled={busy || !wishGender} title={wishGender ? undefined : tr('Choose woman or man first: the song is then made with a fitting singer')} onClick={() => void keep(v.id)}>＋ {tr('Add')}</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
