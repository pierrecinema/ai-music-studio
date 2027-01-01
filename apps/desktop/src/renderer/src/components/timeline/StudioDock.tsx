// The detail area under the Studio (0.99.4): the selected track (instrument, input, output, colour), its selected
// clip (the notes or the waveform, larger) and its effects. It can be folded away; the choice is remembered.
import React, { useCallback, useEffect, useState } from 'react'
import { useProjectStore } from '../../stores/project.store'
import { useUIStore } from '../../stores/ui.store'
import { bufferOf, onBuffersChanged } from '../../audio/engine'
import { minMax } from '../../audio/wave'
import { srcAt } from './studioOps'
import { FxAmount } from './FxAmount'
import { WaveStrip, type DrawStrip } from '../common/WaveStrip'
import { FxAddSelect, hasRoom, InstrumentSelect, openPlugin, RoomSlider } from './StudioLanes'
import { useSounds } from '../../lib/useSoundPack'
import { TrackInput } from './TrackInput'
import { canRecordAudio } from '../../audio/recInput'
import { INSERT_LABEL } from '../../audio/fx'
import { aboutFx } from '../../lib/about'
import { tr } from '../../i18n/tr'
import { PianoRoll } from '../piano-roll/PianoRoll'
import type { Clip, Track } from '../../types'

export const DOCK_HEIGHT = 300
const DOCK_MIN = 150, DOCK_MAX = 640

const head: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderBottom: '1px solid var(--border)', flexShrink: 0,
  fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden'
}
const kv: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '5px 12px', borderBottom: '1px solid var(--border-subtle, var(--border))', fontSize: 11.5 }

export function useDockOpen(): [boolean, () => void] {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem('ams-studio-dock') !== '0' } catch { return true } })
  const toggle = (): void => { setOpen(!open); try { localStorage.setItem('ams-studio-dock', open ? '0' : '1') } catch { /* storage unavailable */ } }
  return [open, toggle]
}

export function StudioDock({ palette, clipTools, open, toggle }: { palette: string[]; clipTools?: React.ReactNode; open: boolean; toggle: () => void }): React.ReactElement {
  // the height: drag the upper edge (remembered)
  const [height, setHeight] = useState(() => { try { return Math.max(DOCK_MIN, Math.min(DOCK_MAX, Number(localStorage.getItem('ams-studio-dock-h')) || DOCK_HEIGHT)) } catch { return DOCK_HEIGHT } })
  const resize = (e: React.PointerEvent): void => {
    e.preventDefault()
    const y0 = e.clientY, h0 = height
    let h = h0
    const move = (ev: PointerEvent): void => { h = Math.max(DOCK_MIN, Math.min(DOCK_MAX, h0 + y0 - ev.clientY)); setHeight(h) }
    const up = (): void => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); try { localStorage.setItem('ams-studio-dock-h', String(Math.round(h))) } catch { /* storage unavailable */ } }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const project = useProjectStore((s) => s.project)
  const trackId = useProjectStore((s) => s.selectedTrackId)
  const clipId = useProjectStore((s) => s.selectedClipId)
  const track = project.tracks.find((t) => t.id === trackId && t.type !== 'group')
  const clip = track ? track.clips.find((c) => c.id === clipId) ?? null : null

  if (!open) {
    return (
      <div onClick={toggle} title={tr('Show the details of the selected track')}
        style={{ ...head, cursor: 'pointer', borderTop: '1px solid var(--border-mid)', background: 'var(--bg-secondary)' }}>
        ▴ {tr('Details')}{track ? ` · ${track.name}` : ''}
      </div>
    )
  }
  const midi = track?.type === 'midi'
  return (
    <div style={{ position: 'relative', height, flexShrink: 0, display: 'grid', gridTemplateColumns: 'minmax(170px, 250px) minmax(0, 1fr) minmax(170px, 300px)', borderTop: '1px solid var(--border-mid)', background: 'var(--bg-secondary)', overflow: 'hidden' }}>
      <div onPointerDown={resize} onDoubleClick={() => { setHeight(DOCK_HEIGHT); try { localStorage.removeItem('ams-studio-dock-h') } catch { /* storage unavailable */ } }}
        title={tr('Drag: height of the details · double-click: normal height')}
        style={{ position: 'absolute', left: 0, right: 0, top: -3, height: 7, cursor: 'ns-resize', zIndex: 5 }} />
      {/* the track */}
      <div style={{ borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div style={head}>
          <span onClick={toggle} title={tr('Hide the details')} style={{ cursor: 'pointer' }}>▾</span>
          {tr('Track')}{track ? <b style={{ color: 'var(--text-primary)', letterSpacing: 0, textTransform: 'none', overflow: 'hidden', textOverflow: 'ellipsis' }}>· {track.name}</b> : null}
        </div>
        {track ? <div style={{ overflow: 'auto', minHeight: 0 }}>
          <TrackPart track={track} palette={palette} groupName={project.tracks.find((t) => t.id === track.parentId)?.name} />
          {midi && <><div style={{ ...head, borderTop: '1px solid var(--border)' }}>{tr('Effects (inserts)')}</div><FxPart track={track} /></>}
        </div> : (
          <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)' }}>{tr('Click a track to see its details here.')}</div>
        )}
      </div>
      {/* the clip: on a MIDI track the Piano Roll itself (owner, 25.11.2026), else the waveform and its tools */}
      {midi ? (
        <div style={{ gridColumn: '2 / 4', display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, overflow: 'hidden' }}><PianoRoll compact /></div>
      ) : (
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div style={head}>
          {tr('Clip')}{clip ? <b style={{ color: 'var(--text-primary)', letterSpacing: 0, textTransform: 'none' }}>· {clip.name ?? tr('Clip')}</b> : null}
        </div>
        {clip && track ? (
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            {clip.audioFile && clipTools}
            <ClipPicture clip={clip} track={track} />
          </div>
        ) : (
          <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)' }}>{tr('Click a clip to see its notes or its waveform here.')}</div>
        )}
      </div>
      )}
      {/* the effects (on a MIDI track: under the track, the Piano Roll takes the room) */}
      {!midi && <div style={{ borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div style={head}>{tr('Effects (inserts)')}</div>
        {track ? <FxPart track={track} /> : null}
      </div>}
    </div>
  )
}

function TrackPart({ track, palette, groupName }: { track: Track; palette: string[]; groupName?: string }): React.ReactElement {
  const updateTrack = useProjectStore((s) => s.updateTrack)
  useSounds()
  return (
    <div style={{ overflow: 'auto' }}>
      {track.type === 'midi' && (
        <div style={kv}><span style={{ color: 'var(--text-muted)' }}>{tr('Instrument')}</span><InstrumentSelect track={track} style={{ fontSize: 11, maxWidth: 150 }} /></div>
      )}
      {hasRoom(track) && <div style={{ ...kv, gap: 12 }}><span style={{ color: 'var(--text-muted)' }}>{tr('Room')}</span><RoomSlider track={track} /></div>}
      {canRecordAudio(track) && (
        <div style={kv}><span style={{ color: 'var(--text-muted)' }}>{tr('Input')}</span><TrackInput track={track} /></div>
      )}
      <div style={kv}><span style={{ color: 'var(--text-muted)' }}>{tr('Output')}</span><span>{groupName ? `${tr('Group')}: ${groupName}` : 'Master'}</span></div>
      <div style={{ ...kv, borderBottom: 'none', alignItems: 'flex-start' }}>
        <span style={{ color: 'var(--text-muted)' }}>{tr('Colour')}</span>
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 3, justifyContent: 'flex-end', maxWidth: 150 }}>
          {palette.map((c) => (
            <span key={c} title={c} onClick={() => updateTrack(track.id, { color: c })}
              style={{ width: 14, height: 14, borderRadius: 3, background: c, cursor: 'pointer', outline: track.color === c ? '2px solid #fff' : 'none' }} />
          ))}
        </span>
      </div>
    </div>
  )
}

function FxPart({ track }: { track: Track }): React.ReactElement {
  const updateTrack = useProjectStore((s) => s.updateTrack)
  const list = track.fx ?? []
  const set = (next: NonNullable<Track['fx']>): void => updateTrack(track.id, { fx: next })
  return (
    <div style={{ overflow: 'auto', padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: 5 }}>
      {list.map((f, i) => (
        <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 5, border: '1px solid var(--border-mid)', background: 'var(--bg-tertiary)', fontSize: 11.5, opacity: f.on ? 1 : 0.6 }}>
          <span style={{ color: 'var(--text-muted)', fontSize: 10, width: 12 }}>{i + 1}</span>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: f.type === 'vst' ? 'pointer' : 'help' }}
            title={f.type === 'vst' ? `${aboutFx(f)}\n\n${tr('Click')}: ${tr('Open the plugin window')}` : aboutFx(f)}
            onClick={() => { if (f.type === 'vst') void openPlugin(f, track.name) }}>
            {f.type === 'vst' ? `${f.vst?.name ?? tr('VST plugin')} (VST)` : tr(INSERT_LABEL[f.type])}
          </span>
          <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '0 6px', color: f.on ? 'var(--green, #22c55e)' : 'var(--text-muted)' }}
            title={f.on ? tr('On: click to bypass') : tr('Bypassed: click to switch on')}
            onClick={() => set(list.map((x) => (x.id === f.id ? { ...x, on: !x.on } : x)))}>{f.on ? `● ${tr('on')}` : `○ ${tr('off')}`}</button>
          <FxAmount trackId={track.id} fx={f} set={(patch) => set(list.map((x) => (x.id === f.id ? { ...x, ...patch } : x)))} />
          <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '0 5px', color: 'var(--red)' }} title={tr('Remove this effect')}
            onClick={() => set(list.filter((x) => x.id !== f.id))}>×</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <FxAddSelect track={track} style={{ flex: 1, minWidth: 0, fontSize: 11 }} />
        {list.length > 0 && (
          <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '1px 8px' }} title={tr('Show the settings of the effects in a lane under the track')}
            onClick={() => updateTrack(track.id, { showFx: !track.showFx })}>{track.showFx ? tr('Hide settings') : tr('Settings')}</button>
        )}
      </div>
    </div>
  )
}

// the notes of a MIDI clip on a small piano-roll grid, or the waveform of an audio clip, over the whole width, with the
// playhead: click to jump there, Ctrl + wheel to zoom
function ClipPicture({ clip, track }: { clip: Clip; track: Track }): React.ReactElement {
  const project = useProjectStore((s) => s.project)
  const [version, bump] = useState(0)
  useEffect(() => onBuffersChanged(() => bump((n) => n + 1)), [])
  const { bpm, tempoMap } = project
  const draw = useCallback<DrawStrip>((g, W, H, from, span, dpr) => {
    const px = W / span
    // beat lines, stronger every bar (zoomed far out only the bars)
    for (let b = Math.ceil(from); b <= from + span; b++) {
      if (b % 4 && px < 5) continue
      g.fillStyle = b % 4 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)'; g.fillRect(Math.round((b - from) * px), 0, 1, H)
    }
    if (clip.notes?.length) {
      const lo = Math.min(...clip.notes.map((n) => n.pitch)) - 2, hi = Math.max(...clip.notes.map((n) => n.pitch)) + 2
      const rows = Math.max(12, hi - lo + 1), rh = H / rows
      for (let r = 0; r < rows; r++) { if ([1, 3, 6, 8, 10].includes((hi - r) % 12)) { g.fillStyle = 'rgba(255,255,255,0.025)'; g.fillRect(0, r * rh, W, rh) } }
      g.fillStyle = track.color
      for (const n of clip.notes) {
        g.globalAlpha = 0.55 + 0.45 * Math.min(1, (n.velocity ?? 100) / 127)
        g.fillRect((n.startTime - from) * px, (hi - n.pitch) * rh + 1, Math.max(2, n.duration * px - 1), Math.max(2, rh - 2))
      }
      g.globalAlpha = 1
    } else if (clip.audioFile) {
      const buf = bufferOf(clip.audioFile)
      if (!buf) return
      const mid = H / 2, cols = Math.floor(W * dpr), gain = clip.gain ?? 1
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.fillStyle = track.color
      for (let x = 0; x < cols; x++) {
        const t0 = srcAt(clip, project, from + (x / cols) * span), t1 = srcAt(clip, project, from + ((x + 1) / cols) * span)
        const [l, h] = minMax(buf, t0, t1)
        const top = (mid - Math.min(1, h * gain) * mid * 0.95) * dpr, bot = (mid - Math.max(-1, l * gain) * mid * 0.95) * dpr
        g.fillRect(x, top, 1, Math.max(1, bot - top))
      }
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, Math.floor(mid * dpr), cols, 1)
    }
  }, [clip, track.color, bpm, tempoMap, version])      // eslint-disable-line react-hooks/exhaustive-deps
  return <WaveStrip id={clip.id} start={clip.startTime} length={clip.duration} draw={draw} onDoubleClick={clip.notes ? () => useUIStore.getState().setActiveView('piano-roll') : undefined} />
}
