import React from 'react'
import { slotDefaults, WIDEN_KNOBS, WIDEN_METHODS, WIDEN_NOTES, WIDEN_START, type DynEqParams, type SaturationParams, type Slot, type StereoParams } from '../../../audio/master/chain'
import { tr } from '../../../i18n/tr'
import { HwKnob } from './HwKnob'
import { Plate } from './Plate'

// The smaller modules in the same hardware look, half a page wide: they sit two in a row.

interface Common { menu?: React.ReactNode; collapsed?: boolean; onToggle?: () => void; summary?: string }

export function StereoPlate({ slot, set, menu, collapsed, onToggle, summary }: { slot: Extract<Slot, { type: 'stereo' }>; set: (s: Slot) => void } & Common): React.ReactElement {
  const p = slot.p
  const d = slotDefaults('stereo', slot.id).p as StereoParams
  const u = (k: keyof StereoParams, v: number): void => set({ ...slot, p: { ...p, [k]: v } })
  return (
    <Plate title={tr('STEREO · MONO BASS')} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<><span style={{ flex: 1 }} />{menu}</>}>
      <div className="hw-grid">
        <HwKnob size={100} name={tr('Width')} value={p.width * 100} refv={d.width * 100} min={0} max={200} step={1} unit=" %" lo="mono" hi="200" onChange={(v) => u('width', v / 100)} hint="0 % = mono, 100 % = unchanged, 200 % = twice as wide" />
        <HwKnob size={100} name={tr('Mono below')} value={p.monoBelow || 20} refv={d.monoBelow || 20} min={20} max={300} step={1} log unit=" Hz" lo="off" hi="300" show={(v) => (v <= 20 ? tr('off') : String(Math.round(v)))} onChange={(v) => u('monoBelow', v <= 20 ? 0 : v)} hint="bass below this frequency in mono (all the way left: off)" />
        <HwKnob size={100} name={tr('Balance')} value={p.balance * 100} refv={d.balance * 100} min={-100} max={100} step={1} lo="L" hi="R" onChange={(v) => u('balance', v / 100)} hint="left / right balance" />
      </div>
    </Plate>
  )
}

export function WidenPlate({ slot, set, menu, collapsed, onToggle, summary }: { slot: Extract<Slot, { type: 'widen' }>; set: (s: Slot) => void } & Common): React.ReactElement {
  const p = slot.p, d = WIDEN_START[p.mode] ?? WIDEN_START[0]
  return (
    <Plate title={tr('STEREO WIDENER')} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<>
      {WIDEN_METHODS.map((n, i) => <span key={n} className={`hw-chip${p.mode === i ? ' on' : ''}`} title={tr(WIDEN_NOTES[i])} onClick={() => { if (p.mode !== i) set({ ...slot, on: true, p: { ...WIDEN_START[i] } }) }}>{tr(n)}</span>)}
      <span style={{ flex: 1 }} />{menu}</>}>
      <div className="hw-grid">
        {WIDEN_KNOBS.filter((k) => k.modes.includes(p.mode)).map((k) => {
          const f = k.percent ? 100 : 1
          return <HwKnob key={`${p.mode}-${k.key}`} small name={tr(k.label)} value={p[k.key] * f} refv={d[k.key] * f} min={k.min * f} max={k.max * f} step={k.step * f} log={k.log}
            unit={k.percent ? ' %' : ` ${k.unit}`} lo={String(k.min * f)} hi={String(k.max * f)} onChange={(v) => set({ ...slot, p: { ...p, [k.key]: v / f } })} />
        })}
      </div>
      <div className="hw-note">{tr(WIDEN_NOTES[p.mode] ?? WIDEN_NOTES[0])}</div>
    </Plate>
  )
}

export function SaturationPlate({ slot, set, menu, collapsed, onToggle, summary }: { slot: Extract<Slot, { type: 'saturation' }>; set: (s: Slot) => void } & Common): React.ReactElement {
  const p = slot.p
  const d = slotDefaults('saturation', slot.id).p as SaturationParams
  const u = (k: keyof SaturationParams, v: number): void => set({ ...slot, p: { ...p, [k]: v } })
  return (
    <Plate title={tr('SATURATION · EXCITER')} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<><span style={{ flex: 1 }} />{menu}</>}>
      <div className="hw-grid">
        <HwKnob small name={tr('Drive')} value={p.driveDb} refv={d.driveDb} min={0} max={24} step={0.5} unit=" dB" lo="0" hi="24" onChange={(v) => u('driveDb', v)} />
        <HwKnob small name={tr('Mix')} value={p.mix * 100} refv={d.mix * 100} min={0} max={100} step={1} unit=" %" lo="dry" hi="wet" onChange={(v) => u('mix', v / 100)} />
        <HwKnob small name={tr('Exciter from')} value={p.exciteFreq} refv={d.exciteFreq} min={1000} max={16000} step={1} log unit=" Hz" lo="1k" hi="16k" onChange={(v) => u('exciteFreq', v)} />
        <HwKnob small name={tr('Exciter amount')} value={p.excite * 100} refv={d.excite * 100} min={0} max={100} step={1} unit=" %" lo="0" hi="100" onChange={(v) => u('excite', v / 100)} />
        <HwKnob small name={tr('Output')} value={p.outDb} refv={d.outDb} min={-12} max={6} step={0.5} unit=" dB" lo="-12" hi="+6" onChange={(v) => u('outDb', v)} />
      </div>
      <div className="hw-note">{tr('Warmth (soft tape-like saturation) and air (new harmonics above a frequency).')}</div>
    </Plate>
  )
}

export function DynEqPlate({ slot, set, menu, collapsed, onToggle, summary }: { slot: Extract<Slot, { type: 'dyneq' }>; set: (s: Slot) => void } & Common): React.ReactElement {
  const p = slot.p
  const d = slotDefaults('dyneq', slot.id).p as DynEqParams
  const u = (k: keyof DynEqParams, v: number): void => set({ ...slot, p: { ...p, [k]: v } })
  return (
    <Plate title={tr('DYNAMIC EQ')} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<><span style={{ flex: 1 }} />{menu}</>}>
      <div className="hw-grid">
        <HwKnob small name={tr('Frequency')} value={p.freq} refv={d.freq} min={30} max={16000} step={1} log unit=" Hz" lo="30" hi="16k" onChange={(v) => u('freq', v)} />
        <HwKnob small name={tr('Width (Q)')} value={p.q} refv={d.q} min={0.3} max={8} step={0.1} lo="wide" hi="narrow" onChange={(v) => u('q', v)} />
        <HwKnob small name={tr('Threshold')} value={p.thresholdDb} refv={d.thresholdDb} min={-50} max={0} step={0.5} unit=" dB" lo="-50" hi="0" onChange={(v) => u('thresholdDb', v)} />
        <HwKnob small name={tr('Ratio')} value={p.ratio} refv={d.ratio} min={1} max={10} step={0.1} unit=":1" lo="1:1" hi="10:1" onChange={(v) => u('ratio', v)} />
        <HwKnob small name={tr('Max. cut')} value={p.rangeDb} refv={d.rangeDb} min={0} max={18} step={0.5} unit=" dB" lo="0" hi="18" onChange={(v) => u('rangeDb', v)} />
        <HwKnob small name={tr('Attack')} value={p.attackMs} refv={d.attackMs} min={0.5} max={100} step={0.5} log unit=" ms" lo="0.5" hi="100" onChange={(v) => u('attackMs', v)} />
        <HwKnob small name={tr('Release')} value={p.releaseMs} refv={d.releaseMs} min={20} max={1000} step={5} log unit=" ms" lo="20" hi="1k" onChange={(v) => u('releaseMs', v)} />
      </div>
      <div className="hw-note">{tr('Turns this frequency down only while it is too loud (sharp highs, booming bass). Add it twice for two bands.')}</div>
    </Plate>
  )
}
