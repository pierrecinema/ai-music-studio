// The way of a score into the Studio and back: one MIDI track per voice and one for the chords; what is edited there is what the model follows.
import { nanoid } from 'nanoid'
import { useProjectStore } from '../stores/project.store'
import { useAudioStore } from '../stores/audio.store'
import { useScore } from '../stores/score.store'
import { chordOf, chordPitches, metreBeats, parseAbc, writeAbc, type AbcScore, type ScoreNote } from './abcScore'
import { tr } from '../i18n/tr'
import type { Track } from '../types'

const COLORS = ['#a855f7', '#f59e0b', '#22d3ee', '#22c55e']
export const scoreSeconds = (s: AbcScore): number => (s.length * 60) / s.bpm
export const voiceLabel = (name: string): string => (/vocal|voice/i.test(name) ? tr('Vocal melody') : /^ins/i.test(name) ? tr('Instrument melody') : name)

/** the chords of a score as notes: each one sounds until the next */
export const chordNotes = (s: AbcScore): ScoreNote[] => s.chords.flatMap((c, i) => {
  const end = s.chords[i + 1]?.beat ?? s.length
  return /^N\.?C/i.test(c.name) || end <= c.beat ? [] : (chordPitches(c.name) ?? []).map((pitch) => ({ pitch, startTime: c.beat, duration: end - c.beat }))
})

export function scoreToStudio(abc: string): number {
  const s = parseAbc(abc), st = useProjectStore.getState()
  const bar = metreBeats(s.metres[0]?.text ?? '4/4'), first = s.bars[1] ?? bar
  const offset = first < bar - 1e-6 ? bar - first : 0
  st.setBpm(Math.round(s.bpm)); useAudioStore.setState({ bpm: Math.round(s.bpm) })
  const length = Math.ceil((s.length + offset) / bar) * bar
  const add = (name: string, color: string, notes: ScoreNote[], velocity: number): string => {
    useProjectStore.getState().addTrack('midi')
    const ts = useProjectStore.getState().project.tracks, id = ts[ts.length - 1].id
    useProjectStore.getState().updateTrack(id, { name, color, program: 0 })
    useProjectStore.getState().addClip(id, { startTime: 0, duration: length, name, notes: notes.map((n) => ({ ...n, startTime: n.startTime + offset, velocity, id: nanoid() })) })
    return id
  }
  const tracks: Record<string, string> = {}
  s.voices.forEach((v, i) => { tracks[v.id] = add(voiceLabel(v.name), COLORS[i % COLORS.length], v.notes, 96) })
  const chords = chordNotes(s)
  useScore.getState().set({ tracks, chordTrack: chords.length ? add(tr('Chords'), '#e2e8f0', chords, 64) : '', offset })
  return Object.keys(tracks).length + (chords.length ? 1 : 0)
}

function notesOf(t: Track, offset: number): ScoreNote[] {
  return t.clips.flatMap((c) => (c.notes ?? []).filter((n) => n.startTime < c.duration)
    .map((n) => ({ pitch: Math.round(n.pitch), startTime: c.startTime + n.startTime - offset, duration: Math.min(n.duration, c.duration - n.startTime) })))
    .filter((n) => n.startTime > -1e-6).sort((a, b) => a.startTime - b.startTime || a.pitch - b.pitch)
}

const same = (a: ScoreNote[], b: ScoreNote[]): boolean => {
  const key = (x: ScoreNote[]): string => x.map((n) => `${n.pitch} ${Math.round(n.startTime * 24)} ${Math.round(n.duration * 24)}`).sort().join()
  return key(a) === key(b)
}

/** The score as it is now: with the changes made in the Studio when its tracks are still there */
export function currentScore(): { score: AbcScore; abc: string; inStudio: boolean; edited: boolean } | null {
  const { abc, tracks, chordTrack, offset } = useScore.getState()
  if (!abc) return null
  const s = parseAbc(abc), project = useProjectStore.getState().project
  const track = (id: string): Track | undefined => project.tracks.find((t) => t.id === id)
  const inStudio = s.voices.some((v) => track(tracks[v.id]))
  if (!inStudio) return { score: s, abc, inStudio, edited: false }
  const voices = s.voices.map((v) => { const t = track(tracks[v.id]); return { ...v, notes: t ? notesOf(t, offset) : [] } })
  const ct = track(chordTrack)
  let chords = s.chords
  if (ct && !same(notesOf(ct, offset), chordNotes(s))) {
    const at = new Map<number, number[]>()
    for (const n of notesOf(ct, offset)) { const b = Math.round(n.startTime * 4) / 4; at.set(b, [...(at.get(b) ?? []), n.pitch]) }
    chords = [...at].sort((a, b) => a[0] - b[0]).flatMap(([beat, pitches]) => {
      const was = s.chords.find((c) => Math.abs(c.beat - beat) < 0.13), old = was && chordPitches(was.name)
      const name = was && old && [...old].sort((a, b) => a - b).join() === [...pitches].sort((a, b) => a - b).join() ? was.name : chordOf(pitches, s.key)
      return name ? [{ beat, name }] : []
    })
  } else if (!ct && chordTrack) chords = []                                     // the chord track was deleted: the model chooses the chords
  const edited = chords !== s.chords || Math.round(project.bpm) !== Math.round(s.bpm) || voices.some((v, i) => !same(v.notes, s.voices[i].notes))
  if (!edited) return { score: s, abc, inStudio, edited }
  const end = Math.max(0, ...voices.flatMap((v) => v.notes.map((n) => n.startTime + n.duration)))
  const now = writeAbc({ ...s, bpm: project.bpm, voices, chords, length: Math.max(s.length, end) })
  return { score: parseAbc(now), abc: now, inStudio, edited }
}
