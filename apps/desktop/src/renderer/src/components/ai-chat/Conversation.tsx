import React, { useEffect, useRef, useState } from 'react'
import { tr, trf } from '../../i18n/tr'
import { isDayLimit } from '../../lib/aiErrors'
import type { AIStep } from '../../lib/aiSteps'
import { providerInfo } from '../../lib/aiProviders'
import { modelFor, readyProviders, useAIStore } from '../../stores/ai.store'
import { useAssistant } from '../../stores/assistant.store'
import { useMusicJob } from '../../stores/musicJob.store'
import { useProjectStore } from '../../stores/project.store'
import { useUIStore } from '../../stores/ui.store'
import { importAudioFiles } from '../timeline/Timeline'
import { openAISettings } from './ProviderSwitch'
import { otherGenres } from '../../lib/songgen'

const card: React.CSSProperties = { margin: '4px 0', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-primary)', fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }
const stepLine: React.CSSProperties = { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }

const stepText = (s: AIStep): string => tr(s.kind) + (s.what ? `: ${s.what}` : '')

/** who is working and for how long; a slow service looks different from a stuck one */
function Working(): React.ReactElement | null {
  const { working, next, setNext, stop } = useAssistant()
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  if (!working) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--text-secondary)' }}>
        <span>{trf('{ai} is working… {s} s', { ai: working.ai, s: Math.max(0, Math.round((now - working.since) / 1000)) })}</span>
        <button className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 8px' }} onClick={stop}>■ {tr('Stop')}</button>
      </div>
      {next && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>
          <span style={{ whiteSpace: 'pre-wrap' }}>{tr('Next, as soon as this is done:')} {next}</span>
          <button className="btn btn-ghost" style={{ fontSize: 11, padding: '0 6px' }} title={tr('Remove')} onClick={() => setNext(null)}>×</button>
        </div>
      )}
    </div>
  )
}

/** The conversation with the AI: messages, what it did, its questions with answers to click, the song it is making. */
export function Conversation(): React.ReactElement {
  const messages = useAIStore((s) => s.messages)
  const isThinking = useAIStore((s) => s.isThinking)
  const ai = useAIStore()
  const spare = providerInfo(ai.provider).spare
  const { noKey, setNoKey, jobId, steps, before, after, send, retry, takeBack } = useAssistant()
  const project = useProjectStore((s) => s.project)
  const job = useMusicJob((s) => s.job)
  const shownJob = job && job.id === jobId ? job : null
  const bottomRef = useRef<HTMLDivElement>(null)
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [messages, isThinking, noKey, steps.length])

  // the last answer can be taken back as long as nothing else was changed after it
  const undone = !!before && project === before
  const canTakeBack = !isThinking && !!before && (undone || project === after)
  return (
    <>
      {messages.map((msg, i) => {
        const last = i === messages.length - 1
        return (
          <div key={i} style={{ marginBottom: 10, display: 'flex', flexDirection: 'column', alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start', gap: 6 }}>
            <div style={{
              maxWidth: '86%', padding: '8px 10px',
              borderRadius: msg.role === 'user' ? '10px 10px 2px 10px' : '10px 10px 10px 2px',
              background: msg.role === 'user' ? 'var(--accent)' : 'var(--bg-primary)',
              color: msg.role === 'user' ? 'white' : 'var(--text-primary)',
              fontSize: 12, lineHeight: 1.5, border: msg.role === 'assistant' ? '1px solid var(--border)' : 'none', whiteSpace: 'pre-wrap', userSelect: 'text'
            }}>
              {msg.content}
            </div>
            {!!msg.steps?.length && (
              <details style={{ maxWidth: '86%' }}>
                <summary style={{ ...stepLine, cursor: 'pointer' }}>{trf('{n} changes in the project', { n: msg.steps.length })}</summary>
                {msg.steps.map((s, k) => <div key={k} style={stepLine}>✓ {stepText(s)}</div>)}
              </details>
            )}
            {last && !isThinking && (!!msg.choices?.length || msg.failed || canTakeBack) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {msg.choices?.map((c) => <button key={c} className="btn btn-primary" style={{ fontSize: 11 }} onClick={() => send(c)}>{c}</button>)}
                {otherGenres(msg.choices ?? [], tr).map((g) => <button key={g} className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => send(g)}>{g}</button>)}
                {msg.failed && !isDayLimit(msg.content) && <button className="btn btn-primary" style={{ fontSize: 11 }} onClick={() => retry()}>↻ {trf('Try again with {ai}', { ai: tr(providerInfo(ai.provider).short) })}</button>}
                {msg.failed && spare && modelFor(ai, ai.provider) !== spare.model && (
                  <button className={isDayLimit(msg.content) ? 'btn btn-primary' : 'btn btn-ghost'} style={{ fontSize: 11 }} title={tr('The same question to this model. It has the most free requests and answers from now on.')}
                    onClick={() => retry(ai.provider, spare.model)}>{trf('Go on with {ai}', { ai: spare.name })}</button>
                )}
                {msg.failed && readyProviders(ai).filter((p) => p !== ai.provider).map((p) => (
                  <button key={p} className="btn btn-ghost" style={{ fontSize: 11 }} title={tr('The same question to this AI. It answers from now on.')} onClick={() => retry(p)}>{trf('Go on with {ai}', { ai: tr(providerInfo(p).short) })}</button>
                ))}
                {canTakeBack && <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={takeBack}
                  title={tr('The project as it was before this answer. Your own Undo (Ctrl+Z) works as well.')}>{undone ? `↷ ${tr('Bring back')}` : `↶ ${tr('Take back')}`}</button>}
              </div>
            )}
          </div>
        )
      })}
      {noKey && (
        <div style={{ ...card, border: '1px solid var(--accent)', alignItems: 'flex-start' }}>
          {tr('This AI has no key yet. Enter one in Settings → AI; some services give a free key.')}
          <button className="btn btn-primary" style={{ fontSize: 11 }} onClick={() => { setNoKey(false); openAISettings() }}>{tr('Settings')}</button>
        </div>
      )}
      {isThinking && (
        <div style={{ padding: '4px 10px 8px' }}>
          {steps.slice(-4).map((s, k) => <div key={steps.length - k} style={stepLine}>{s.ok ? '✓' : '·'} {stepText(s)}</div>)}
          <div style={{ display: 'flex', gap: 4, paddingTop: 6 }}>
            {[0, 1, 2].map((i) => <div key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', animation: `pulse 1s ${i * 0.2}s infinite` }} />)}
          </div>
          <Working />
        </div>
      )}
      {shownJob && (
        // a song the AI is making: progress, then into the Studio or the Library
        <div style={{ ...card, border: '1px solid var(--border-mid)', gap: 6 }}>
          <span>🎵 {shownJob.status === 'done' ? trf('Ready: {n} song(s) in the Library', { n: shownJob.results.length })
            : shownJob.status === 'error' ? trf('The song could not be made: {m}', { m: shownJob.error ?? '' })
            : shownJob.status === 'cancelled' ? tr('Cancelled')
            : tr('Making the song…') + ` ${shownJob.stage_text ?? ''}${shownJob.step && shownJob.step_total ? ` ${Math.round((shownJob.step / shownJob.step_total) * 100)} %` : ''}`}</span>
          {shownJob.status === 'done' && shownJob.results.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" style={{ fontSize: 11 }} onClick={() => void (async () => {
                for (const res of shownJob.results) await importAudioFiles([res.audio_file], { startBeat: 0 })
                useUIStore.getState().setActiveView('timeline')
              })()}>{tr('Add to the Studio')}</button>
              <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => useUIStore.getState().setActiveView('library')}>{tr('Open Library')}</button>
            </div>
          )}
        </div>
      )}
      <div ref={bottomRef} />
    </>
  )
}
