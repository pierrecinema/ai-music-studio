// Marks the part of a song that the excerpt is made of: drag over the waveform. Without a mark the part with the most singing is taken.
import React, { useEffect, useRef, useState } from 'react'
import { applyOutput } from '../../audio/output'
import { tr } from '../../i18n/tr'
import { clockOf, rangeFrom, type Range } from './excerptRange'
import { shapeOf } from './TakeRow'

export function ExcerptPicker({ path, range, onChange }: { path: string; range: Range | null; onChange: (r: Range | null) => void }): React.ReactElement {
  const canvas = useRef<HTMLCanvasElement>(null)
  const from = useRef<number | null>(null)
  const audio = useRef<{ a: HTMLAudioElement; url: string } | null>(null)
  const [shape, setShape] = useState<{ peaks: Float32Array; seconds: number } | null>(null)
  const [playing, setPlaying] = useState(false)
  const stop = (): void => {
    if (audio.current) { audio.current.a.pause(); URL.revokeObjectURL(audio.current.url); audio.current = null }
    setPlaying(false)
  }
  useEffect(() => {
    let alive = true
    shapeOf(path).then((s) => { if (alive) setShape(s) }).catch(() => { /* not decodable here: only the automatic choice */ })
    return () => { alive = false; if (audio.current) { audio.current.a.pause(); URL.revokeObjectURL(audio.current.url); audio.current = null } }
  }, [path])
  useEffect(() => {
    const c = canvas.current
    if (!c || !shape) return
    const w = c.clientWidth, h = c.clientHeight, dpr = window.devicePixelRatio || 1
    c.width = Math.max(1, Math.floor(w * dpr)); c.height = Math.floor(h * dpr)
    const g = c.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#8b5cf6'
    const [a, b] = range ? range.map((s) => (s / shape.seconds) * w) : [-1, -1]
    if (range) { g.fillStyle = 'rgba(148,163,184,0.22)'; g.fillRect(a, 0, b - a, h) }
    for (let x = 0; x < w; x += 2) {
      const i = Math.floor((x / w) * shape.peaks.length), e = Math.max(i + 1, Math.floor(((x + 2) / w) * shape.peaks.length))
      let m = 0
      for (let k = i; k < e; k++) if (shape.peaks[k] > m) m = shape.peaks[k]
      const y = Math.max(1, m * (h / 2 - 2))
      g.fillStyle = x >= a && x <= b ? accent : 'rgba(148,163,184,0.45)'
      g.fillRect(x, h / 2 - y, 1.4, y * 2)
    }
  }, [shape, range])
  const at = (e: React.PointerEvent<HTMLCanvasElement>): number => {
    const r = e.currentTarget.getBoundingClientRect()
    return ((e.clientX - r.left) / r.width) * (shape?.seconds ?? 0)
  }
  const listen = async (): Promise<void> => {
    if (playing || !range) { stop(); return }
    const url = URL.createObjectURL(new Blob([new Uint8Array(await window.api.fs.readFile(path))]))
    const a = new Audio(url)
    audio.current = { a, url }
    void applyOutput(a)
    a.onloadedmetadata = () => { a.currentTime = range[0]; void a.play() }
    a.ontimeupdate = () => { if (a.currentTime >= range[1]) stop() }
    a.onended = stop
    setPlaying(true)
  }
  if (!shape) return <></>
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '4px 0' }}>
      <span style={{ color: 'var(--text-muted)', flex: '0 0 170px' }}>
        {tr('Excerpt')}: {range ? `${clockOf(range[0])} – ${clockOf(range[1])}` : tr('automatic (the part with the most singing)')}
      </span>
      <canvas ref={canvas} data-testid="excerpt" title={tr('Drag over the waveform to mark the part for the excerpt (3 to 30 seconds)')}
        style={{ flex: '1 1 260px', minWidth: 160, height: 34, background: '#0b0f14', borderRadius: 4, cursor: 'crosshair', touchAction: 'none' }}
        onPointerDown={(e) => { stop(); from.current = at(e); e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => { if (from.current !== null && Math.abs(at(e) - from.current) > 0.5) onChange(rangeFrom(from.current, at(e), shape.seconds)) }}
        onPointerUp={(e) => { if (from.current !== null) onChange(rangeFrom(from.current, at(e), shape.seconds)); from.current = null }}
        onPointerCancel={() => { from.current = null }} />
      {/* always there: if they appeared while dragging, the waveform would get narrower under the mouse */}
      <button className="btn btn-ghost" style={{ fontSize: 11, minWidth: 130 }} disabled={!range} onClick={() => void listen()}>{playing ? `■ ${tr('Stop')}` : `▶ ${tr('Listen to this part')}`}</button>
      <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={!range} onClick={() => { stop(); onChange(null) }}>{tr('Automatic')}</button>
    </div>
  )
}
