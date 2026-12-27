// A voice from an audio file: no recording and no training. Only with the confirmation that the user may use the voice.
import React, { useState } from 'react'
import { api, type MyVoice } from '../../lib/api'
import { tr } from '../../i18n/tr'

const fileName = (p: string): string => p.split(/[\\/]/).pop() ?? p

export function UploadVoice({ onDone, onCancel }: { onDone: (v: MyVoice, noisy: boolean) => void; onCancel: () => void }): React.ReactElement {
  const [files, setFiles] = useState<string[]>([])
  const [name, setName] = useState('')
  const [gender, setGender] = useState('')
  const [permission, setPermission] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const choose = async (): Promise<void> => {
    const got = await window.api.dialog.openAudio()
    if (!got?.length) return
    setFiles(got); setError(''); setPermission(false)                  // another voice needs its own confirmation
    if (!name.trim()) setName(fileName(got[0]).replace(/\.[^.]+$/, '').slice(0, 40))
  }
  const make = async (): Promise<void> => {
    setBusy(true); setError('')
    try { const v = await api.myvoice.upload({ name, files, gender, permission }); onDone(v, v.noisy) }
    catch (e) { setError(tr((e as Error).message)); setBusy(false) }
  }

  return (
    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-mid)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 640, fontSize: 12.5, color: 'var(--text-secondary)' }}>
      <b style={{ fontSize: 14, color: 'var(--text-primary)' }}>{tr('Voice from an audio file')}</b>
      <div>{tr('A clear recording of one person without music, 30 seconds to 2 minutes. The voice can be used at once. Training it later makes it sound more alike.')}</div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn btn-ghost" disabled={busy} onClick={() => void choose()}>🎵 {tr('Choose audio file…')}</button>
        <span style={{ wordBreak: 'break-all' }}>{files.map(fileName).join(', ')}</span>
      </div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{tr('Name')}
          <input value={name} maxLength={40} disabled={busy} onChange={(e) => setName(e.target.value)} style={{ width: 200 }} /></label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{tr('Voice type')}
          <select value={gender} disabled={busy} onChange={(e) => setGender(e.target.value)}>
            <option value="">{tr('Automatic')}</option>
            <option value="male">{tr('Male voice')}</option>
            <option value="female">{tr('Female voice')}</option>
          </select></label>
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', color: 'var(--text-primary)' }}>
        <input type="checkbox" checked={permission} disabled={busy || !files.length} onChange={(e) => setPermission(e.target.checked)} />
        <span>{tr('This is my own voice, or I have the permission of this person to use it.')}</span>
      </label>
      {error && <div style={{ color: 'var(--red)' }}>{error}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-primary" disabled={busy || !files.length || !name.trim() || !permission} onClick={() => void make()}>{busy ? tr('Making the voice…') : tr('Make the voice')}</button>
        <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>{tr('Cancel')}</button>
      </div>
    </div>
  )
}
