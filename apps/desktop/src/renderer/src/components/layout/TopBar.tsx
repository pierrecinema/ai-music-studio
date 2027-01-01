import { chatShown, useUIStore } from '../../stores/ui.store'
import { tr } from '../../i18n/tr'
import React, { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useAudioStore } from '../../stores/audio.store'
import { useProjectStore } from '../../stores/project.store'
import { pause, play, stopByChoice } from '../../audio/engine'
import { meterFall, meterLength, outputLevels, useListenVolume } from '../../audio/listen'
import { startAnyRecording } from '../../audio/midiRecord'
import { nextWriteMode, useAutoWrite } from '../../audio/autoWrite'
import { setStopMode, stopMode, type StopMode } from '../../audio/transport'
import { historySize, redo, undo } from '../../shortcuts/history'
import { FileMenu } from './FileMenu'
import { runSyncAll, runSyncSelected, selectedAudioIds, useBeatMatch } from '../../beatmatch/store'
import logo from '../../assets/logo.png'

// Linux: Electron draws no window buttons into a hidden title bar there, so the page has its own
function WindowButtons(): React.ReactElement {
  const [max, setMax] = useState(false)
  useEffect(() => {
    void window.api.windowButtons.press('state').then(setMax)
    return window.api.windowButtons.onMaximized(setMax)
  }, [])
  const press = (what: 'minimize' | 'maximize' | 'close') => () => { void window.api.windowButtons.press(what) }
  const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1 }
  return (
    <div className="tb-window">
      <button onClick={press('minimize')} aria-label={tr('Minimize window')} title={tr('Minimize window')}><svg width="10" height="10"><path d="M0 5.5h10" {...line} /></svg></button>
      <button onClick={press('maximize')} aria-label={tr('Maximize window')} title={tr('Maximize window')}>
        <svg width="10" height="10">{max ? <path d="M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" {...line} /> : <path d="M.5.5h9v9h-9z" {...line} />}</svg>
      </button>
      <button className="close" onClick={press('close')} aria-label={tr('Close window')} title={tr('Close window')}><svg width="10" height="10"><path d="M0 0l10 10M10 0L0 10" {...line} /></svg></button>
    </div>
  )
}

// A small knob: drag up / down (Shift: fine), mouse wheel, arrow keys, double-click: 100 %
function VolumeKnob({ value, set }: { value: number; set: (v: number) => void }): React.ReactElement {
  const drag = useRef<{ y: number; v: number } | null>(null)
  const put = (v: number): void => set(Math.max(0, Math.min(1, Math.round(v * 100) / 100)))
  const at = (v: number, r: number): string => { const a = ((-135 + 270 * v) * Math.PI) / 180; return `${(18 + r * Math.sin(a)).toFixed(2)} ${(18 - r * Math.cos(a)).toFixed(2)}` }
  return (
    <div className="tb-knob" role="slider" tabIndex={0} aria-label={tr('Volume')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}
      title={`${tr('Volume')}: ${Math.round(value * 100)} %\n${tr('Volume of everything the app plays. It does not change your song: an export uses the master fader of the mixer.')}\n${tr('Drag up or down, double-click: 100 %')}`}
      onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, v: value } }}
      onPointerMove={(e) => { const d = drag.current; if (d) put(d.v + (d.y - e.clientY) / (e.shiftKey ? 600 : 130)) }}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
      onDoubleClick={() => set(1)} onWheel={(e) => put(value + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.01 : 0.04))}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0
        if (d) { e.preventDefault(); e.stopPropagation(); put(value + d * (e.shiftKey ? 0.01 : 0.05)) }
      }}>
      <svg width="36" height="36" viewBox="0 0 36 36">
        <path className="track" d={`M${at(0, 15.5)} A15.5 15.5 0 1 1 ${at(1, 15.5)}`} />
        {value > 0.004 && <path className="ring" d={`M${at(0, 15.5)} A15.5 15.5 0 ${value > 2 / 3 ? 1 : 0} 1 ${at(value, 15.5)}`} />}
        <circle className="cap" cx="18" cy="18" r="11.5" />
        <path className="mark" d={`M${at(value, 4.5)} L${at(value, 10)}`} />
      </svg>
    </div>
  )
}

// How loud it is, the left channel above the right one, green to red, and at the far right the volume you listen at: for
// everything that plays in the app
function Volume(): React.ReactElement {
  const { volume, setVolume } = useListenVolume()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const shown = [0, 0]
    let raf = 0, last = performance.now()
    const draw = (now: number): void => {
      const seconds = Math.min(0.2, (now - last) / 1000)
      last = now
      outputLevels().forEach((p, side) => {
        const next = meterFall(shown[side], meterLength(p), seconds)
        const bar = box.current?.children[side] as HTMLElement | undefined
        if (bar && next !== shown[side]) bar.style.setProperty('--level', next.toFixed(3))
        shown[side] = next
      })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="tb-section tb-volume">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="var(--text-muted)">
        <path d="M1 5h3l4-3v10l-4-3H1V5z"/>
        <path d="M9.5 4.5c1 1 1.5 1.5 1.5 2.5s-.5 1.5-1.5 2.5" stroke="var(--text-muted)" strokeWidth="1.2" fill="none" strokeLinecap="round"/>
        <path d="M11.5 2.5c1.5 1.5 2 3 2 4.5s-.5 3-2 4.5" stroke="var(--text-secondary)" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.5"/>
      </svg>
      <div className="tb-meter" ref={box} title={tr('Level, left and right')}><i /><i /></div>
      <span className="tb-percent">{Math.round(volume * 100)}%</span>
      <VolumeKnob value={volume} set={setVolume} />
    </div>
  )
}

// Position display (bar.beat.tick) that follows the real play position
// The song position of the playhead: bar . beat . sixteenth (like a DAW), or minutes:seconds. A click switches.
function PositionDisplay(): React.ReactElement {
  const beat = useAudioStore((s) => s.currentBeat)
  const perBar = useProjectStore((s) => s.project.timeSignature?.[0] ?? 4)
  const bpm = useProjectStore((s) => s.project.bpm || 120)
  const [asTime, setAsTime] = useState(() => { try { return localStorage.getItem('ams-pos-time') === '1' } catch { return false } })
  const whole = Math.floor(beat)
  const bar = Math.floor(whole / perBar) + 1
  const inBar = (whole % perBar) + 1
  const sixteenth = Math.floor((beat - whole) * 4) + 1
  const sec = (beat * 60) / bpm
  const text = asTime
    ? `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}.${String(Math.floor((sec % 1) * 10))}`
    : `${bar}.${inBar}.${sixteenth}`
  return (
    <div className="tb-position" style={{ cursor: 'pointer' }}
      data-tooltip={asTime ? 'Song position in minutes:seconds. Click: bar . beat . sixteenth' : 'Song position: bar . beat . sixteenth (1.1.1 = the very start). Click: minutes:seconds'}
      onClick={() => { const v = !asTime; setAsTime(v); try { localStorage.setItem('ams-pos-time', v ? '1' : '0') } catch { /* no storage */ } }}>
      {text}
    </div>
  )
}

const STOP_LABEL: Record<StopMode, string> = {
  start: 'Stop: back to the start',
  stay: 'Stop: stay where it is',
  from: 'Stop: back to where playback started',
  clip: 'Stop: back to the start of the previous clip'
}

export function TopBar(): React.ReactElement {
  const chatOpen = useUIStore(chatShown)
  const setChatOpen = useUIStore((s) => s.setChatOpen)
  const { t } = useTranslation()
  const {
    isPlaying, isRecording, bpm, loading,
    setBpm,
    toggleMetronome, metronomeEnabled
  } = useAudioStore()
  const project = useProjectStore((s) => s.project)
  const dirty = useProjectStore((s) => s.dirty)
  const setProjectBpm = useProjectStore((s) => s.setBpm)
  // re-render when the undo history changes size
  useProjectStore((s) => s.project)
  const hist = historySize()
  // Stop button: where the playhead goes (audio/transport.ts); right-click chooses (kept for next time)
  const [stopWay, setStopWay] = useState<StopMode>(stopMode)
  const [stopMenu, setStopMenu] = useState<{ x: number; y: number } | null>(null)
  const chooseStop = (m: StopMode): void => { setStopWay(m); setStopMenu(null); setStopMode(m) }
  const autoSync = useBeatMatch((s) => s.mode === 'auto')
  const setSyncMode = useBeatMatch((s) => s.setMode)

  // the tempo field: typed freely, taken on Enter or when leaving the field (before, every key was checked at once,
  // so typing "1" on the way to 128 was refused and the field jumped back: the tempo could not be changed)
  const curBpm = project.bpm || bpm                 // the project's tempo is the master (a loaded project brings its own)
  const [bpmDraft, setBpmDraft] = useState(String(curBpm))
  useEffect(() => { setBpmDraft(String(curBpm)) }, [curBpm])
  const applyBpm = (val: number): void => {
    const v = Math.round(Math.max(20, Math.min(300, val)) * 100) / 100
    setBpm(v)
    setProjectBpm(v)
    setBpmDraft(String(v))
  }
  const commitBpm = (text: string): void => {
    const val = parseFloat(text.replace(',', '.'))
    if (val >= 20 && val <= 300) applyBpm(val)
    else setBpmDraft(String(curBpm))
  }
  const stepBpm = (d: number): void => applyBpm(Math.round((curBpm + d) * 10) / 10)

  const write = useAutoWrite((s) => s.mode)
  const toggleRecord = async (): Promise<void> => {
    if (isRecording) { pause(); return }
    const problem = await startAnyRecording()                    // MIDI on a MIDI track / in the Piano Roll
    if (problem) window.alert(tr(problem))
  }

  return (
    <header className={`app-topbar${window.api?.platform === 'win32' ? ' windows' : ''}`} style={{ padding: '0 8px', gap: 0 }}>

      {/* Logo — no-drag region */}
      <div className="tb-section" style={{ marginRight: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '0 8px' }}>
          <img
            src={logo}
            alt="AI Music Studio"
            width={34}
            height={34}
            style={{ display: 'block', filter: 'drop-shadow(0 0 1px rgba(255,255,255,0.85))' }}
          />
          <span className="app-title" style={{ fontWeight: 800, fontSize: 12, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            {tr('AI Music Studio')}
          </span>
        </div>
      </div>

      <div className="tb-divider" />

      {/* File and undo */}
      <div className="tb-section" style={{ gap: 3 }}>
        <FileMenu />
        <button className="tb-btn" onClick={() => void undo()} disabled={hist.undo === 0} data-tooltip="Undo (Ctrl+Z)" style={{ opacity: hist.undo ? 1 : 0.35, fontSize: 14 }}>↶</button>
        <button className="tb-btn" onClick={() => void redo()} disabled={hist.redo === 0} data-tooltip="Redo (Ctrl+Y)" style={{ opacity: hist.redo ? 1 : 0.35, fontSize: 14 }}>↷</button>
      </div>

      <div className="tb-divider" />

      {/* Transport */}
      <div className="tb-section" style={{ gap: 3 }}>
        {/* Back to start */}
        <button className="tb-btn" onClick={() => stopByChoice()}
          onContextMenu={(e) => { e.preventDefault(); setStopMenu({ x: e.clientX, y: e.clientY }) }}
          data-tooltip={`${tr(STOP_LABEL[stopWay])}. ${tr('Right-click: choose where the playhead goes (the space bar then does the same)')}`}>
          <svg width="13" height="13" viewBox="0 0 13 13" fill="currentColor">
            <rect x="2" y="2" width="9" height="9" rx="1" />
          </svg>
        </button>

        {/* Play/Pause */}
        <button
          className={`tb-btn${isPlaying ? ' active' : ''}`}
          title={loading ? tr('Reading audio files…') : undefined}
          onClick={() => (isPlaying ? pause() : void play())}
          data-tooltip={isPlaying ? t('toolbar.pause') : t('toolbar.play')}
          data-play="1"
          style={{ width: 36, height: 36, borderRadius: 8 }}
        >
          {isPlaying
            ? <svg width="13" height="13" viewBox="0 0 13 13" fill="currentColor">
                <rect x="2" y="2" width="3.5" height="9" rx="1"/>
                <rect x="7.5" y="2" width="3.5" height="9" rx="1"/>
              </svg>
            : <svg width="13" height="13" viewBox="0 0 13 13" fill="currentColor">
                <path d="M3 2 L11 6.5 L3 11 Z"/>
              </svg>
          }
        </button>

        {/* Record */}
        <button
          className={`tb-btn record${isRecording ? ' active' : ''}`}
          onClick={() => void toggleRecord()}
          data-tooltip={t('toolbar.record')}
        >
          <svg width="11" height="11" viewBox="0 0 11 11" fill="currentColor">
            <circle cx="5.5" cy="5.5" r="4.5" />
          </svg>
        </button>

        {/* Automation recording: off, touch, latch */}
        <button className={`tb-btn${write !== 'off' ? ' record active' : ''}`} data-autowrite={write} onClick={() => nextWriteMode()}
          title={write === 'off' ? tr('Record automation: off. Click for Touch. While the Record button is on, moved knobs and faders are always recorded') : write === 'touch' ? tr('Touch: while the song plays, moving a fader or knob is recorded as long as you move or hold it. Click for Latch')
            : tr('Latch: recorded from the first movement until you stop. Click to switch off')}
          style={{ fontSize: 10, fontWeight: 700, width: write === 'off' ? undefined : 'auto', padding: write === 'off' ? undefined : '0 7px' }}>
          {write === 'off' ? 'A' : write === 'touch' ? 'A · Touch' : 'A · Latch'}
        </button>
      </div>

      <div className="tb-divider" />

      {/* Position */}
      <div className="tb-section">
        <PositionDisplay />
      </div>

      <div className="tb-divider" />

      {/* BPM */}
      <div className="tb-section">
        <div className="tb-bpm">
          <span style={{ color: 'var(--text-muted)', fontSize: 9, fontWeight: 600, letterSpacing: '0.08em' }}>BPM</span>
          <input
            type="text" inputMode="decimal"
            value={bpmDraft}
            title={tr('Project tempo: type a value (20–300) and press Enter, or use the arrow keys / mouse wheel (Shift: 0.1)')}
            onChange={(e) => setBpmDraft(e.target.value.replace(/[^0-9.,]/g, ''))}
            onFocus={(e) => e.target.select()}
            onBlur={() => commitBpm(bpmDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              else if (e.key === 'Escape') { setBpmDraft(String(curBpm)); (e.target as HTMLInputElement).blur() }
              else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); stepBpm((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 0.1 : 1)) }
              e.stopPropagation()
            }}
            onWheel={(e) => { e.preventDefault(); stepBpm((e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.1 : 1)) }}
          />
        </div>
      </div>

      {/* Auto sync: new audio is stretched to the master BPM */}
      <div className="tb-section" style={{ marginLeft: 4 }}>
        <button
          className={`tb-btn${autoSync ? ' active' : ''}`}
          onClick={() => {
            const sel = selectedAudioIds()
            // several clips selected: sync them together (same start bar), whether auto-sync was on or not
            if (sel.length > 1) { if (!autoSync) setSyncMode('auto'); void runSyncSelected(sel); return }
            const on = !autoSync; setSyncMode(on ? 'auto' : 'ask'); if (on) void runSyncAll()
          }}
          data-tooltip={autoSync ? 'Auto-sync is ON: every audio is kept in time with the master BPM, beats on the grid. With several clips selected: click syncs them together (same start bar).' : 'Auto-sync is off. Click: all audio in the project is synced to the master BPM now, and new audio automatically. With several clips selected: they are synced together, beat 1 of each on the same bar.'}
          style={{ width: 'auto', padding: '0 8px', fontSize: 10, fontWeight: 800, letterSpacing: '0.05em' }}
        >
          {tr('AUTO SYNC')}
        </button>
      </div>

      {/* Time sig */}
      <div className="tb-section" style={{ marginLeft: 4 }}>
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          lineHeight: 1.1, padding: '0 6px',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-mid)',
          borderRadius: 6, height: 32,
          justifyContent: 'center'
        }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>4</span>
          <div style={{ width: '100%', height: 1, background: 'var(--border-mid)' }} />
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>4</span>
        </div>
      </div>

      <div className="tb-divider" />

      {/* Metronome */}
      <div className="tb-section">
        <button
          className={`tb-btn${metronomeEnabled ? ' active' : ''}`}
          onClick={toggleMetronome}
          data-tooltip={t('toolbar.metronome')}
          style={{ fontSize: 15 }}
        >
          ♩
        </button>
      </div>

      {/* Spacer */}
      <div style={{ flex: 1, WebkitAppRegion: 'drag' } as React.CSSProperties} />

      {/* the AI assistant panel, when it is closed: open it again */}
      {!chatOpen && (
        <>
          <div className="tb-divider" />
          <button className="tb-ai" onClick={() => setChatOpen(true)} title={tr('Open the AI assistant')}
            style={{ background: 'var(--accent)', border: 'none', cursor: 'pointer', color: '#fff', fontSize: 12, fontWeight: 700,
              padding: '6px 12px', borderRadius: 8, margin: '0 6px', display: 'inline-flex', alignItems: 'center', gap: 6,
              WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
            ✦ {tr('AI assistant')}
          </button>
        </>
      )}

      {/* Project name */}
      <div className="tb-section tb-project">
        {dirty ? '• ' : ''}{project.name === 'Untitled Project' ? tr('Untitled Project') : project.name}
      </div>

      <div className="tb-divider" />

      <Volume />

      {stopMenu && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 3000 }} onMouseDown={() => setStopMenu(null)} onContextMenu={(e) => { e.preventDefault(); setStopMenu(null) }}>
          <div onMouseDown={(e) => e.stopPropagation()}
            style={{ position: 'fixed', left: stopMenu.x, top: stopMenu.y, minWidth: 220, background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 6, padding: 4, boxShadow: '0 6px 20px rgba(0,0,0,0.45)', fontSize: 12 }}>
            {(Object.entries(STOP_LABEL) as Array<[StopMode, string]>).map(([m, label]) => (
              <div key={m} onClick={() => chooseStop(m)}
                style={{ padding: '6px 10px', borderRadius: 4, cursor: 'pointer', color: 'var(--text-primary)', display: 'flex', gap: 8 }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover, rgba(255,255,255,0.08))' }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}>
                <span style={{ width: 12 }}>{stopWay === m ? '✓' : ''}</span>{tr(label)}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Windows draws its own buttons over the page: the room they need */}
      {window.api?.platform === 'linux' ? <WindowButtons /> : <div className="tb-native" />}
    </header>
  )
}
