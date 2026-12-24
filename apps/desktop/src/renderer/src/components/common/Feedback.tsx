import React, { useState } from 'react'
import { api } from '../../lib/api'
import { useProjectStore } from '../../stores/project.store'
import { copyText } from '../../lib/clipboard'
import { diagIsOn, flushDiag, setDiag } from '../../lib/diagLog'
import { fitIssueUrl, issueTitle, recentCrashEntries, redactPaths, tailLines } from '../../lib/issueReport'
import { actionsText, lastActions } from '../../lib/lastActions'
import { useUIStore } from '../../stores/ui.store'
import { tr } from '../../i18n/tr'

const MIN_NOTE = 10       // letters: enough for "no sound" and a word more, not for an empty report

// Collects what a developer needs to understand a problem. Nothing is sent anywhere: the user copies it or
// opens a prepared GitHub issue. "compact" is the short form for the address of that issue.
export async function buildReport(note: string, compact = false): Promise<string> {
  const { project } = useProjectStore.getState()
  const [cap, eng, log, crash] = await Promise.all([
    api.system.capabilities().catch(() => null),
    window.api.engines.status().catch(() => null),
    window.api.server.logTail().catch(() => ''),
    window.api.feedback.crashTail().catch(() => '')
  ])
  const errors = recentCrashEntries(crash, Date.now(), 7, compact ? 15 : 40)
  const errorText = (errors.text || '(none in the last 7 days)') + (errors.hidden ? `\n(${errors.hidden} older errors hidden)` : '')
  let hardware: string
  let engines: string
  if (!cap) hardware = 'backend not reachable'
  else if (compact) {
    const notReady = cap.features.filter((f) => f.status !== 'ready').map((f) => `${f.id}: ${f.status}`).join(', ')
    hardware = `tier ${cap.tier}; ${JSON.stringify(cap.machine)}\nnot ready: ${notReady || '-'}`
  } else {
    hardware = JSON.stringify({ tier: cap.tier, machine: cap.machine, features: cap.features.map((f) => `${f.id}: ${f.status} ${f.reason}`) }, null, 1)
  }
  if (compact && eng && typeof eng === 'object' && 'installed' in eng) {
    const e = eng as unknown as { installed: Record<string, boolean>; pythonVersion?: string; gpu?: string; serverReady?: boolean }
    const names = Object.keys(e.installed)
    engines = `python ${e.pythonVersion ?? '?'}, gpu ${e.gpu ?? '?'}, backend ${e.serverReady ? 'ready' : 'not ready'}\n` +
      `installed: ${names.filter((k) => e.installed[k]).join(', ')}\nmissing: ${names.filter((k) => !e.installed[k]).join(', ') || '-'}`
  } else engines = JSON.stringify(eng, null, 1)
  const lines = [
    `AI Music Studio v${__APP_VERSION__}`,
    `Windows: ${navigator.userAgent}`,
    '',
    '== What happened ==',
    note.trim() || '(not described)',
    '',
    '== Last actions ==',
    `page: ${useUIStore.getState().activeView}`,
    actionsText(lastActions().slice(compact ? -5 : -8)),
    '',
    '== Project ==',
    `${project.tracks.length} tracks, ${project.bpm} BPM, ` +
      `${project.tracks.reduce((n, t) => n + t.clips.length, 0)} clips`,
    '',
    '== Hardware ==',
    hardware,
    '',
    '== Engines ==',
    engines,
    '',
    '== Errors of the app (last 7 days) ==',
    errorText,
    '',
    compact ? '== Backend log (last lines) ==' : '== Backend log (end) ==',
    compact ? tailLines(log, 25) : log
  ]
  return redactPaths(lines.join('\n'))
}

// Prepares a GitHub issue: the full report goes to the clipboard, the browser opens the "new issue" page with the
// start and the end of it filled in. The user reads it and decides to press Submit. Nothing is sent by the app.
export async function prepareIssue(note: string, kind: 'problem' | 'crash'): Promise<{ copied: boolean; cut: boolean; opened: boolean }> {
  const [report, short] = await Promise.all([buildReport(note), buildReport(note, true)])
  const { url, cut } = fitIssueUrl(issueTitle(note, kind, __APP_VERSION__), short)
  const copied = await copyText(report)
  const opened = await window.api.feedback.openIssue(url)
  return { copied, cut, opened }
}

export function FeedbackButton(): React.ReactElement {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'copied' | 'failed' | 'issue'>('idle')

  const described = note.trim().length >= MIN_NOTE

  const copy = async (): Promise<void> => {
    setState('busy')
    try {
      setState((await copyText(await buildReport(note))) ? 'copied' : 'failed')
    } catch { setState('failed') }
  }

  const toGithub = async (): Promise<void> => {
    setState('busy')
    try {
      const r = await prepareIssue(note, 'problem')
      setState(r.opened ? 'issue' : 'failed')
    } catch { setState('failed') }
  }

  return (
    <>
      <button onClick={() => { setOpen(true); setState('idle') }} title={tr('Report a problem or an idea')}
        style={{ background: 'none', border: 'none', color: 'var(--accent-light)', cursor: 'pointer', fontSize: 10, flexShrink: 0, whiteSpace: 'nowrap', minWidth: 'max-content', padding: '0 10px' }}>
        {tr('Feedback')}
      </button>
      {open && (
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 9700, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} style={{ width: 'min(520px, 100%)', background: 'var(--bg-primary)', border: '1px solid var(--border-mid)', borderRadius: 10, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{tr('Feedback')}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {tr('Describe what you did and what went wrong (or what you wish for). The report adds your system details,\n              the engine status and the last log lines.')} <b>{tr('Nothing is sent automatically')}</b>{tr(': you copy the report and paste it into\n              a GitHub issue or a message.')}
            </div>
            <div style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--orange)', border: '1px solid var(--orange)', borderRadius: 8, padding: '7px 10px' }}>
              <b>{tr('Careful with advice on GitHub:')}</b> {tr('only the owner (pierrecinema) and the assistant Claude answer in the issues of this project. Spam accounts post fake “fixes” with PowerShell commands. Never run a command from a comment.')}
            </div>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={5} placeholder={tr('e.g. I pressed Create with 300 seconds and the track was only 30 seconds long.')}
              style={{ width: '100%', resize: 'vertical' }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="btn btn-primary" disabled={state === 'busy'} onClick={() => void copy()}>
                {state === 'busy' ? tr('Preparing…') : tr('Copy report')}
              </button>
              <button className="btn btn-primary" disabled={state === 'busy' || !described} onClick={() => void toGithub()} title={tr('Opens GitHub in your browser with the report filled in. You read it and press Submit; nothing is sent without you.')}>{tr('Report on GitHub')}</button>
              <button className="btn btn-ghost" onClick={() => void window.api.feedback.openIssues()}>{tr('Open GitHub issues')}</button>
              <button className="btn btn-ghost" onClick={() => void window.api.feedback.showCrashLog()}>{tr('Show error log')}</button>
              <span style={{ flex: 1 }} />
              <button className="btn btn-ghost" onClick={() => setOpen(false)}>{tr('Close')}</button>
            </div>
            {!described && <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{tr('To report on GitHub, first write in one sentence what you did and what happened. Without it we cannot help.')}</div>}
            {state === 'issue' && <div style={{ color: 'var(--green)', fontSize: 12 }}>{tr('GitHub is open in your browser. Read the text and press Submit. The full report is also in the clipboard (Ctrl+V) if the text there is cut.')}</div>}
            {state === 'copied' && <div style={{ color: 'var(--green)', fontSize: 12 }}>{tr('Copied. Paste it into the issue (Ctrl+V).')}</div>}
            {state === 'failed' && <div style={{ color: 'var(--red)', fontSize: 12 }}>{tr('Could not copy to the clipboard.')}</div>}
            <DiagSection note={note} />
          </div>
        </div>
      )}
    </>
  )
}

// Testers: record a detailed log, then copy it or save it as a file and send it to us.
function DiagSection({ note }: { note: string }): React.ReactElement {
  const [on, setOn] = useState(diagIsOn())
  const [msg, setMsg] = useState<string | null>(null)
  const full = async (): Promise<string> => { flushDiag(); await new Promise((r) => setTimeout(r, 150)); return window.api.diag.collect(await buildReport(note)) }
  const act = async (fn: () => Promise<string | null>): Promise<void> => { setMsg(tr('Preparing…')); try { setMsg(await fn()) } catch (e) { setMsg((e as Error).message) } }
  return (
    <div style={{ borderTop: '1px solid var(--border-mid)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <b style={{ fontSize: 13, color: 'var(--text-primary)', flex: 1 }}>{tr('Detailed log')}</b>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: on ? 'var(--red)' : 'var(--text-secondary)', cursor: 'pointer' }}>
          <input type="checkbox" checked={on} onChange={async (e) => { setOn(await setDiag(e.target.checked)) }} />
          {on ? tr('Recording') : tr('Record a detailed log')}
        </label>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
        {tr('Switch it on, repeat what went wrong, then copy the log or save it as a file and send it to us (GitHub issue, e-mail or message). It contains what you clicked, warnings and errors of the app and the log of the AI backend: no audio, no lyrics of your songs beyond what you typed into the AI fields, no passwords. It stays on after a restart until you switch it off.')}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-ghost" onClick={() => void act(async () => ((await copyText(await full())) ? tr('Log copied. Paste it with Ctrl+V.') : tr('Could not copy to the clipboard.')))}>{tr('Copy log')}</button>
        <button className="btn btn-ghost" onClick={() => void act(async () => { const p = await window.api.diag.save(await full()); return p ? tr('Saved:') + ' ' + p : null })}>{tr('Save log as file…')}</button>
        <button className="btn btn-ghost" onClick={() => void act(async () => { await window.api.diag.clear(); return tr('Log cleared.') })}>{tr('Clear log')}</button>
      </div>
      {msg && <div style={{ fontSize: 12, color: 'var(--green)', wordBreak: 'break-all' }}>{msg}</div>}
    </div>
  )
}
