import React, { useEffect, useRef, useState } from 'react'
import { tr, trf } from '../../i18n/tr'
import { useAIStore } from '../../stores/ai.store'
import { useAssistant } from '../../stores/assistant.store'
import { useProjectStore } from '../../stores/project.store'
import { useUIStore } from '../../stores/ui.store'
import { pickAndImport } from '../timeline/Timeline'
import { Conversation } from './Conversation'
import { openAISettings, ProviderSwitch } from './ProviderSwitch'
import './studio-assistant.css'

// what the Actions button offers: the text is what the AI is asked
const ACTIONS: Array<[icon: string, text: string]> = [
  ['✨', 'Build a song with me: ask me what I want, then start'],
  ['🥁', 'Add drums that fit my song'],
  ['🎸', 'Add a bass line that follows the chords'],
  ['🎹', 'Write chords and a melody'],
  ['🎛', 'Put fitting effects on the selected track'],
  ['📈', 'Draw an automation: a build-up before the loudest part'],
  ['🎚', 'Measure the mix and make it better'],
  ['🔎', 'What is missing in my song?'],
]

/** The AI in the Studio: a window at the bottom centre, over the tracks. It builds in the open project. */
export function StudioAssistant(): React.ReactElement {
  const messages = useAIStore((s) => s.messages)
  const isThinking = useAIStore((s) => s.isThinking)
  const { send, stop, clear, noKey } = useAssistant()
  const setChatOpen = useUIStore((s) => s.setChatOpen)
  const setDock = useUIStore((s) => s.setStudioChatDock)
  const track = useProjectStore((s) => s.project.tracks.find((t) => t.id === s.selectedTrackId))
  const [text, setText] = useState('')
  const [about, setAbout] = useState<string[]>([])             // chosen with +: what the question is about
  const [menu, setMenu] = useState<'plus' | 'actions' | null>(null)
  const [talk, setTalk] = useState(true)                        // the conversation is shown (it can be folded away)
  const [at, setAt] = useState({ x: 0, y: 0 })                  // dragged away from the middle (pixels)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const drag = useRef<{ x: number; y: number; at: { x: number; y: number } } | null>(null)

  useEffect(() => { input.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { if (isThinking || noKey) setTalk(true) }, [isThinking, noKey])
  // the field grows with the text, up to five lines
  useEffect(() => { const el = input.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(110, el.scrollHeight)}px` } }, [text])
  useEffect(() => {
    if (!menu) return
    const close = (e: PointerEvent): void => { if (!(e.target as HTMLElement).closest?.('.sa-menu, .sa-opens')) setMenu(null) }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [menu])

  const ask = (question: string): void => {
    setMenu(null)
    if (send(question + (about.length ? `\n(${about.join('; ')})` : ''))) { setText(''); setAbout([]) }
  }
  const attach = (what: string): void => { setAbout((l) => (l.includes(what) ? l : [...l, what])); setMenu(null); input.current?.focus() }
  const importFile = async (): Promise<void> => {
    setMenu(null)
    const had = new Set(useProjectStore.getState().project.tracks.map((t) => t.id))
    await pickAndImport({ startBeat: 0 })
    useProjectStore.getState().project.tracks.filter((t) => !had.has(t.id)).forEach((t) => attach(trf('Track "{name}"', { name: t.name })))
  }

  // moving the window by its upper edge; it stays inside the Studio
  const onDown = (e: React.PointerEvent): void => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, at } }
  const onMove = (e: React.PointerEvent): void => {
    const el = box.current, room = el?.parentElement
    if (!drag.current || !el || !room) return
    const side = Math.max(0, (room.clientWidth - el.offsetWidth) / 2)
    setAt({
      x: Math.max(-side, Math.min(side, drag.current.at.x + e.clientX - drag.current.x)),
      y: Math.max(-Math.max(0, room.clientHeight - el.offsetHeight - 24), Math.min(0, drag.current.at.y + e.clientY - drag.current.y)),
    })
  }

  const hasTalk = messages.length > 0 || isThinking || noKey
  return (
    <div ref={box} className="studio-assistant" style={{ transform: `translate(calc(-50% + ${at.x}px), ${at.y}px)` }}>
      <div className="sa-above">
        <button className="sa-actions sa-opens" onClick={() => setMenu(menu === 'actions' ? null : 'actions')}>⚡ {tr('Actions')}</button>
        {menu === 'actions' && (
          <div className="sa-menu sa-menu-actions">
            {ACTIONS.map(([icon, a]) => <button key={a} onClick={() => ask(tr(a))}><span>{icon}</span>{tr(a)}</button>)}
          </div>
        )}
      </div>
      <div className="sa-card">
        <div className="sa-grip" title={tr('Drag to move the window, double-click: back to the middle')}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null }} onDoubleClick={() => setAt({ x: 0, y: 0 })}><i /></div>
        {hasTalk && (
          <div className="sa-head">
            <button className="sa-fold" onClick={() => setTalk(!talk)}>{talk ? '▾' : '▸'} {tr('Conversation')}</button>
            <span style={{ flex: 1 }} />
            {!isThinking && <button className="sa-fold" onClick={clear} title={tr('Start a new conversation. The project stays as it is.')}>{tr('New conversation')}</button>}
          </div>
        )}
        {hasTalk && talk && <div className="sa-talk"><Conversation /></div>}
        {about.length > 0 && (
          <div className="sa-about">{about.map((a) => <span key={a}>{a}<button onClick={() => setAbout(about.filter((x) => x !== a))} title={tr('Remove')}>×</button></span>)}</div>
        )}
        <div className="sa-row">
          <button className="sa-icon sa-opens" title={tr('Add: the selected track, the loop, or a file')} onClick={() => setMenu(menu === 'plus' ? null : 'plus')}>+</button>
          {menu === 'plus' && (
            <div className="sa-menu sa-menu-plus">
              <button disabled={!track} onClick={() => track && attach(trf('Track "{name}"', { name: track.name }))}><span>🎯</span>{track ? trf('Selected track: {name}', { name: track.name }) : tr('Selected track (none)')}</button>
              <button onClick={() => attach(tr('Only the bars of the loop'))}><span>🔁</span>{tr('Only the bars of the loop')}</button>
              <button onClick={() => void importFile()}><span>📁</span>{tr('Audio or MIDI file into the Studio…')}</button>
            </div>
          )}
          <textarea ref={input} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('What should the AI build or change in your song?')}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(text) } }} />
          <ProviderSwitch style={{ flexShrink: 0 }} />
          <button className="sa-icon" title={tr('AI settings')} onClick={openAISettings}>⚙</button>
          <button className="sa-icon" title={tr('Show at the side')} onClick={() => setDock('side')}>
            <svg width="15" height="13" viewBox="0 0 15 13"><rect x="0.7" y="0.7" width="13.6" height="11.6" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" /><rect x="9" y="1.5" width="4.6" height="10" fill="currentColor" /></svg>
          </button>
          <button className="sa-send" disabled={!isThinking && !text.trim()} title={!isThinking ? tr('Send') : text.trim() ? tr('Send as soon as the AI is done') : tr('Stop')} onClick={() => (isThinking && !text.trim() ? stop() : ask(text))}>{isThinking && !text.trim() ? '■' : '↑'}</button>
          <button className="sa-icon" title={tr('Close')} onClick={() => setChatOpen(false)}>×</button>
        </div>
      </div>
    </div>
  )
}
