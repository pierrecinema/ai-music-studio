// A strip with a waveform of the Studio and its playhead: click or drag to jump there, Ctrl + wheel or − / + to zoom
// (around the playhead), wheel or the bar below to move along. Used at the bottom of the Mixer (the whole song) and in
// the Studio's details (one clip). The picture is drawn only when something changes; the playhead is its own element.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { seek } from '../../audio/engine'
import { stripFit, stripFollow, stripZoom, type StripView } from '../../audio/transport'
import { useAudioStore } from '../../stores/audio.store'
import { tr } from '../../i18n/tr'

export type DrawStrip = (g: CanvasRenderingContext2D, W: number, H: number, from: number, span: number, dpr: number) => void

/** The loop / punch range of the project, in beats of the song */
export interface StripRange { start: number; end: number; loop: boolean; punchIn: boolean; punchOut: boolean }

/** `start`: the beat of the song where the strip begins, `length`: how many beats it covers; `draw` paints beats from..from+span */
export function WaveStrip({ start, length, draw, id, range, onDoubleClick }: { start: number; length: number; draw: DrawStrip; id: string; range?: StripRange; onDoubleClick?: () => void }): React.ReactElement {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const total = Math.max(1e-6, length)
  const [view, setView] = useState<StripView>({ from: 0, span: total })
  const whole = useRef(true)                              // showing everything: stays so when the song gets longer
  const v = whole.current ? { from: 0, span: total } : stripFit(view, total)
  const live = useRef(v); live.current = v
  const [size, setSize] = useState({ w: 600, h: 60 })
  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    const ro = new ResizeObserver(() => setSize({ w: Math.max(50, el.clientWidth), h: Math.max(24, el.clientHeight) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const change = useCallback((n: StripView): void => { whole.current = n.span >= total - 1e-6; setView(n) }, [total])
  // another clip or song: show all of it
  useEffect(() => { whole.current = true; setView({ from: 0, span: total }) }, [id])      // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const cv = canvas.current
    if (!cv) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    cv.width = Math.floor(size.w * dpr); cv.height = Math.floor(size.h * dpr)
    const g = cv.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = '#0f1318'; g.fillRect(0, 0, size.w, size.h)
    draw(g, size.w, size.h, v.from, v.span, dpr)
  }, [draw, size, v.from, v.span])

  // the playhead: moved directly, without drawing the waveform again
  const place = useCallback((): void => {
    const el = line.current
    if (!el) return
    const at = (useAudioStore.getState().currentBeat - start - live.current.from) / live.current.span
    el.style.display = at >= 0 && at <= 1 ? 'block' : 'none'
    el.style.left = `${at * 100}%`
  }, [start])
  useEffect(() => { place() })
  const held = useRef(false)
  useEffect(() => useAudioStore.subscribe((s, prev) => {
    if (s.currentBeat === prev.currentBeat) return
    if (s.isPlaying && !held.current && !whole.current) {
      const n = stripFollow(live.current, total, s.currentBeat - start)
      if (n !== live.current) setView(n)
    }
    place()
  }), [place, start, total])

  const beatAt = (clientX: number): number => {
    const r = box.current!.getBoundingClientRect()
    return Math.max(0, Math.min(total, live.current.from + ((clientX - r.left) / r.width) * live.current.span))
  }
  const down = (e: React.PointerEvent): void => {
    if (e.button !== 0) return
    e.preventDefault()
    held.current = true
    seek(start + beatAt(e.clientX))
    let last = 0
    const move = (ev: PointerEvent): void => {
      const now = performance.now()
      if (now - last < 60) return                          // a jump restarts the sound: not at every pixel
      last = now; seek(start + beatAt(ev.clientX))
    }
    const up = (ev: PointerEvent): void => {
      held.current = false
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      if (Math.abs(ev.clientX - e.clientX) > 2) seek(start + beatAt(ev.clientX))
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const zoomBy = (f: number, clientX?: number): void =>
    change(stripZoom(live.current, total, f, useAudioStore.getState().currentBeat - start, clientX === undefined ? undefined : beatAt(clientX)))
  // not passive: the page behind must not scroll or zoom as well
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  wheel.current = (e) => {
    if (e.ctrlKey) { e.preventDefault(); e.stopPropagation(); zoomBy(e.deltaY < 0 ? 1.25 : 0.8, e.clientX) }
    else if (!whole.current) { e.preventDefault(); change(stripFit({ from: live.current.from + ((e.deltaY + e.deltaX) / 400) * live.current.span, span: live.current.span }, total)) }
  }
  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    const f = (e: WheelEvent): void => wheel.current(e)
    el.addEventListener('wheel', f, { passive: false })
    return () => el.removeEventListener('wheel', f)
  }, [])

  const pct = (beat: number): number => ((beat - start - v.from) / v.span) * 100
  const edge = (beat: number): React.CSSProperties => ({ position: 'absolute', top: 0, bottom: 0, left: `${pct(beat)}%`, width: 2, marginLeft: -1, background: 'var(--red)', pointerEvents: 'none' })
  const btn: React.CSSProperties = { width: 20, height: 18, padding: 0, fontSize: 12, lineHeight: '16px', background: 'rgba(15,19,24,0.75)', border: '1px solid var(--border-mid)', borderRadius: 4, color: 'var(--text-secondary)', cursor: 'pointer' }
  return (
    <div data-wave-strip={id} style={{ flex: 1, minHeight: 0, minWidth: 0, position: 'relative', display: 'flex', flexDirection: 'column' }}>
      <div ref={box} onPointerDown={down} onDoubleClick={onDoubleClick} title={tr('Click or drag: the playhead jumps there · Ctrl + wheel: zoom · wheel: move along')}
        style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', cursor: 'pointer', touchAction: 'none' }}>
        <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
        {range && (
          <>
            <div data-strip-range={range.loop ? 'on' : 'off'} style={{ position: 'absolute', top: 0, bottom: 0, left: `${pct(range.start)}%`, width: `${((range.end - range.start) / v.span) * 100}%`, pointerEvents: 'none', borderTop: `3px solid ${range.loop ? 'var(--accent)' : 'rgba(148,163,184,0.6)'}`, background: range.loop ? 'rgba(139,92,246,0.18)' : 'rgba(148,163,184,0.12)' }} />
            {range.punchIn && <div data-strip-punch="in" style={edge(range.start)} />}
            {range.punchOut && <div data-strip-punch="out" style={edge(range.end)} />}
          </>
        )}
        <div ref={line} data-strip-playhead="1" style={{ position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, background: '#fff', boxShadow: '0 0 5px rgba(255,255,255,0.7)', pointerEvents: 'none' }} />
      </div>
      {!whole.current && (
        <input type="range" min={0} max={Math.max(0.001, total - v.span)} step={0.01} value={v.from} title={tr('Scroll')} onChange={(e) => change({ from: Number(e.target.value), span: v.span })}
          style={{ width: '100%', height: 10, margin: 0, flexShrink: 0 }} />
      )}
      <div style={{ position: 'absolute', right: 6, top: 4, display: 'flex', gap: 3 }}>
        <button style={btn} title={tr('Zoom out at the playhead (Ctrl + wheel)')} onClick={() => zoomBy(1 / 1.5)}>−</button>
        <button style={btn} title={tr('Zoom in at the playhead (Ctrl + wheel)')} onClick={() => zoomBy(1.5)}>+</button>
        <button style={btn} title={tr('Show everything')} onClick={() => change({ from: 0, span: total })}>⤢</button>
      </div>
    </div>
  )
}
