import { BigSong } from '../../audio/bigSong'
import React, { useEffect, useRef, useState } from 'react'
import { themeColor } from '../../lib/themeColor'
import { masterPlayer } from '../../audio/master/player'
import { tr } from '../../i18n/tr'

// The waveform of the song before (grey) and after the chain (colour), clipping marks (red), the play position and
// the loop region. Click: jump there. Drag: mark a region to loop. Ctrl + wheel or the zoom slider: zoom.

const cache = new WeakMap<AudioBuffer, { key: string; p: Float32Array }>()   // the picture is redrawn every frame

function peaks(buf: AudioBuffer | BigSong | null, from: number, to: number, cols: number): Float32Array | null {
  if (!buf) return null
  if (buf instanceof BigSong) return buf.peaks(from, to, cols)      // a song on the disk: coarse picture or a loaded detail window
  const key = `${from}|${to}|${cols}`
  const hit = cache.get(buf)
  if (hit && hit.key === key) return hit.p
  const p = computePeaks(buf, from, to, cols)
  cache.set(buf, { key, p })
  return p
}

function computePeaks(buf: AudioBuffer, from: number, to: number, cols: number): Float32Array {
  const out = new Float32Array(cols * 2)
  const chans = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, c) => buf.getChannelData(c))
  const a = Math.floor(from * buf.sampleRate), b = Math.min(buf.length, Math.ceil(to * buf.sampleRate))
  // one column = the same time everywhere; past the end of the song there is nothing to draw (empty room)
  const step = Math.max(1e-6, ((to - from) * buf.sampleRate) / cols)
  for (let x = 0; x < cols; x++) {
    let lo = 0, hi = 0
    const s = Math.floor(a + x * step), e = Math.min(b, Math.max(Math.floor(a + x * step) + 1, Math.floor(a + (x + 1) * step)))
    const inc = Math.max(1, Math.floor((e - s) / 400))
    for (const ch of chans) for (let i = s; i < e; i += inc) { const v = ch[i]; if (v < lo) lo = v; if (v > hi) hi = v }
    out[x * 2] = lo; out[x * 2 + 1] = hi
  }
  return out
}

export function MasterWave({ before, after, clips, show, markers = [], spots = [], onSpot, height = 160 }: {
  before: AudioBuffer | BigSong | null
  after: AudioBuffer | BigSong | null
  clips: number[]                    // seconds where the shown version reaches 0 dBFS
  show: 'both' | 'before' | 'after'
  markers?: Array<{ t: number; name: string }>
  spots?: Array<{ id: string; start: number; end: number; level: 1 | 2; done: boolean; on: boolean }>   // "Check the song": numbered, click one to open it
  onSpot?: (id: string) => void
  height?: number
}): React.ReactElement {
  const canvas = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [scroll, setScroll] = useState(0)          // seconds at the left edge
  const [, tick] = useState(0)
  const drag = useRef<{ x0: number; t0: number; moved: boolean } | null>(null)
  const dur = before?.duration ?? 0
  // a song on the disk loads a finer picture while zoomed in: redraw when it arrives
  useEffect(() => {
    if (!(before instanceof BigSong)) return
    before.onDetail = () => tick((n) => n + 1)
    return () => { before.onDetail = null }
  }, [before])
  // the view reaches a little past the end of the song, so the end is easy to see and to mark
  const total = dur + Math.max(2, dur * 0.1)
  const ZMIN = 0.4                                   // zoomed out further than the song: more room after the end
  const span = total / zoom

  // the play line is redrawn at 60 Hz, not at the display's rate: adding a 144 Hz repaint of this canvas on top
  // of the four meters left nothing for scrolling
  useEffect(() => {
    let waiting = false
    return masterPlayer.on(() => {
      if (waiting) return
      waiting = true
      setTimeout(() => { waiting = false; tick((n) => n + 1) }, 16)
    })
  }, [])
  // after an edit the zoom stays; only the scroll position is kept inside the (shorter or longer) song
  useEffect(() => { setScroll((sc) => Math.max(0, Math.min(sc, total - total / zoom))) }, [total, zoom])

  // redraw on every animation frame while playing (the play line), else when something changes
  useEffect(() => {
    let raf = 0
    const draw = (): void => {
      const cv = canvas.current, w = wrap.current
      if (!cv || !w) return
      const W = Math.max(100, Math.floor(w.clientWidth)), H = height, dpr = window.devicePixelRatio || 1
      if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px` }
      const g = cv.getContext('2d')!
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.fillStyle = '#121317'; g.fillRect(0, 0, W, H)
      if (!before) return
      const from = scroll, to = Math.min(total, scroll + span)
      const x = (t: number): number => ((t - from) / (to - from)) * W
      for (const s of spots) {
        const a = x(s.start), w = Math.max(3, x(s.end) - a), c = s.done ? '63,185,112' : s.level === 2 ? '240,82,82' : '234,197,79'
        g.fillStyle = `rgba(${c},${s.on ? 0.42 : 0.2})`; g.fillRect(a, 0, w, H)
        g.fillStyle = `rgb(${c})`; g.fillRect(a, 0, w, 4)
      }
      const loop = masterPlayer.loop
      if (loop && !spots.length) { g.fillStyle = masterPlayer.loopOn ? themeColor('--accent-dim', 'rgba(124,58,237,0.22)') : 'rgba(255,255,255,0.07)'; g.fillRect(x(loop.start), 0, x(loop.end) - x(loop.start), H) }
      const mid = H / 2
      const paint = (buf: AudioBuffer | BigSong | null, color: string): void => {
        const p = peaks(buf, from, to, W)
        if (!p) return
        g.fillStyle = color
        for (let i = 0; i < W; i++) g.fillRect(i, mid - p[i * 2 + 1] * mid, 1, Math.max(1, (p[i * 2 + 1] - p[i * 2]) * mid))
      }
      if (show !== 'after') paint(before, show === 'both' ? 'rgba(156,163,175,0.55)' : '#9ca3af')
      if (show !== 'before') { g.globalAlpha = show === 'both' ? 0.75 : 1; paint(after, themeColor('--accent-light', '#9d5ff8')); g.globalAlpha = 1 }
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, mid, W, 1)
      if (to > dur) {                                   // after the end of the song: darker, with an end line
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x(dur), 0, W - x(dur), H)
        g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x(dur), 0, 1, H)
      }
      g.fillStyle = '#ef4444'
      for (const c of clips) if (c >= from && c <= to) g.fillRect(x(c), 0, 1.5, H)
      g.font = '10px system-ui'
      for (const m of markers) if (m.t >= from && m.t <= to) { g.fillStyle = '#eab308'; g.fillRect(x(m.t), 0, 1.5, H); g.fillText(m.name, x(m.t) + 3, 11) }
      // time ruler
      g.fillStyle = '#6b7280'; g.font = '10px system-ui'
      const stepS = [1, 2, 5, 10, 15, 30, 60].find((s) => (s / (to - from)) * W > 60) ?? 60
      for (let t = Math.ceil(from / stepS) * stepS; t < to; t += stepS) {
        g.fillRect(x(t), H - 10, 1, 10)
        g.fillText(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, x(t) + 3, H - 2)
      }
      const pos = masterPlayer.position()
      g.fillStyle = '#fff'; g.fillRect(x(pos), 0, 1.5, H)
      g.beginPath(); g.moveTo(x(pos) - 6, 0); g.lineTo(x(pos) + 7, 0); g.lineTo(x(pos) + 0.75, 9); g.closePath(); g.fill()   // grip to drag
      const at = spotsX(from, to, W)
      spots.forEach((s, i) => {
        const a = at[i]
        g.fillStyle = s.done ? '#3fb970' : s.level === 2 ? '#f05252' : '#eac54f'
        g.beginPath(); g.arc(a, 16, 9, 0, 7); g.fill()
        g.fillStyle = '#111'; g.font = 'bold 11px system-ui'; g.textAlign = 'center'; g.fillText(s.done ? '✓' : String(i + 1), a, 20); g.textAlign = 'left'
      })
      // zoomed in and playing: the view follows the play position
      if (masterPlayer.playing && !drag.current && zoom > 1 && (pos > to - span * 0.03 || pos < from)) setScroll(Math.max(0, Math.min(total - span, pos - span * 0.1)))
      if (masterPlayer.playing) raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  })

  // Ctrl + wheel zooms the waveform only: stop the page from scrolling as well (needs a non-passive listener)
  useEffect(() => {
    const cv = canvas.current
    if (!cv) return
    const stop = (e: WheelEvent): void => { if (e.ctrlKey || zoom !== 1) e.preventDefault() }
    cv.addEventListener('wheel', stop, { passive: false })
    return () => cv.removeEventListener('wheel', stop)
  }, [zoom])

  const timeAt = (e: React.MouseEvent | MouseEvent): number => {
    const r = canvas.current!.getBoundingClientRect()
    return Math.max(0, Math.min(dur, scroll + ((e.clientX - r.left) / r.width) * span))
  }

  // near the play line (its grip) or on the time ruler at the bottom: drag moves the play position (scrub)
  const scrubZone = (e: React.MouseEvent): boolean => {
    const r = canvas.current!.getBoundingClientRect()
    const px = e.clientX - r.left, py = e.clientY - r.top
    const xp = ((masterPlayer.position() - scroll) / span) * r.width
    return Math.abs(px - xp) < 8 || py > r.height - 18
  }
  const onHover = (e: React.MouseEvent): void => { if (canvas.current) canvas.current.style.cursor = spotUnder(e) ? 'pointer' : scrubZone(e) ? 'ew-resize' : 'text' }

  // where the numbers stand: in the middle of their spot, moved aside when two would cover each other
  const spotsX = (from: number, to: number, W: number): number[] => {
    const x = spots.map((s) => (((s.start + s.end) / 2 - from) / (to - from)) * W)
    const order = x.map((_, i) => i).sort((p, q) => x[p] - x[q])
    order.forEach((i, k) => { if (k && x[i] - x[order[k - 1]] < 20) x[i] = x[order[k - 1]] + 20 })
    return x
  }
  const spotUnder = (e: React.MouseEvent): string | undefined => {
    const r = canvas.current!.getBoundingClientRect(), px = e.clientX - r.left
    if (e.clientY - r.top > 27) return undefined
    return spots[spotsX(scroll, Math.min(total, scroll + span), r.width).findIndex((x) => Math.abs(x - px) < 10)]?.id
  }
  const onDown = (e: React.MouseEvent): void => {
    if (!before) return
    const sp = spotUnder(e)
    if (sp) { onSpot?.(sp); return }
    if (scrubZone(e)) {
      let last = 0
      masterPlayer.seek(timeAt(e))
      drag.current = { x0: e.clientX, t0: 0, moved: true }
      const move = (ev: MouseEvent): void => {
        const now = performance.now()
        if (now - last < 40) return                              // at most 25 jumps a second while playing
        last = now; masterPlayer.seek(timeAt(ev))
      }
      const up = (ev: MouseEvent): void => {
        window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up)
        masterPlayer.seek(timeAt(ev)); drag.current = null
      }
      window.addEventListener('mousemove', move); window.addEventListener('mouseup', up)
      return
    }
    const t0 = timeAt(e)
    drag.current = { x0: e.clientX, t0, moved: false }
    const move = (ev: MouseEvent): void => {
      const d = drag.current
      if (!d) return
      if (Math.abs(ev.clientX - d.x0) > 4) d.moved = true
      if (d.moved) { const t = timeAt(ev); masterPlayer.setLoop({ start: Math.min(d.t0, t), end: Math.max(d.t0, t) }, true) }
    }
    const up = (ev: MouseEvent): void => {
      window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up)
      if (drag.current && !drag.current.moved) masterPlayer.seek(timeAt(ev))
      drag.current = null
    }
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up)
  }

  const onWheel = (e: React.WheelEvent): void => {
    if (!before) return
    if (e.ctrlKey) {
      const t = timeAt(e)
      const z = Math.max(ZMIN, Math.min(200, zoom * (e.deltaY < 0 ? 1.25 : 0.8)))
      const ns = total / z
      setZoom(z); setScroll(Math.max(0, Math.min(total - ns, t - (t - scroll) * (ns / span))))
    } else if (zoom > 1) {                              // wheel (or Shift + wheel): forward and back in the song
      setScroll((s) => Math.max(0, Math.min(total - span, s + (e.deltaY + e.deltaX) / 400 * span)))
    }
  }

  return (
    <div ref={wrap} style={{ width: '100%', userSelect: 'none' }}>
      <canvas ref={canvas} onMouseDown={onDown} onMouseMove={onHover} onWheel={onWheel} style={{ display: 'block', borderRadius: 6, cursor: 'text' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
        <span>{tr('Click: play from there · drag: mark a region · drag the white line or the time ruler: move through the song · Ctrl + wheel: zoom, wheel: scroll')}</span>
        <span style={{ flex: 1 }} />
        {zoom > 1 && <input type="range" min={0} max={Math.max(0, total - span)} step={0.01} value={scroll} style={{ width: 160 }}
          onChange={(e) => setScroll(Number(e.target.value))} title={tr('Scroll')} />}
        {tr('Zoom')} <input type="range" min={0} max={1} step={0.01} value={Math.log(zoom / ZMIN) / Math.log(200 / ZMIN)} style={{ width: 110 }}
          onChange={(e) => { const z = ZMIN * Math.pow(200 / ZMIN, Number(e.target.value)); setZoom(z); setScroll((s) => Math.max(0, Math.min(total - total / z, s))) }} />
        <button className="btn btn-ghost" style={{ fontSize: 10, padding: '1px 6px' }} title={tr('Whole song')} onClick={() => { setZoom(1); setScroll(0) }}>⤢</button>
      </div>
    </div>
  )
}
