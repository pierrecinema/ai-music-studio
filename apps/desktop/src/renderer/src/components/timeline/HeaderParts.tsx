// Small parts of the Studio track header (0.99.4): the square ● M S buttons, the pan knob and the dB value.
import React, { useRef } from 'react'
import { learnKey } from '../common/MidiLearn'
import { tr } from '../../i18n/tr'
import { dbText, panOf, percentOf, volumeOf } from '../../lib/typedValue'
import { newTrackVolume } from '../../lib/trackDefaults'
import { ValueText } from '../common/ValueText'
import { useMixNow } from '../../audio/autoWrite'
import { useProjectStore } from '../../stores/project.store'
import type { AutoParam, ReturnTrack, Track } from '../../types'

export const LOCKED_HINT = 'Follows its automation lane. To record a movement, switch on automation recording (A next to Record) and press Play.'

export const dbOf = (v: number): string => (v <= 0.0005 ? '−∞' : `${(20 * Math.log10(v)).toFixed(1).replace('-', '−')}`)

export function SquareBtn({ on, onColor, color, title, onClick, children, glow }: {
  on: boolean; onColor: string; color?: string; title: string; onClick: () => void; children: React.ReactNode; glow?: boolean
}): React.ReactElement {
  return (
    <button title={title} onClick={(e) => { e.stopPropagation(); onClick() }}
      style={{
        width: 22, height: 20, flexShrink: 0, padding: 0, display: 'grid', placeItems: 'center', borderRadius: 4, cursor: 'pointer',
        fontSize: 10, fontWeight: 800, border: `1px solid ${on ? onColor : 'var(--border-mid)'}`,
        background: on ? onColor : 'var(--bg-tertiary)', color: on ? '#fff' : color ?? 'var(--text-muted)',
        boxShadow: glow ? `0 0 8px ${onColor}` : undefined
      }}>{children}</button>
  )
}

/** the lock of a track: closed, nothing on the track can be moved, cut, changed or deleted by accident */
export function LockBtn({ on, disabled, onClick }: { on: boolean; disabled?: boolean; onClick: () => void }): React.ReactElement {
  return (
    <button data-lock={on ? '1' : '0'} aria-pressed={on} disabled={disabled}
      title={on ? tr('Locked: clips, notes, takes and automation cannot be changed. Click to unlock') : tr('Lock this track: protects its clips, notes, takes and automation from accidental edits')}
      onClick={(e) => { e.stopPropagation(); onClick() }}
      style={{ width: 20, height: 18, flexShrink: 0, padding: 0, display: 'grid', placeItems: 'center', background: 'none', border: 'none', borderRadius: 4,
        cursor: disabled ? 'default' : 'pointer', color: on ? '#f5a623' : 'var(--text-muted)', opacity: on ? 1 : 0.55 }}>
      <svg width="12" height="13" viewBox="0 0 12 13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d={on ? 'M3.5 6 V3.8 a2.5 2.5 0 0 1 5 0 V6' : 'M3.5 6 V3.4 a2.5 2.5 0 0 1 4.8 -0.9'} />
        <rect x="1.8" y="6" width="8.4" height="6" rx="1.3" fill={on ? 'currentColor' : 'none'} />
      </svg>
    </button>
  )
}

/** pan −1 … +1: drag up / down, double-click: middle */
export function PanKnob({ value, onChange, color, locked = false, learn }: { learn?: Record<string, string>; value: number; onChange: (v: number) => void; color: string; locked?: boolean }): React.ReactElement {
  const drag = useRef<{ y: number; v: number } | null>(null)
  const ang = value * 135
  const label = Math.abs(value) < 0.01 ? 'C' : `${Math.round(Math.abs(value) * 100)} ${value < 0 ? 'L' : 'R'}`
  return (
    <span {...learn} title={`${tr('Pan')}: ${label} · ${tr(locked ? LOCKED_HINT : 'drag up / down, double-click: middle')}`}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => { e.stopPropagation(); if (!locked) onChange(0) }}
      onPointerDown={(e) => {
        e.stopPropagation(); e.preventDefault()
        if (locked) return
        drag.current = { y: e.clientY, v: value }
        const move = (ev: PointerEvent): void => { const d = drag.current; if (d) onChange(Math.max(-1, Math.min(1, Math.round((d.v + (d.y - ev.clientY) / 80) * 100) / 100))) }
        const up = (): void => { drag.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
      }}
      style={{ width: 20, height: 20, flexShrink: 0, borderRadius: '50%', position: 'relative', cursor: locked ? 'default' : 'ns-resize',
        background: 'radial-gradient(circle at 35% 30%, #3a4350, #161b22)', border: '1px solid #39424e' }}>
      <i style={{ position: 'absolute', left: 9, top: 2, width: 2, height: 7, borderRadius: 1, background: Math.abs(value) < 0.01 ? '#cbd5e1' : color,
        transformOrigin: '1px 8px', transform: `rotate(${ang}deg)` }} />
    </span>
  )
}

/** fader, dB, pan and sends of a track header; an automated value moves with its lane */
export function HeaderMix({ track, returns }: { track: Track; returns: ReturnTrack[] }): React.ReactElement {
  const { updateTrack, setSend } = useProjectStore.getState()
  const now = useMixNow(track)
  const volume = now.value('volume', track.volume)
  return (
    <>
      <input type="range" {...learnKey(track.id, 'volume')} data-fader={track.id} min={0} max={1} step={0.01} value={volume} disabled={now.locked('volume')} title={`${tr('Volume')}: ${dbOf(volume)} dB${now.locked('volume') ? ` · ${tr(LOCKED_HINT)}` : ''}`} onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => { e.stopPropagation(); updateTrack(track.id, { volume: newTrackVolume() }) }}
        onChange={(e) => updateTrack(track.id, { volume: parseFloat(e.target.value) })} style={{ flex: 1, minWidth: 40, accentColor: track.color }} />
      <ValueText text={dbOf(volume)} raw={dbText(volume)} parse={volumeOf} disabled={now.locked('volume')} title={`${tr('Volume')} (dB)`} onSet={(v) => updateTrack(track.id, { volume: v })} editWidth={42}
        style={{ fontSize: 10, fontFamily: 'ui-monospace, Consolas, monospace', color: 'var(--text-secondary)', width: 38, textAlign: 'right', flexShrink: 0 }} />
      <PanKnob value={now.value('pan', track.pan ?? 0)} locked={now.locked('pan')} learn={learnKey(track.id, 'pan')} color={track.color} onChange={(v) => updateTrack(track.id, { pan: v })} />
      {returns.map((r, k) => {
        const key = `send:${r.id}` as AutoParam
        return (
          <label key={r.id} title={`Send to ${r.name}`} onClick={(e) => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 9, color: 'var(--text-muted)' }}>
            <ValueText text={String.fromCharCode(65 + k)} raw={String(Math.round(now.value(key, track.sends?.[r.id] ?? 0) * 100))} parse={percentOf} disabled={now.locked(key)} title={`${r.name} (%)`} onSet={(v) => setSend(track.id, r.id, v)} editWidth={30} />
            <input type="range" {...learnKey(track.id, key)} min={0} max={1} step={0.01} value={now.value(key, track.sends?.[r.id] ?? 0)} disabled={now.locked(key)} style={{ width: 26, accentColor: '#0ea5e9' }}
              onChange={(e) => setSend(track.id, r.id, Number(e.target.value))} />
          </label>
        )
      })}
    </>
  )
}
