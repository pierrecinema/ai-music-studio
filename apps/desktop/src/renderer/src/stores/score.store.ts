// The score of the next song (ACE Music v1 Flash): written by the model, edited as MIDI tracks in the Studio, followed by the model.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface ScoreState {
  abc: string                                 // as the model wrote it
  use: boolean                                // the next song follows it
  tracks: Record<string, string>              // voice of the score -> its track in the Studio
  chordTrack: string
  offset: number                              // beats: an upbeat starts late in its bar
  job: { id: string; text: string } | null
  set: (s: Partial<Omit<ScoreState, 'set'>>) => void
}

export const useScore = create<ScoreState>()(persist((set) => ({
  abc: '', use: true, tracks: {}, chordTrack: '', offset: 0, job: null, set: (s) => set(s),
}), { name: 'ams-score', partialize: (s) => ({ abc: s.abc, use: s.use, tracks: s.tracks, chordTrack: s.chordTrack, offset: s.offset }) }))
