// MIDI recording: notes played on the Piano Roll's keyboard (mouse) or on a MIDI keyboard (Web MIDI) become note boxes
// on the selected MIDI track while the song plays, at the beat they were played and as long as the key was held.
import { useProjectStore } from '../stores/project.store'
import { useAudioStore } from '../stores/audio.store'
import { useUIStore } from '../stores/ui.store'
import { LOCKED_TRACK, currentBeat, isPlaying, onTransportStop, play, previewNote, releaseNote, setRecordingClip, micProblem, startRecording } from './engine'
import type { Track } from '../types'
import { pianoFocus } from '../components/timeline/studioOps'
import { armedTrack, canRecordAudio } from './recInput'

const NOTE_TRACKS: Track['type'][] = ['midi', 'instrument', 'vocal']

let rec: { trackId: string; clipId: string; held: Map<number, { beat: number; velocity: number }> } | null = null

export const isMidiRecording = (): boolean => rec !== null

function noteTrack(): Track | undefined {
  const st = useProjectStore.getState()
  // an armed MIDI track (red button) first, then the selected one
  const armed = armedTrack(st.project)
  if (armed && NOTE_TRACKS.includes(armed.type)) return armed
  return st.project.tracks.find((t) => t.id === st.selectedTrackId && NOTE_TRACKS.includes(t.type))
}

/** Record: MIDI when a MIDI track or a MIDI clip is selected, the Piano Roll is open or was clicked last;
 *  audio (microphone) otherwise. */
export async function startAnyRecording(): Promise<string | null> {
  const st = useProjectStore.getState()
  // an armed track decides: audio (microphone) or MIDI
  const armed = armedTrack(st.project)
  if (armed && canRecordAudio(armed) && armed.type !== 'vocal') return startSound()
  if (armed && NOTE_TRACKS.includes(armed.type) && armed.type !== 'vocal') return startMidiRecording()
  const midiClip = st.project.tracks.some((t) => NOTE_TRACKS.includes(t.type) && t.clips.some((c) => c.id === st.selectedClipId && !c.audioFile))
  if (noteTrack() || midiClip || pianoFocus.active || useUIStore.getState().activeView === 'piano-roll') return startMidiRecording()
  return startSound()
}

/** The microphone. Without one the song plays all the same, and what is moved is recorded: Record used to stop with a message,
 *  so no knob of a MIDI controller could write its curve (owner, 1.1.2027). With an empty Studio there is nothing to move. */
async function startSound(): Promise<string | null> {
  const problem = await startRecording()
  const why = micProblem()
  if (!problem || !why) return problem
  if (!useProjectStore.getState().project.tracks.some((t) => t.clips.length)) {
    if (why.startsWith('Windows')) void window.api.shell?.openProject?.('micPrivacy')
    return problem
  }
  useAudioStore.setState({ isRecording: true, recNote: why })
  if (!isPlaying()) await play()
  return null
}

export async function startMidiRecording(): Promise<string | null> {
  if (rec) return null
  const st = useProjectStore.getState()
  let track = noteTrack()
  if (!track) {
    st.addTrack('midi')
    track = useProjectStore.getState().project.tracks.at(-1)!
    useProjectStore.getState().selectTrack(track.id)
  }
  if (track.locked) return LOCKED_TRACK
  const perBar = st.project.timeSignature?.[0] ?? 4
  const at = isPlaying() ? currentBeat() : useAudioStore.getState().currentBeat
  // the selected clip if the playhead is inside it, else a new clip from the bar the playhead is in
  const sel = track.clips.find((c) => c.id === st.selectedClipId && !c.audioFile && at >= c.startTime && at < c.startTime + c.duration)
  let clipId = sel?.id
  if (!clipId) {
    const start = Math.floor(at / perBar) * perBar
    useProjectStore.getState().addClip(track.id, { startTime: start, duration: perBar, notes: [], name: 'Recorded MIDI' })
    clipId = useProjectStore.getState().project.tracks.find((t) => t.id === track!.id)!.clips.at(-1)!.id
  }
  setRecordingClip(clipId)
  useProjectStore.getState().selectClip(clipId)
  rec = { trackId: track.id, clipId, held: new Map() }
  useAudioStore.setState({ isRecording: true })
  void connectMidiKeyboards()
  if (!isPlaying()) await play()
  return null
}

export function stopMidiRecording(): void {
  if (!rec) return
  for (const pitch of [...rec.held.keys()]) noteOff(pitch)
  rec = null
  setRecordingClip(null)
  useAudioStore.setState({ isRecording: false })
}

onTransportStop(stopMidiRecording)

/** A key goes down (Piano Roll keyboard, MIDI keyboard): it sounds, and while recording it starts a note. */
export function noteOn(pitch: number, velocity = 100): void {
  const st = useProjectStore.getState()
  const track = rec ? st.project.tracks.find((t) => t.id === rec!.trackId) : noteTrack()
  void previewNote(pitch, velocity, track, !!track?.instrument?.vst)
  if (rec && isPlaying()) rec.held.set(pitch, { beat: currentBeat(), velocity })
}

/** The key comes up: while recording, the note is written into the clip (which grows bar by bar if needed). */
export function noteOff(pitch: number): void {
  const st0 = useProjectStore.getState()
  releaseNote(pitch, rec ? st0.project.tracks.find((t) => t.id === rec!.trackId) : noteTrack())
  if (!rec) return
  const h = rec.held.get(pitch)
  if (!h) return
  rec.held.delete(pitch)
  const st = useProjectStore.getState()
  const clip = st.project.tracks.find((t) => t.id === rec!.trackId)?.clips.find((c) => c.id === rec!.clipId)
  if (!clip) return
  const end = isPlaying() ? currentBeat() : h.beat + 0.25
  const startTime = Math.max(0, h.beat - clip.startTime)
  const duration = Math.max(0.0625, end - h.beat)
  st.addNote(rec.trackId, rec.clipId, { pitch, startTime, duration, velocity: h.velocity })
  const perBar = st.project.timeSignature?.[0] ?? 4
  const need = Math.ceil((startTime + duration) / perBar) * perBar
  if (need > clip.duration) st.updateClip(rec.trackId, rec.clipId, { duration: need })
}

// ── MIDI keyboards: see midi/hardware.ts (Settings → MIDI) ──────────────────────

export async function connectMidiKeyboards(): Promise<number> {
  const { startMidiHardware } = await import('../midi/hardware')
  return startMidiHardware()
}
