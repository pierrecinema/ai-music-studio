// MIDI learn for every control that carries data-learn="<track id>|<value>" (volume, pan, sends, every setting of an effect):
// click the control, press Ctrl+M, move a knob on the MIDI device. Or right-click the control. Mounted once in App.
import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { cancelLearn, holder, learn, linkOf, unlink, useMidiHw } from '../../midi/hardware'
import { keyLabel, type Target } from '../../midi/devices'
import { INSERT_LABEL, INSERT_PARAMS } from '../../audio/fx'
import { useAudioStore } from '../../stores/audio.store'
import { useProjectStore } from '../../stores/project.store'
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


/** what a control is called on the screen: "Audio 1 · Delay: Feedback" */
function nameOf(target: Target): string {
  if (target.kind === 'master') return `Master · ${tr('Volume')}`
  if (target.kind !== 'param') return ''
  const t = holder(target.trackId), key = target.key
  const value = (): string => {
    if (key === 'volume') return tr('Volume')
    if (key === 'pan') return tr('Pan')
    if (key.startsWith('send:')) return `Send ${useProjectStore.getState().project.tracks.find((x) => x.id === key.slice(5))?.name ?? ''}`.trim()
    const i = key.lastIndexOf(':'), id = key.slice(3, i), what = key.slice(i + 1)
    const fx = t?.fx?.find((f) => f.id === id)
    if (!fx) return tr('Effect')
    const setting = what === 'wet' ? tr('Amount') : fx.type === 'vst' ? fx.paramNames?.[what] ?? `#${what}` : tr(INSERT_PARAMS[fx.type].find((d) => d.key === what)?.label ?? what)
    return `${fx.type === 'vst' ? fx.vst?.name ?? tr('VST plugin') : tr(INSERT_LABEL[fx.type])}: ${setting}`
  }
  return `${t?.track?.name ?? 'Master'} · ${value()}`
}
/** shows on the controls of a value that it is being learned, or was linked: the one that was clicked, else every one of that value */
function show(target: Target, attribute: string): () => void {
  const same = [...document.querySelectorAll('[data-learn]')].filter((el) => JSON.stringify(targetOf(el)) === JSON.stringify(target))
  const clicked = same.filter((el) => el.hasAttribute(MARK))
  const list = clicked.length ? clicked : same
  list.forEach((el) => el.setAttribute(attribute, ''))
  return () => list.forEach((el) => el.removeAttribute(attribute))
}

/** Ctrl+M: learns the control that was clicked last. false: none is marked */
export function learnMarked(): boolean {
  const el = document.querySelector(`[${MARK}]`)
  if (!el) return false
  learn('*', targetOf(el))
  return true
}

export function MidiLearn(): React.ReactElement | null {
  const waiting = useMidiHw((s) => (s.learning?.device === '*' ? s.learning.target : null))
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
    const hide = show(waiting, 'data-learn-waiting')
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelLearn() } }
    window.addEventListener('keydown', key, true)
    return () => { hide(); window.removeEventListener('keydown', key, true) }
  }, [waiting])
  useEffect(() => {
    if (!learned) return
    const hide = show(learned.target, 'data-learn-done')
    const t = window.setTimeout(() => useMidiHw.setState({ learned: null }), 3000)
    return () => { hide(); window.clearTimeout(t) }
  }, [learned])
  const link = menu && linkOf(menu.target)
  const item: React.CSSProperties = { padding: '5px 10px', cursor: 'pointer', borderRadius: 4, whiteSpace: 'nowrap' }
  return createPortal(
    <>
      {(waiting || learned || note) && (
        <div role="status" data-learn-hint="" style={{ position: 'fixed', left: '50%', bottom: 46, transform: 'translateX(-50%)', zIndex: 3200, padding: '8px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: 600,
          background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--accent)', boxShadow: '0 6px 20px rgba(0,0,0,0.5)' }}>
          {(waiting || learned) && <b style={{ color: waiting ? 'var(--accent-light)' : 'var(--green)', marginRight: 8 }}>{nameOf(waiting ?? learned!.target)}</b>}
          {waiting ? tr('Move a knob or fader on your MIDI device now (Esc: cancel)') : learned ? trf('Linked with {knob}', { knob: keyLabel(learned.knob) }) : trf('{why}: only the movements of knobs and faders are recorded.', { why: tr(note!) })}
        </div>
      )}
      {menu && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 3100 }} data-learn-menu="" onPointerDown={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null) }}>
          <div onPointerDown={(e) => e.stopPropagation()} style={{ position: 'fixed', left: menu.x, top: menu.y, background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)', borderRadius: 6, padding: 4, fontSize: 12, color: 'var(--text-primary)', boxShadow: '0 6px 18px rgba(0,0,0,0.5)' }}>
            <div style={{ padding: '4px 10px 6px', fontWeight: 600, color: 'var(--text-muted)' }}>{nameOf(menu.target)}{link ? ` · ${keyLabel(link.key)}` : ''}</div>
            <div style={item} onClick={() => { learn('*', menu.target); setMenu(null) }}>{tr('Learn a MIDI knob…')}</div>
            {link && <div style={{ ...item, color: 'var(--red)' }} onClick={() => { unlink(menu.target); setMenu(null) }}>{trf('Remove the link with {knob}', { knob: keyLabel(link.key) })}</div>}
          </div>
        </div>
      )}
    </>, document.body)
}
