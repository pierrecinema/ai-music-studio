import React, { useContext, useEffect, useRef } from 'react'
import { slotDefaults, type BandParams, type MultibandParams, type Slot } from '../../../audio/master/chain'
import { masterPlayer } from '../../../audio/master/player'
import { tr } from '../../../i18n/tr'
import { GrNeedle } from './GrNeedle'
import { HwKnob } from './HwKnob'
import { aboutType } from '../../../lib/about'
import { Plate } from './Plate'
import { RackView } from './rackView'

// The multiband compressor: three bands with their own knobs and light, the needle for the total in the middle, and the two
// crossover points to drag on a small spectrum.

const COL = ['#38bdf8', '#34d399', '#fbbf24']
const NAME = ['LOW', 'MID', 'HIGH']
const readTotal = (): number => Math.max(0, ...masterPlayer.reduction.bands)
const LOGR = Math.log10(1000)

function BandLight({ i, color }: { i: number; color: string }): React.ReactElement {
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = (): void => { if (bar.current) bar.current.style.width = `${Math.min(100, ((masterPlayer.reduction.bands[i] ?? 0) / 12) * 100)}%`; raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [i])
  return <div style={{ width: 70, height: 10, background: 'rgba(255,255,255,.08)', borderRadius: 3, overflow: 'hidden' }}><div ref={bar} style={{ height: '100%', width: 0, background: `repeating-linear-gradient(90deg, ${color} 0 5px, transparent 5px 7px)` }} /></div>
}

function Crossovers({ p, onChange, disabled }: { p: MultibandParams; onChange: (xo1: number, xo2: number) => void; disabled: boolean }): React.ReactElement {
  const W = 330, H = 70
  const x = (f: number): number => (Math.log10(f / 20) / LOGR) * W
  const f = (px: number): number => 20 * Math.pow(10, (px / W) * LOGR)
  const drag = useRef<0 | 1 | 2>(0)
  const x1 = x(p.xo1), x2 = x(p.xo2)
  const move = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (!drag.current) return
    const b = e.currentTarget.getBoundingClientRect()
    const hz = f(((e.clientX - b.left) / b.width) * W)
    if (drag.current === 1) onChange(Math.round(Math.max(60, Math.min(600, hz))), p.xo2)
    else onChange(p.xo1, Math.round(Math.max(1000, Math.min(10000, hz))))
  }
  const fmt = (hz: number): string => (hz >= 1000 ? `${(hz / 1000).toFixed(hz >= 10000 ? 0 : 1)}k` : `${hz}`)
  return (
    <svg width={W} height={H} style={{ touchAction: 'none', cursor: disabled ? 'default' : 'ew-resize', borderRadius: 8, background: '#0c0a07', border: '2px solid #000' }}
      onPointerMove={move} onPointerUp={() => { drag.current = 0 }}>
      <rect x={0} y={0} width={x1} height={H} fill={COL[0]} opacity={0.16} /><rect x={x1} y={0} width={x2 - x1} height={H} fill={COL[1]} opacity={0.16} /><rect x={x2} y={0} width={W - x2} height={H} fill={COL[2]} opacity={0.16} />
      {[[x1, 1, p.xo1], [x2, 2, p.xo2]].map(([px, id, hz]) => (
        <g key={String(id)} onPointerDown={(e) => { if (disabled) return; e.preventDefault(); (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId); drag.current = id as 1 | 2 }}>
          <line x1={px as number} x2={px as number} y1={4} y2={H - 4} stroke="#fff" strokeWidth={2} />
          <rect x={(px as number) - 9} y={H / 2 - 8} width={18} height={16} rx={4} fill="#e5e7eb" />
          <text x={px as number} y={H - 8} fill="#fff" fontSize={10} textAnchor="middle">{fmt(hz as number)}</text>
        </g>
      ))}
    </svg>
  )
}

export function MultibandPlate({ slot, set, menu, collapsed, onToggle, summary }: { slot: Extract<Slot, { type: 'multiband' }>; set: (s: Slot) => void; menu?: React.ReactNode; collapsed?: boolean; onToggle?: () => void; summary?: string }): React.ReactElement {
  const before = useContext(RackView) === 'before'
  const p = slot.p
  const d = slotDefaults('multiband', slot.id).p as MultibandParams
  const db = d.bands[0]
  const band = (i: number, k: keyof BandParams, v: number): void => set({ ...slot, p: { ...p, bands: p.bands.map((b, j) => (j === i ? { ...b, [k]: v } : b)) as MultibandParams['bands'] } })
  const col = (i: number): React.ReactElement => {
    const b = p.bands[i]
    return (
      <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: COL[i], boxShadow: `0 0 8px ${COL[i]}` }} /><b style={{ letterSpacing: '.14em', fontSize: 12 }}>{tr(NAME[i])}</b><BandLight i={i} color={COL[i]} /></div>
        <div style={{ display: 'flex', gap: 2 }}>
          <HwKnob color={COL[i]} size={100} name={tr('Thresh')} value={b.thresholdDb} refv={db.thresholdDb} min={-40} max={0} step={0.5} unit=" dB" lo="-40" hi="0" onChange={(v) => band(i, 'thresholdDb', v)} />
          <HwKnob color={COL[i]} size={100} name={tr('Ratio')} value={b.ratio} refv={db.ratio} min={1} max={10} step={0.1} unit=":1" lo="1:1" hi="10:1" onChange={(v) => band(i, 'ratio', v)} />
        </div>
        <div style={{ display: 'flex', gap: 0 }}>
          <HwKnob small color={COL[i]} size={72} name={tr('Attack')} value={b.attackMs} refv={db.attackMs} min={0.5} max={100} step={0.5} unit=" ms" log lo="0.5" hi="100" onChange={(v) => band(i, 'attackMs', v)} />
          <HwKnob small color={COL[i]} size={72} name={tr('Release')} value={b.releaseMs} refv={db.releaseMs} min={20} max={1000} step={5} unit=" ms" log lo="20" hi="1k" onChange={(v) => band(i, 'releaseMs', v)} />
          <HwKnob small color={COL[i]} size={72} name={tr('Level')} value={b.levelDb} refv={db.levelDb} min={-12} max={12} step={0.5} unit=" dB" lo="-12" hi="+12" onChange={(v) => band(i, 'levelDb', v)} />
        </div>
      </div>
    )
  }
  return (
    <Plate collapsed={collapsed} onToggle={onToggle} summary={summary} title={tr('MULTIBAND COMPRESSOR')} about={aboutType('multiband')} columns="1fr" chips={<><span style={{ flex: 1 }} />{menu}</>}>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
        <GrNeedle read={readTotal} max={12} title={tr('Multiband · biggest reduction')} width={330} height={215} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Crossovers p={p} disabled={before} onChange={(xo1, xo2) => set({ ...slot, p: { ...p, xo1, xo2 } })} />
          <div className="hw-note" style={{ maxWidth: 330 }}>{tr('Drag the white handles to move the crossover points between the bands. Each band has its own compressor.')}</div>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 28, flexWrap: 'wrap' }}>{col(0)}{col(1)}{col(2)}</div>
    </Plate>
  )
}
