// MIDI learn for every control that carries data-learn="<track id>|<value>" (volume, pan, sends, every setting of an effect):
// Ctrl+M shows all of them: click one, move a knob on the MIDI device, click the next one, Esc ends it. A control that was
// clicked before Ctrl+M is the first one. Or right-click a control. An open automation lane is one too (data-learn-lane: its
// curve, which stands for its header). Mounted once in App.
import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { cancelLearn, holder, learn, linkOf, mappingsOf, unlink, useMidiHw } from '../../midi/hardware'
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
  for (const el of document.elementsFromPoint(x, y)) {
    const c = el.closest('[data-learn], [data-learn-lane]')
    const lane = c?.getAttribute('data-learn-lane')
    if (c) return lane ? [...document.querySelectorAll('[data-lane-head]')].find((h) => h.getAttribute('data-learn') === lane) ?? null : c
  }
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

/** Ctrl+M: shows what can be linked, or ends it. The control that was clicked last is asked for at once. */
export function toggleMapping(): void {
  if (useMidiHw.getState().mapping) { cancelLearn(); return }
  const el = document.querySelector(`[${MARK}]`)
  if (el) learn('*', targetOf(el))
  useMidiHw.setState({ mapping: true })
}

interface Frame { x: number; y: number; w: number; h: number; knob: string | null }
/** where the controls are that can be seen now, and what each is linked with */
function framesNow(): Frame[] {
  const links = new Map<string, string>()
  for (const name of Object.keys(useMidiHw.getState().devices)) for (const m of mappingsOf(name)) links.set(JSON.stringify(m.target), keyLabel(m.key))
  const out: Frame[] = []
  for (const el of document.querySelectorAll('[data-learn]')) {
    const box = (el.getBoundingClientRect().width ? el : el.firstElementChild)?.getBoundingClientRect()
    if (!box?.width) continue
    const x = Math.max(0, box.left), y = Math.max(0, box.top), right = Math.min(window.innerWidth, box.right), bottom = Math.min(window.innerHeight, box.bottom)
    if (right - x < 6 || bottom - y < 6) continue
    if (under((x + right) / 2, (y + bottom) / 2) !== el && under(x + 4, (y + bottom) / 2) !== el) continue        // scrolled away, or something lies over it
    out.push({ x, y, w: right - x, h: bottom - y, knob: links.get(JSON.stringify(targetOf(el))) ?? null })
  }
  return out
}
function Frames(): React.ReactElement {
  const [list, setList] = useState<Frame[]>([])
  useEffect(() => {
    let last = ''
    const look = (): void => { const now = framesNow(), text = JSON.stringify(now); if (text !== last) { last = text; setList(now) } }
    look()
    const t = window.setInterval(look, 200)
    return () => window.clearInterval(t)
  }, [])
  return (
    <>
      {list.map((f, i) => (
        <div key={i} data-learn-frame={f.knob ?? ''} style={{ position: 'fixed', left: f.x, top: f.y, width: f.w, height: f.h, zIndex: 3050, pointerEvents: 'none', borderRadius: 4, boxSizing: 'border-box',
          border: `1px ${f.knob ? 'solid' : 'dashed'} ${f.knob ? 'var(--green)' : 'var(--accent-light)'}`, background: `color-mix(in srgb, ${f.knob ? 'var(--green)' : 'var(--accent)'} 16%, transparent)` }}>
          {f.knob && <span style={{ position: 'absolute', right: -1, top: -7, fontSize: 9, lineHeight: '11px', padding: '0 3px', borderRadius: 3, background: 'var(--green)', color: '#000', fontWeight: 700, whiteSpace: 'nowrap' }}>{f.knob.replace(/ · ch \d+$/, '')}</span>}
        </div>
      ))}
    </>
  )
}

export function MidiLearn(): React.ReactElement | null {
  const waiting = useMidiHw((s) => (s.learning?.device === '*' ? s.learning.target : null))
  const learned = useMidiHw((s) => s.learned)
  const mapping = useMidiHw((s) => s.mapping)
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
  useEffect(() => (waiting ? show(waiting, 'data-learn-waiting') : undefined), [waiting])
  // while the controls are shown, a click picks one and does not move it
  useEffect(() => {
    if (!mapping) return
    const pick = (e: Event): void => {
      const m = e as MouseEvent
      if ((m.target as Element | null)?.closest?.('[data-learn-menu], [data-learn-hint]')) return
      const el = under(m.clientX, m.clientY)
      if (!el) return
      e.preventDefault(); e.stopPropagation()
      if (e.type === 'pointerdown' && m.button === 0) { mark(el); learn('*', targetOf(el)) }
    }
    const kinds = ['pointerdown', 'mousedown', 'click', 'dblclick']
    kinds.forEach((k) => window.addEventListener(k, pick, true))
    return () => kinds.forEach((k) => window.removeEventListener(k, pick, true))
  }, [mapping])
  useEffect(() => {
    if (!waiting && !mapping) return
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelLearn() } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [waiting, mapping])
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
      {mapping && <Frames />}
      {(mapping || waiting || learned || note) && (
        <div role="status" data-learn-hint="" style={{ position: 'fixed', left: '50%', bottom: 46, transform: 'translateX(-50%)', zIndex: 3200, padding: '8px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: 600,
          background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--accent)', boxShadow: '0 6px 20px rgba(0,0,0,0.5)' }}>
          {(waiting || learned) && <b style={{ color: waiting ? 'var(--accent-light)' : 'var(--green)', marginRight: 8 }}>{nameOf(waiting ?? learned!.target)}</b>}
          {mapping && !waiting && !learned ? tr('MIDI learn: click the control you want to turn') : waiting ? tr('Move a knob or fader on your MIDI device now (Esc: cancel)') : learned ? trf('Linked with {knob}', { knob: keyLabel(learned.knob) }) : trf('{why}: only the movements of knobs and faders are recorded.', { why: tr(note!) })}
          {mapping && learned && !waiting && <span style={{ fontWeight: 400 }}> · {tr('click the next control')}</span>}
          {mapping && <button className="btn btn-ghost" style={{ marginLeft: 12, padding: '2px 10px', fontSize: 12 }} onClick={cancelLearn}>{tr('Done')}</button>}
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
