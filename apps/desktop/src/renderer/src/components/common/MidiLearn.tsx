// MIDI learn for every control that carries data-learn="<track id>|<value>" (volume, pan, sends, every setting of an effect):
// click the control, press Ctrl+M, move a knob on the MIDI device. Or right-click the control. Mounted once in App.
import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { cancelLearn, learn, linkOf, unlink, useMidiHw } from '../../midi/hardware'
import { keyLabel, type Target } from '../../midi/devices'
import { useAudioStore } from '../../stores/audio.store'
import { tr, trf } from '../../i18n/tr'

const MARK = 'data-learn-marked'

/** the attribute of a control: which value of which track it moves */
export const learnKey = (trackId: string, key: string): { 'data-learn': string } => ({ 'data-learn': `${trackId}|${key}` })

const targetOf = (el: Element): Target => {
  const [trackId, ...key] = (el.getAttribute('data-learn') ?? '').split('|')
  return trackId === 'master' ? { kind: 'master' } : { kind: 'param', trackId, key: key.join('|') }
}
// a control that is switched off (its curve decides) gets no mouse events of its own: look what lies under the mouse
const under = (x: number, y: number): Element | null => {
  for (const el of document.elementsFromPoint(x, y)) { const c = el.closest('[data-learn]'); if (c) return c }
  return null
}
const mark = (el: Element | null): void => {
  document.querySelectorAll(`[${MARK}]`).forEach((x) => x.removeAttribute(MARK))
  el?.setAttribute(MARK, '')
}

/** Ctrl+M: learns the control that was clicked last. false: none is marked */
export function learnMarked(): boolean {
  const el = document.querySelector(`[${MARK}]`)
  if (!el) return false
  learn('*', targetOf(el))
  return true
}

export function MidiLearn(): React.ReactElement | null {
  const waiting = useMidiHw((s) => s.learning?.device === '*')
  const learned = useMidiHw((s) => s.learned)
  const note = useAudioStore((s) => (s.isRecording ? s.recNote : null))
  const [menu, setMenu] = useState<{ x: number; y: number; target: Target } | null>(null)
  useEffect(() => {
    const press = (e: PointerEvent): void => { if (!(e.target as Element | null)?.closest?.('[data-learn-menu]')) mark(under(e.clientX, e.clientY)) }
    const ask = (e: MouseEvent): void => {
      const el = under(e.clientX, e.clientY)
      if (!el || (e.target as Element | null)?.closest?.('[data-learn-menu]')) return
      e.preventDefault(); e.stopPropagation()
      mark(el)
      setMenu({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 80), target: targetOf(el) })
    }
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('contextmenu', ask, true)
    return () => { window.removeEventListener('pointerdown', press, true); window.removeEventListener('contextmenu', ask, true) }
  }, [])
  useEffect(() => {
    if (!waiting) return
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelLearn() } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [waiting])
  useEffect(() => {
    if (!learned) return
    const t = window.setTimeout(() => useMidiHw.setState({ learned: null }), 2500)
    return () => window.clearTimeout(t)
  }, [learned])
  const link = menu && linkOf(menu.target)
  const item: React.CSSProperties = { padding: '5px 10px', cursor: 'pointer', borderRadius: 4, whiteSpace: 'nowrap' }
  return createPortal(
    <>
      {(waiting || learned || note) && (
        <div role="status" data-learn-hint="" style={{ position: 'fixed', left: '50%', bottom: 46, transform: 'translateX(-50%)', zIndex: 3200, padding: '8px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: 600,
          background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--accent)', boxShadow: '0 6px 20px rgba(0,0,0,0.5)' }}>
          {waiting ? tr('Move a knob or fader on your MIDI device now (Esc: cancel)') : learned ? trf('Linked with {knob}', { knob: keyLabel(learned) }) : trf('{why}: only the movements of knobs and faders are recorded.', { why: tr(note!) })}
        </div>
      )}
      {menu && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 3100 }} data-learn-menu="" onPointerDown={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null) }}>
          <div onPointerDown={(e) => e.stopPropagation()} style={{ position: 'fixed', left: menu.x, top: menu.y, background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)', borderRadius: 6, padding: 4, fontSize: 12, color: 'var(--text-primary)', boxShadow: '0 6px 18px rgba(0,0,0,0.5)' }}>
            <div style={item} onClick={() => { learn('*', menu.target); setMenu(null) }}>{tr('Learn a MIDI knob…')}</div>
            {link && <div style={{ ...item, color: 'var(--red)' }} onClick={() => { unlink(menu.target); setMenu(null) }}>{trf('Remove the link with {knob}', { knob: keyLabel(link.key) })}</div>}
          </div>
        </div>
      )}
    </>, document.body)
}
