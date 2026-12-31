import React, { useEffect, useRef } from 'react'
import { UNITS, type UnitType } from '../../../audio/master/units'
import { masterPlayer } from '../../../audio/master/player'
import { aboutType } from '../../../lib/about'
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
    <Plate title={tr('STEREO · MONO BASS')} about={aboutType('stereo')} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<><span style={{ flex: 1 }} />{menu}</>}>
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
    <Plate title={tr('STEREO WIDENER')} about={aboutType('widen')} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<>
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
    <Plate title={tr('SATURATION · EXCITER')} about={aboutType('saturation')} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<><span style={{ flex: 1 }} />{menu}</>}>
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
    <Plate title={tr('DYNAMIC EQ')} about={aboutType('dyneq')} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<><span style={{ flex: 1 }} />{menu}</>}>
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

/** what a unit does right now: how much it takes away (a bar per band), or by how much the leveler raises or lowers */
function UnitMeter({ id, kind }: { id: string; kind: 'cut' | 'gain' | 'bands' }): React.ReactElement {
  const bars = useRef<Array<HTMLElement | null>>([]), text = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let raf = 0
    const shown: number[] = []
    const tick = (): void => {
      const v = masterPlayer.reduction.units[id] ?? []
      let most = 0
      bars.current.forEach((b, i) => {
        const x = v[i] ?? 0
        shown[i] = (shown[i] ?? 0) + (x - (shown[i] ?? 0)) * (Math.abs(x) > Math.abs(shown[i] ?? 0) ? 0.5 : 0.12)
        if (Math.abs(shown[i]) > Math.abs(most)) most = shown[i]
        if (!b) return
        const f = Math.min(1, Math.abs(shown[i]) / 12)
        if (kind === 'bands') b.style.height = `${f * 100}%`
        else { b.style.width = `${f * (kind === 'gain' ? 50 : 100)}%`; if (kind === 'gain') b.style.left = shown[i] > 0 ? `${50 - f * 50}%` : '50%' }
      })
      if (text.current) text.current.textContent = `${Math.abs(most) < 0.05 ? '' : most > 0 ? '−' : '+'}${Math.abs(most).toFixed(1)} dB`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [id, kind])
  const fill: React.CSSProperties = { position: 'absolute', background: 'var(--accent)', boxShadow: '0 0 8px var(--accent)' }
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
      {kind === 'bands'
        ? <div className="hw-display" style={{ display: 'flex', gap: 5, padding: '6px 10px', height: 54, boxSizing: 'border-box' }}>
          {Array.from({ length: 8 }, (_, i) => <span key={i} style={{ position: 'relative', zIndex: 1, width: 22, background: 'rgba(255,255,255,.08)', borderRadius: 2, overflow: 'hidden' }}><span ref={(e) => { bars.current[i] = e }} style={{ ...fill, left: 0, right: 0, top: 0, height: 0 }} /></span>)}
        </div>
        : <div className="hw-display" style={{ padding: 6, width: 260, boxSizing: 'border-box' }}><div style={{ position: 'relative', zIndex: 1, height: 10, background: 'rgba(255,255,255,.08)', borderRadius: 3, overflow: 'hidden' }}>
          <span ref={(e) => { bars.current[0] = e }} style={{ ...fill, top: 0, bottom: 0, left: 0, width: 0 }} />{kind === 'gain' && <span style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: '#e5e7eb' }} />}</div></div>}
      <span ref={text} style={{ width: 62, fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>0.0 dB</span>
    </div>
  )
}

const short = (v: number): string => (v >= 1000 ? `${v / 1000}k` : String(v))

/** a unit of units.ts: its knobs, what it does right now and what it is for */
export function UnitPlate({ slot, set, menu, collapsed, onToggle, summary }: { slot: Extract<Slot, { type: UnitType }>; set: (s: Slot) => void } & Common): React.ReactElement {
  const u = UNITS[slot.type]
  return (
    <Plate title={tr(u.title)} about={tr(u.note)} columns="1fr" collapsed={collapsed} onToggle={onToggle} summary={summary} chips={<><span style={{ flex: 1 }} />{menu}</>}>
      {u.meter && <UnitMeter id={slot.id} kind={u.meter} />}
      <div className="hw-grid">
        {u.knobs.map((k) => (
          <HwKnob key={k.key} small name={tr(k.label)} value={slot.p[k.key] ?? k.def} refv={k.def} min={k.min} max={k.max} step={k.step} log={k.log} unit={k.unit ? ` ${k.unit}` : ''}
            lo={k.off === k.min ? tr('off') : short(k.min)} hi={short(k.max)} show={k.off === undefined ? undefined : (v) => (v <= k.off! ? tr('off') : String(Math.round(v)))} onChange={(v) => set({ ...slot, p: { ...slot.p, [k.key]: v } })} />
        ))}
      </div>
      <div className="hw-note">{tr(u.note)}</div>
    </Plate>
  )
}
