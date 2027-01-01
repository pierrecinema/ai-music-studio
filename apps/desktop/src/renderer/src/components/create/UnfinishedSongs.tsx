// Songs whose voice exchange was cut off (the PC went down, the app was closed): go on where it stopped, or forget them.
import React, { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { tr, trf } from '../../i18n/tr'

export function UnfinishedSongs({ busy, onJob, onError }: { busy: boolean; onJob: (id: string) => void; onError: (text: string) => void }): React.ReactElement | null {
  const [songs, setSongs] = useState<Array<{ id: string; title: string }>>([])
  useEffect(() => {
    let stop = false
    if (!busy) api.music.unfinished().then((r) => { if (!stop) setSongs(r.songs ?? []) }).catch(() => { /* not reachable yet */ })
    return () => { stop = true }
  }, [busy])
  if (busy || songs.length === 0) return null
  const drop = (id: string): void => setSongs((l) => l.filter((s) => s.id !== id))
  return (
    <>
      {songs.map((s) => (
        <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 12px', borderBottom: '1px solid var(--border-subtle)', fontSize: 12, color: 'var(--yellow)' }}>
          <span style={{ flex: '1 1 260px' }}>{trf('The voice exchange of “{title}” was interrupted. You can let it finish now.', { title: s.title })}</span>
          <button className="btn btn-primary" style={{ fontSize: 11.5 }}
            onClick={() => void api.music.continueUnfinished(s.id).then((r) => { drop(s.id); onJob(r.jobId) }).catch((e) => { drop(s.id); onError((e as Error).message) })}>{tr('Finish the exchange')}</button>
          <button className="btn btn-ghost" style={{ fontSize: 11.5 }} title={tr('The song without the new voice stays in the library')}
            onClick={() => { drop(s.id); void api.music.forgetUnfinished(s.id) }}>{tr('Discard')}</button>
        </div>
      ))}
    </>
  )
}
