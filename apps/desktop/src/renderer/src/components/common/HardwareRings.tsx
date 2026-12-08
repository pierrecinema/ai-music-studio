import React, { useEffect, useState } from 'react'
import { api, type Usage } from '../../lib/api'
import { loadColor, shortCpuName, shortGpuName, usedPercent } from '../../lib/loadColor'
import { tr } from '../../i18n/tr'

// Four compact cards for what the computer is doing right now: graphics card, its memory, processor, memory.
// Each shows the value large with a load bar; the graphics values are a dash when the PC cannot tell (no driver counters).
function Meter({ label, value, percent, sub, compact }: { label: string; value: string; percent: number | null; sub: string; compact: boolean }): React.ReactElement {
  return (
    <div title={`${label}: ${sub}`} style={{ flex: 1, minWidth: compact ? 78 : 130, padding: compact ? '5px 8px' : '12px 14px', border: '1px solid var(--border-subtle)', borderRadius: 8, background: 'var(--bg-secondary)' }}>
      <div style={{ fontSize: compact ? 10 : 11.5, color: 'var(--text-muted)' }}>{label}</div>
      <div style={{ fontSize: compact ? 13 : 20, fontWeight: 600, color: 'var(--text-primary)', margin: compact ? '1px 0 3px' : '4px 0 6px' }}>{value}</div>
      <div style={{ height: compact ? 4 : 8, borderRadius: 4, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
        {percent !== null && <div style={{ width: `${percent}%`, height: '100%', borderRadius: 4, background: loadColor(percent), transition: 'width 0.6s ease, background 0.6s ease' }} />}
      </div>
      {!compact && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>{sub}</div>}
    </div>
  )
}

export function HardwareRings({ compact = false }: { compact?: boolean }): React.ReactElement {
  const [u, setU] = useState<Usage | null>(null)
  useEffect(() => {
    let alive = true
    const tick = (): void => { api.system.usage().then((x) => { if (alive) setU(x) }).catch(() => { /* backend busy */ }) }
    tick()
    const id = window.setInterval(tick, 2000)
    return () => { alive = false; window.clearInterval(id) }
  }, [])
  const gpu = u?.gpu_percent ?? null
  const vram = usedPercent(u?.vram_used_gb, u?.vram_total_gb)
  const gb = (v: number | null | undefined): string => (v === null || v === undefined ? '–' : v.toFixed(1))
  return (
    <div style={{ display: 'flex', gap: compact ? 6 : 10, width: compact ? 'auto' : 'min(560px, 100%)' }}>
      <Meter compact={compact} label={tr('GPU')} value={gpu === null ? '–' : `${Math.round(gpu)}%`} percent={gpu} sub={gpu === null ? tr('no reading') : tr('graphics card')} />
      <Meter compact={compact} label={tr('VRAM')} value={u?.vram_used_gb == null ? '–' : `${gb(u.vram_used_gb)} GB`} percent={vram}
        sub={u?.vram_total_gb ? `${tr('of')} ${gb(u.vram_total_gb)} GB` : tr('no reading')} />
      <Meter compact={compact} label={tr('CPU')} value={u ? `${Math.round(u.cpu_percent)}%` : '–'} percent={u ? u.cpu_percent : null} sub={tr('processor')} />
      <Meter compact={compact} label={tr('RAM')} value={u ? `${u.ram_used_gb} GB` : '–'} percent={u ? u.ram_percent : null} sub={u ? `${tr('of')} ${u.ram_total_gb} GB` : ''} />
    </div>
  )
}

// The small display at the bottom of the left menu (above Settings): graphics card name, then GPU, VRAM, RAM and CPU as a thin bar each.
function Row({ label, value, percent, brand }: { label: string; value: string; percent: number | null; brand?: string | null }): React.ReactElement {
  void brand
  const bar = percent === null ? null : { color: 'var(--hw-yellow)', opacity: 1 }   // one colour for all bars (owner: not so colourful)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, lineHeight: 1.2 }}>
        <span style={{ color: 'var(--text-muted)' }}>{label}</span>
        <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{value}</span>
      </div>
      <div style={{ height: 3, borderRadius: 2, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
        {percent !== null && bar && <div style={{ width: `${percent}%`, height: '100%', background: bar.color, opacity: bar.opacity, transition: 'width 0.6s ease, background 0.6s ease, opacity 0.6s ease' }} />}
      </div>
    </div>
  )
}

export function HardwareMini(): React.ReactElement {
  const [u, setU] = useState<Usage | null>(null)
  const [gpuName, setGpuName] = useState('')
  const [cpuName, setCpuName] = useState('')
  useEffect(() => {
    let alive = true
    const tick = (): void => { api.system.usage().then((x) => { if (alive) setU(x) }).catch(() => { /* backend busy */ }) }
    tick()
    const id = window.setInterval(tick, 2000)
    api.system.capabilities(false).then((c) => {
      const g = c.machine.gpus[0]
      if (alive && g) setGpuName(g.name.replace(/\s*\(R\)|\s*\(TM\)/gi, ''))
      if (alive) setCpuName(c.machine.cpu ?? '')
    }).catch(() => { /* no report yet */ })
    return () => { alive = false; window.clearInterval(id) }
  }, [])
  const gpu = u?.gpu_percent ?? null
  const vram = usedPercent(u?.vram_used_gb, u?.vram_total_gb)
  const gb = (v: number | null | undefined): string => (v === null || v === undefined ? '–' : v.toFixed(1))
  return (
    <div title={tr('This computer right now')} style={{ margin: '6px 4px 8px', padding: '8px 10px', border: '1px solid var(--border-subtle)', borderRadius: 8, background: 'var(--bg-tertiary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 9.5, color: 'var(--text-secondary)' }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: u ? 'var(--green)' : 'var(--text-muted)', flexShrink: 0 }} />
        <span className="truncate">{gpuName || tr('This computer right now')}</span>
      </div>
      <Row label={tr('GPU')} value={gpu === null ? '–' : `${Math.round(gpu)}%`} percent={gpu} brand={gpuName} />
      <Row label={tr('VRAM')} value={u?.vram_used_gb == null ? '–' : `${gb(u.vram_used_gb)} GB / ${gb(u.vram_total_gb)} GB`} percent={vram} brand={gpuName} />
      <Row label={tr('RAM')} value={u ? `${u.ram_used_gb} GB / ${u.ram_total_gb} GB` : '–'} percent={u ? u.ram_percent : null} />
      <Row label={tr('CPU')} value={u ? `${Math.round(u.cpu_percent)}%` : '–'} percent={u ? u.cpu_percent : null} brand={cpuName} />
    </div>
  )
}

// Status bar at the bottom: "Intel i7-12700 · CPU" and "NVIDIA T400 4GB · GPU" in the accent colour, calm (no brand colours, no glow):
// the load itself is shown in the left menu.
function BrandPart({ text, percent }: { text: string; percent: number | null }): React.ReactElement | null {
  if (!text) return null
  return <span title={percent === null ? text : `${text}: ${Math.round(percent)}%`} style={{ color: 'var(--hw-yellow)' }}>{text}</span>
}

export function HardwareStatus(): React.ReactElement {
  const [u, setU] = useState<Usage | null>(null)
  const [gpu, setGpu] = useState('')
  const [cpu, setCpu] = useState('')
  useEffect(() => {
    let alive = true
    const tick = (): void => { api.system.usage().then((x) => { if (alive) setU(x) }).catch(() => { /* backend busy */ }) }
    tick()
    const id = window.setInterval(tick, 2000)
    api.system.capabilities(false).then((c) => {
      const g = c.machine.gpus[0]
      if (alive && g) setGpu(shortGpuName(g.name, g.vram_gb))
      if (alive) setCpu(shortCpuName(c.machine.cpu))
    }).catch(() => { /* no report yet */ })
    return () => { alive = false; window.clearInterval(id) }
  }, [])
  return (
    <>
      <BrandPart text={cpu ? `${cpu} · ${tr('CPU')}` : ''} percent={u ? u.cpu_percent : null} />
      <BrandPart text={gpu ? `${gpu} · ${tr('GPU')}` : ''} percent={u?.gpu_percent ?? null} />
    </>
  )
}
