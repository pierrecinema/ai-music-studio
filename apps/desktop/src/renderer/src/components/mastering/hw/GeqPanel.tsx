import React, { useContext, useEffect, useRef } from 'react'
import { GEQ_Q, GEQ_RANGE, geqFreqs, slotDefaults, type GeqParams, type Slot } from '../../../audio/master/chain'
import { GEQ_PRESETS, geqCurveDb, geqPreset, withBands } from '../../../audio/master/eqMath'
import { masterPlayer } from '../../../audio/master/player'
import { themeColor } from '../../../lib/themeColor'
import { tr } from '../../../i18n/tr'
import { HwKnob } from './HwKnob'
import { aboutType } from '../../../lib/about'
import { Plate } from './Plate'
import { RackView } from './rackView'

// The equalizer with 12 or 34 bands: the curve (drag the points or any place of the line with the mouse) and one vertical fader per
// band with a light ladder that goes green near zero, yellow further out and red at the maximum.

const hz = (f: number): string => (f >= 1000 ? `${Math.round(f / 100) / 10}k` : String(f))
const N = 200
const LOG = Math.log10(1000)
const fAt = (x: number, w: number): number => 20 * Math.pow(10, (x / w) * LOG)
const xOf = (f: number, w: number): number => (Math.log10(f / 20) / LOG) * w
const levelColor = (a: number): string => (a < 0.42 ? '#22c55e' : a < 0.75 ? '#eab308' : '#ef4444')
const round1 = (v: number): number => Math.round(v * 10) / 10
const clampG = (v: number): number => Math.max(-GEQ_RANGE, Math.min(GEQ_RANGE, v))

function Fader({ gain, onChange, label, disabled, slim }: { gain: number; onChange: (v: number) => void; label: string; disabled: boolean; slim?: boolean }): React.ReactElement {
  const H = 150, SEG = 20, W = slim ? 20 : 46, mid = W / 2, lamp = slim ? 5 : 10, cap = slim ? 9 : 20
  const drag = useRef<{ y: number; g: number } | null>(null)
  const yToG = (clientY: number, el: Element): number => {
    const b = el.getBoundingClientRect()
    return clampG(round1((0.5 - (clientY - b.top - 10) / (b.height - 20)) * 2 * GEQ_RANGE))
  }
  const segs = Array.from({ length: SEG }, (_, i) => {
    const val = GEQ_RANGE - ((i + 0.5) * 2 * GEQ_RANGE) / SEG
    const lit = (gain >= 0 && val > 0 && val <= gain + 0.5) || (gain < 0 && val < 0 && val >= gain - 0.5)
    const col = levelColor(Math.abs(val) / GEQ_RANGE)
    return <rect key={i} x={mid - lamp} y={10 + (i * (H - 20)) / SEG + 1} width={2 * lamp} height={(H - 20) / SEG - 2} rx={2} fill={col} opacity={lit ? 1 : 0.15} style={lit ? { filter: `drop-shadow(0 0 3px ${col})` } : undefined} />
  })
  const hy = 10 + (1 - (gain + GEQ_RANGE) / (2 * GEQ_RANGE)) * (H - 20)
  const a = Math.abs(gain) / GEQ_RANGE
  return (
    <div className={`hw-fader${slim ? ' slim' : ''}`} tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => { if (disabled) return; const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (d) { e.preventDefault(); onChange(clampG(round1(gain + d * (e.shiftKey ? 0.1 : 0.5)))) } }}>
      <div className="hw-fader-val" style={{ color: Math.abs(gain) > 0.05 ? levelColor(a) : '#9ca3af' }}>{slim && Math.abs(gain) < 0.05 ? '0' : `${gain > 0 ? '+' : ''}${slim && Math.abs(gain) >= 9.95 ? gain.toFixed(0) : gain.toFixed(1)}`}</div>
      <svg width={W} height={H} style={{ cursor: disabled ? 'default' : 'ns-resize', display: 'block' }}
        onPointerDown={(e) => { if (disabled || e.button !== 0) return; e.preventDefault(); (e.currentTarget as Element).setPointerCapture(e.pointerId); drag.current = { y: e.clientY, g: gain }; onChange(yToG(e.clientY, e.currentTarget)) }}
        onPointerMove={(e) => { if (drag.current) onChange(yToG(e.clientY, e.currentTarget)) }}
        onPointerUp={() => { drag.current = null }}
        onWheel={(e) => { if (!disabled) onChange(clampG(round1(gain + (e.deltaY < 0 ? 0.5 : -0.5)))) }}
        onDoubleClick={() => { if (!disabled) onChange(0) }}>
        {segs}
        <line x1={mid - cap + 1} x2={mid + cap - 1} y1={H / 2} y2={H / 2} stroke="#fff" strokeOpacity={0.45} />
        <rect x={mid - cap} y={hy - (slim ? 5 : 7)} width={2 * cap} height={slim ? 10 : 14} rx={slim ? 2 : 4} fill="#e8eaf0" stroke="#000" strokeOpacity={0.5} />
        <rect x={mid - cap * 0.7} y={hy - 1} width={cap * 1.4} height={2} fill="#374151" />
      </svg>
      <div className="hw-fader-freq">{label}</div>
    </div>
  )
}

function Curve({ p, onChange, disabled }: { p: GeqParams; onChange: (g: number[]) => void; disabled: boolean }): React.ReactElement {
  const ref = useRef<HTMLCanvasElement>(null)
  const pr = useRef(p); pr.current = p
  const hot = useRef(-1)
  const drag = useRef<{ i: number } | null>(null)
  const spec = useRef(new Float32Array(4096))
  const H = 250
  useEffect(() => {
    let raf = 0
    const draw = (): void => {
      const cv = ref.current
      if (cv) {
        const W = Math.max(100, Math.floor(cv.clientWidth)), dpr = window.devicePixelRatio || 1
        if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr }
        const g = cv.getContext('2d')!
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, W, H)
        const dy = (db: number): number => 16 + (1 - (db + GEQ_RANGE) / (2 * GEQ_RANGE)) * (H - 32)
        g.font = '10px system-ui'
        for (const d of [-12, -6, 0, 6, 12]) { g.fillStyle = d === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)'; g.fillRect(0, dy(d), W, 1); g.fillStyle = '#6b7280'; g.fillText(`${d > 0 ? '+' : ''}${d}`, 5, dy(d) - 3) }
        for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(xOf(f, W), 0, 1, H); g.fillStyle = '#6b7280'; g.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, xOf(f, W) + 3, H - 5) }
        // the song's spectrum behind the curve (while it plays)
        const an = masterPlayer.postAnalyser
        if (masterPlayer.playing && an) {
          an.getFloatFrequencyData(spec.current)
          const sr = masterPlayer.ctx?.sampleRate ?? 48000
          g.beginPath(); g.moveTo(0, H)
          for (let x = 0; x < W; x += 2) { const bin = Math.min(spec.current.length - 1, Math.round((fAt(x, W) / (sr / 2)) * spec.current.length)); g.lineTo(x, H - ((spec.current[bin] + 100) / 90) * (H - 20)) }
          g.lineTo(W, H); g.closePath(); g.fillStyle = 'rgba(156,163,175,0.16)'; g.fill()
        }
        const accent = themeColor('--accent', '#f59e0b')
        const freqs = Array.from({ length: N }, (_, i) => fAt((i / (N - 1)) * W, W))
        const c = geqCurveDb(pr.current, freqs)
        g.beginPath()
        for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * W, y = dy(Math.max(-GEQ_RANGE, Math.min(GEQ_RANGE, c[i]))); if (i) g.lineTo(x, y); else g.moveTo(x, y) }
        g.lineTo(W, dy(0)); g.lineTo(0, dy(0)); g.closePath(); g.globalAlpha = 0.13; g.fillStyle = accent; g.fill(); g.globalAlpha = 1
        g.beginPath()
        for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * W, y = dy(Math.max(-GEQ_RANGE, Math.min(GEQ_RANGE, c[i]))); if (i) g.lineTo(x, y); else g.moveTo(x, y) }
        g.strokeStyle = accent; g.lineWidth = 3; g.lineJoin = 'round'; g.shadowColor = accent; g.shadowBlur = 8; g.stroke(); g.shadowBlur = 0
        const bands = geqFreqs(pr.current.g), small = bands.length > 12
        bands.forEach((f, i) => {
          const x = xOf(f, W), y = dy(pr.current.g[i] ?? 0), on = hot.current === i
          g.beginPath(); g.arc(x, y, (on ? 8 : 6) - (small ? 2.5 : 0), 0, Math.PI * 2); g.fillStyle = on ? accent : '#111214'; g.fill(); g.lineWidth = 2; g.strokeStyle = accent; g.stroke()
        })
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  // the band nearest to the pointer: dragging pulls its point up or down, the neighbours follow a little (Shift: only this band)
  const hit = (e: React.PointerEvent<HTMLCanvasElement>): { i: number; db: number } => {
    const b = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - b.left, y = e.clientY - b.top, W = b.width
    let best = 0, bd = 1e9
    geqFreqs(pr.current.g).forEach((f, i) => { const d = Math.abs(xOf(f, W) - x); if (d < bd) { bd = d; best = i } })
    return { i: best, db: clampG(round1((0.5 - (y - 16) / (H - 32)) * 2 * GEQ_RANGE)) }
  }
  const set = (i: number, db: number, shift: boolean): void => {
    const g = pr.current.g.slice()
    const was = g[i] ?? 0
    g[i] = db
    if (!shift) for (const [j, k] of [[i - 1, 0.45], [i + 1, 0.45]] as const) if (j >= 0 && j < g.length) g[j] = clampG(round1((g[j] ?? 0) + (db - was) * k))
    onChange(g)
  }
  return (
    <canvas ref={ref} style={{ width: '100%', height: H, display: 'block', borderRadius: 8, cursor: disabled ? 'default' : 'grab', touchAction: 'none' }}
      title={tr('Drag the points or the line to shape the curve. Shift: move only one band. Double-click: back to 0 dB.')}
      onPointerMove={(e) => {
        if (disabled) return
        const h = hit(e)
        hot.current = drag.current ? drag.current.i : h.i
        if (drag.current) set(drag.current.i, h.db, e.shiftKey)
      }}
      onPointerLeave={() => { if (!drag.current) hot.current = -1 }}
      onPointerDown={(e) => { if (disabled || e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); const h = hit(e); drag.current = { i: h.i }; hot.current = h.i; set(h.i, h.db, e.shiftKey) }}
      onPointerUp={() => { drag.current = null }}
      onDoubleClick={(e) => { if (!disabled) { const h = hit(e as unknown as React.PointerEvent<HTMLCanvasElement>); set(h.i, 0, true) } }} />
  )
}

export function GeqPanel({ slot, set, chips, collapsed, onToggle, summary }: { slot: Extract<Slot, { type: 'geq' }>; set: (s: Slot) => void; chips?: React.ReactNode; collapsed?: boolean; onToggle?: () => void; summary?: string }): React.ReactElement {
  const view = useContext(RackView)
  const before = view === 'before'
  const d = slotDefaults('geq', slot.id).p as GeqParams
  const p: GeqParams = before ? d : slot.p
  const put = (g: number[]): void => set({ ...slot, p: { ...slot.p, g } })
  const freqs = geqFreqs(p.g), many = freqs.length > 12
  const bands = (n: 12 | 34): void => { if (!before) set({ ...slot, p: withBands(slot.p, n) }) }
  return (
    <Plate collapsed={collapsed} onToggle={onToggle} summary={summary} title={tr(many ? 'EQUALIZER · 34 BANDS' : 'EQUALIZER · 12 BANDS')} about={aboutType('geq')} columns="1fr 230px"
      chips={<>
        <span className="hw-switch" title={tr('12 bands to shape the sound quickly, 34 narrow bands to work on single spots. Your curve is taken over; from 34 to 12 only its rough shape is left.')}>
          {([12, 34] as const).map((n) => <button key={n} className={freqs.length === n ? 'on' : ''} disabled={before} onClick={() => bands(n)}>{n}</button>)}
        </span>
        <span style={{ flex: 1 }} />{chips}
      </>}>
      <div className="hw-presets">
        {GEQ_PRESETS.map(([n]) => {
          const g = geqPreset(n, freqs.length)
          return <span key={n} className={`hw-chip${p.g.every((v, i) => Math.abs(v - g[i]) < 0.05) ? ' on' : ''}`} onClick={() => { if (!before) put(g.slice()) }}>{tr(n)}</span>
        })}
      </div>
      <div style={{ minWidth: 0 }}>
        <Curve p={p} onChange={put} disabled={before} />
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
          {p.g.map((g, i) => <Fader key={`${freqs.length}-${i}`} gain={g} label={many && i % 3 ? '' : hz(freqs[i])} slim={many} disabled={before} onChange={(v) => { const n = slot.p.g.slice(); n[i] = v; put(n) }} />)}
        </div>
      </div>
      <div className="hw-geq-knobs">
        <HwKnob name={tr('Output')} value={p.outDb} refv={0} min={-12} max={12} step={0.1} unit=" dB" size={100} lo="-12" hi="+12" onChange={(v) => set({ ...slot, p: { ...slot.p, outDb: v } })} hint="final volume of the equalizer" />
        <HwKnob name={tr('Width (Q)')} value={p.q} refv={GEQ_Q[many ? 34 : 12]} min={many ? 2 : 0.5} max={many ? 10 : 4} step={0.1} size={100} lo="wide" hi="narrow" onChange={(v) => set({ ...slot, p: { ...slot.p, q: v } })} hint="how far each fader reaches to its neighbours" />
        <div className="hw-note">{tr('Drag the line to shape the curve. The faders follow, and the other way round. Double-click a point to reset it.')}</div>
      </div>
    </Plate>
  )
}
