// The whole song as one waveform at the bottom of the Mixer: what is heard (muted tracks are left out, clip and track
// volume count), so you see where the playhead is and jump to another place without going back to the Studio.
// Next to it the loop and the punch range, as in the Studio.
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { bufferOf, failedFiles, loadBuffer, onBuffersChanged, projectEndBeat } from '../../audio/engine'
import { minMax } from '../../audio/wave'
import { useProjectStore } from '../../stores/project.store'
import type { Clip, Track } from '../../types'
import { srcAt, toggleLoop, togglePunch } from '../timeline/studioOps'
import { WaveStrip, type DrawStrip } from '../common/WaveStrip'
import { tr } from '../../i18n/tr'

export function SongStrip(): React.ReactElement {
  const project = useProjectStore((s) => s.project)
  const [version, bump] = useState(0)
  useEffect(() => onBuffersChanged(() => bump((n) => n + 1)), [])
  // opened without the Studio having been open: the files are read here
  useEffect(() => {
    for (const t of project.tracks) for (const c of t.clips) if (c.audioFile && !bufferOf(c.audioFile) && !failedFiles.has(c.audioFile)) void loadBuffer(c.audioFile)
  }, [project.tracks])
  const { loop, punchIn, punchOut } = project
  const length = Math.max(16, Math.ceil(projectEndBeat(project)) + 4, Math.ceil(loop?.end ?? 0))
  // moving a fader must not make the drawing work harder than the fader: only these parts of the project count
  const { tracks, bpm, tempoMap } = project
  const heard = useMemo(() => {
    const solo = tracks.some((t) => t.soloed)
    const group = (t: Track): Track | undefined => tracks.find((g) => g.id === t.parentId)
    return tracks.filter((t) => t.type !== 'group' && !t.muted && !group(t)?.muted && (!solo || t.soloed || group(t)?.soloed))
      .flatMap((t) => t.clips.map((clip): { clip: Clip; track: Track; gain: number } => ({ clip, track: t, gain: t.volume * (group(t)?.volume ?? 1) })))
  }, [tracks])
  const draw = useCallback<DrawStrip>((g, W, H, from, span, dpr) => {
    const bar = project.timeSignature?.[0] ?? 4
    const px = W / span
    const every = [1, 2, 4, 8, 16, 32, 64].find((n) => n * bar * px > 46) ?? 128
    g.font = '9px system-ui'
    for (let b = Math.floor(from / bar); b * bar < from + span; b++) {
      if (b % every) continue
      const x = Math.round((b * bar - from) * px)
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x, 0, 1, H)
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillText(String(b + 1), x + 3, 9)
    }
    const cols = Math.floor(W * dpr), mid = (H / 2) * dpr
    const hi = new Float32Array(cols), lo = new Float32Array(cols)
    const beat = (x: number): number => from + (x / cols) * span
    g.setTransform(1, 0, 0, 1, 0, 0)
    for (const { clip, track, gain } of heard) {
      const x0 = Math.max(0, Math.floor(((clip.startTime - from) / span) * cols)), x1 = Math.min(cols, Math.ceil(((clip.startTime + clip.duration - from) / span) * cols))
      if (x1 <= x0) continue
      if (clip.notes?.length && !clip.audioFile) {              // notes: small dashes, high notes above
        g.fillStyle = `${track.color}aa`
        for (const n of clip.notes) {
          const a = ((clip.startTime + n.startTime - from) / span) * cols
          if (a > cols || a < 0 || n.startTime > clip.duration) continue
          g.fillRect(a, H * dpr * (0.92 - 0.8 * Math.max(0, Math.min(1, (n.pitch - 24) / 84))), Math.max(1, (n.duration / span) * cols - 1), 1.5 * dpr)
        }
        continue
      }
      const buf = clip.audioFile ? bufferOf(clip.audioFile) : undefined
      if (!buf) continue
      const k = (clip.gain ?? 1) * gain
      for (let x = x0; x < x1; x++) {
        const [l, h] = minMax(buf, srcAt(clip, project, Math.max(0, beat(x) - clip.startTime)), srcAt(clip, project, Math.min(clip.duration, beat(x + 1) - clip.startTime)))
        // tracks add up like loudness, not like two peaks at the very same moment
        hi[x] = Math.hypot(hi[x], h * k); lo[x] = Math.hypot(lo[x], l * k)
      }
    }
    // as high as the strip allows: the loudest place of what is seen fills it (at most 4 times larger)
    let top = 0
    for (let x = 0; x < cols; x++) top = Math.max(top, hi[x], lo[x])
    const scale = top > 0 ? Math.min(4, 0.94 / top) * mid : 0
    g.fillStyle = '#8b5cf6'
    for (let x = 0; x < cols; x++) if (hi[x] || lo[x]) g.fillRect(x, mid - hi[x] * scale, 1, Math.max(1, (hi[x] + lo[x]) * scale))
  }, [heard, bpm, tempoMap, project.timeSignature, version])      // eslint-disable-line react-hooks/exhaustive-deps
  const button = (label: string, title: string, on: boolean, click: () => void): React.ReactElement => (
    <button className={`btn ${on ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={on} title={title} onClick={click}
      style={{ flex: 1, minHeight: 0, maxHeight: 28, padding: '0 8px', fontSize: 10, lineHeight: 1, whiteSpace: 'nowrap', justifyContent: 'center' }}>{label}</button>
  )
  return (
    // 164 px, less only in a low window, so that the faders keep their room
    <div className="song-strip" style={{ height: 'clamp(64px, calc(100vh - 620px), 164px)', flexShrink: 0, display: 'flex', borderTop: '1px solid #11161b' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: 3, flexShrink: 0 }}>
        {button(tr('⟳ Loop'), tr('Loop on / off'), !!loop?.enabled, toggleLoop)}
        {button(tr('Punch in'), tr('Punch in (Cubase I): recording starts at the start of the range. Switching it on puts the start at the playhead (unless the loop is on)'), !!punchIn, () => togglePunch('punchIn'))}
        {button(tr('Punch out'), tr('Punch out (Cubase O): recording stops at the end of the range. Switching it on puts the end at the playhead (unless the loop is on)'), !!punchOut, () => togglePunch('punchOut'))}
      </div>
      <WaveStrip id={project.id} start={0} length={length} draw={draw}
        range={loop && loop.end > loop.start ? { start: loop.start, end: loop.end, loop: loop.enabled, punchIn: !!punchIn, punchOut: !!punchOut } : undefined} />
    </div>
  )
}
