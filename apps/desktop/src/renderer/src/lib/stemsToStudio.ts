import { useProjectStore } from '../stores/project.store'
import { loadBuffer } from '../audio/engine'
import { tr } from '../i18n/tr'

const COLORS: Record<string, string> = { Vocals: '#ec4899', 'Bass and synths': '#8b5cf6', Kick: '#ef4444', Claps: '#f97316', 'Hi-Hats': '#eab308', Percussion: '#22c55e', Effects: '#06b6d4' }

/** Every stem on its own audio track at bar 1, together in a group named after the song. With the tempo of the stems they are in time
 *  in a project of any tempo; an empty project takes over their tempo. Returns how many tracks were added. */
export async function stemsToStudio(title: string, stems: Array<{ name: string; path: string }>, bpm?: number | null): Promise<number> {
  const loaded = (await Promise.all(stems.map(async (s) => ({ ...s, buf: await loadBuffer(s.path) })))).filter((s) => s.buf)
  if (!loaded.length) return 0
  if (bpm && !useProjectStore.getState().project.tracks.some((t) => t.clips.length)) useProjectStore.getState().setBpm(bpm)
  const ids: string[] = []
  for (const s of loaded) {
    const store = useProjectStore.getState()
    store.addTrack('audio')
    const track = useProjectStore.getState().project.tracks.at(-1)!
    const name = `${title} – ${tr(s.name)}`
    store.updateTrack(track.id, { name, color: COLORS[s.name] ?? track.color })
    store.addClip(track.id, { startTime: 0, duration: (s.buf!.duration * (bpm || store.project.bpm || 120)) / 60, audioFile: s.path, name, warpBpm: bpm || undefined, gridFirst: bpm ? 0 : undefined })
    ids.push(track.id)
  }
  if (ids.length > 1) {
    useProjectStore.getState().groupTracks(ids)
    const g = useProjectStore.getState().selectedTrackId
    if (g) useProjectStore.getState().updateTrack(g, { name: title })
  }
  return ids.length
}
