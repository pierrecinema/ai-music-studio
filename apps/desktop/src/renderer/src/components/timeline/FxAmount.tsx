// How much of an effect is heard (dry / wet), next to its on/off switch: a small knob and the percentage. 100 % is the
// effect alone, 0 % the sound before it. Effects with a Mix setting of their own (delay, reverb, saturation) use that.
import React, { useRef } from 'react'
import { amountOf, hasOwnMix, INSERT_PARAMS, withAmount } from '../../audio/fx'
import { useLive, withLive } from '../../audio/live'
import { tr } from '../../i18n/tr'
import { percentOf } from '../../lib/typedValue'
import type { InsertFx } from '../../types'
import { learnKey } from '../common/MidiLearn'
import { ValueText } from '../common/ValueText'

export function FxAmount({ trackId, fx: own, set, value }: { trackId: string; fx: InsertFx; set: (patch: Partial<InsertFx>) => void; value?: number }): React.ReactElement {
  const live = useLive((s) => s.tracks[trackId])                   // being turned on a MIDI device
  const fx = (live && withLive({ id: trackId, fx: [own] }).fx[0]) || own
  const v = value ?? amountOf(fx)
  const now = useRef({ fx, set }); now.current = { fx, set }
  const usual = hasOwnMix(fx.type) ? INSERT_PARAMS[fx.type].find((d) => d.key === 'mix')!.def : 1
  const put = (x: number): void => now.current.set(withAmount(now.current.fx, x))
  const pct = Math.round(v * 100)
  const title = `${tr('Amount of the effect (dry / wet)')}: ${pct} %`
  return (
    <span data-fx-amount={fx.id} {...learnKey(trackId, `fx:${fx.id}:${hasOwnMix(fx.type) ? 'mix' : 'wet'}`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
      <span title={`${title} · ${tr('drag up / down, double-click: usual value')}`}
        onDoubleClick={(e) => { e.stopPropagation(); put(usual) }}
        onWheel={(e) => { e.stopPropagation(); put(v - Math.sign(e.deltaY) * 0.05) }}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.stopPropagation(); e.preventDefault()
          const y0 = e.clientY, v0 = v
          const move = (ev: PointerEvent): void => put(v0 + (y0 - ev.clientY) / 120)
          const up = (): void => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
          window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
        }}
        style={{ width: 16, height: 16, borderRadius: '50%', cursor: 'ns-resize', touchAction: 'none', flexShrink: 0, display: 'grid', placeItems: 'center',
          background: `conic-gradient(from 225deg, var(--accent-light) 0 ${v * 270}deg, var(--border-mid) ${v * 270}deg 270deg, transparent 270deg)` }}>
        <i style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--bg-tertiary)' }} />
      </span>
      <ValueText text={`${pct}%`} raw={String(pct)} parse={(x) => percentOf(x, 1)} title={title} onSet={put} editWidth={34}
        style={{ fontSize: 9.5, minWidth: 27, textAlign: 'right', color: pct === 100 && !hasOwnMix(fx.type) ? 'var(--text-muted)' : 'var(--text-primary)', fontFamily: 'ui-monospace, Consolas, monospace' }} />
    </span>
  )
}
