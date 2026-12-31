import React, { useContext } from 'react'
import { slotDefaults, type CompParams, type Slot } from '../../../audio/master/chain'
import { masterPlayer } from '../../../audio/master/player'
import { tr } from '../../../i18n/tr'
import { GrNeedle } from './GrNeedle'
import { HwKnob } from './HwKnob'
import { aboutType } from '../../../lib/about'
import { Plate } from './Plate'
import { RackView } from './rackView'

// The compressor (glue) as a hardware unit: the knobs left and right, the needle for the gain reduction in the middle.

const PRESETS: Array<[string, CompParams]> = [
  ['Glue', { thresholdDb: -18, ratio: 2, attackMs: 30, releaseMs: 200, kneeDb: 6, makeupDb: 0 }],
  ['Punch', { thresholdDb: -16, ratio: 3, attackMs: 60, releaseMs: 120, kneeDb: 3, makeupDb: 2 }],
  ['Gentle', { thresholdDb: -14, ratio: 1.5, attackMs: 40, releaseMs: 300, kneeDb: 12, makeupDb: 1 }],
  ['Loud', { thresholdDb: -22, ratio: 4, attackMs: 10, releaseMs: 100, kneeDb: 4, makeupDb: 3 }],
]
const same = (a: CompParams, b: CompParams): boolean => (Object.keys(a) as Array<keyof CompParams>).every((k) => Math.abs(a[k] - b[k]) < 1e-6)
const readComp = (): number => masterPlayer.reduction.comp

export function CompPlate({ slot, set, menu, collapsed, onToggle, summary }: { slot: Extract<Slot, { type: 'comp' }>; set: (s: Slot) => void; menu?: React.ReactNode; collapsed?: boolean; onToggle?: () => void; summary?: string }): React.ReactElement {
  const before = useContext(RackView) === 'before'
  const p = slot.p
  const d = slotDefaults('comp', slot.id).p as CompParams
  const u = (k: keyof CompParams, v: number): void => set({ ...slot, p: { ...p, [k]: v } })
  return (
    <Plate collapsed={collapsed} onToggle={onToggle} summary={summary} title={tr('COMPRESSOR · GLUE')} about={aboutType('comp')}
      chips={<>{PRESETS.map(([n, v]) => <span key={n} className={`hw-chip${same(p, v) ? ' on' : ''}`} onClick={() => { if (!before) set({ ...slot, p: { ...v } }) }}>{tr(n)}</span>)}<span style={{ flex: 1 }} />{menu}</>}>
      <div className="hw-grid">
        <HwKnob name={tr('Threshold')} value={p.thresholdDb} refv={d.thresholdDb} min={-40} max={0} step={0.5} unit=" dB" lo="-40" hi="0" onChange={(v) => u('thresholdDb', v)} hint="the level where it starts to squeeze" />
        <HwKnob name={tr('Ratio')} value={p.ratio} refv={d.ratio} min={1} max={10} step={0.1} unit=":1" lo="1:1" hi="10:1" onChange={(v) => u('ratio', v)} hint="how hard it squeezes" />
        <HwKnob name={tr('Knee')} value={p.kneeDb} refv={d.kneeDb} min={0} max={18} step={0.5} unit=" dB" small lo="hard" hi="soft" onChange={(v) => u('kneeDb', v)} hint="soft or sharp start of the squeezing" />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <GrNeedle read={readComp} max={12} title={tr('Gain reduction')} />
        <div className="hw-note" style={{ maxWidth: 300 }}>{tr('The needle shows how many dB the compressor turns the music down right now.')}</div>
      </div>
      <div className="hw-grid">
        <HwKnob name={tr('Attack')} value={p.attackMs} refv={d.attackMs} min={0.5} max={100} step={0.5} unit=" ms" log lo="0.5" hi="100" onChange={(v) => u('attackMs', v)} hint="how fast it grabs" />
        <HwKnob name={tr('Release')} value={p.releaseMs} refv={d.releaseMs} min={20} max={1000} step={5} unit=" ms" log lo="20" hi="1k" onChange={(v) => u('releaseMs', v)} hint="how fast it lets go" />
        <HwKnob name={tr('Make-up')} value={p.makeupDb} refv={d.makeupDb} min={0} max={12} step={0.5} unit=" dB" small lo="0" hi="+12" onChange={(v) => u('makeupDb', v)} hint="gain back after squeezing" />
      </div>
    </Plate>
  )
}
