// Reading a project file: kept apart from io.ts (no stores, no audio) so the tests can use it.
import type { Project } from '../types'
import { formerRoom } from '../audio/soundbank'

const FORMAT = 'ams-project'
const VERSION = 1
interface ProjectFile { format: string; version: number; savedWith: string; project: Project }

/** saved by a version before `than` ("1.0.224") */
function savedBefore(savedWith: string | undefined, than: string): boolean {
  const [a, b] = [savedWith ?? '', than].map((v) => v.match(/^(\d+)\.(\d+)\.(\d+)/)?.slice(1).map(Number))
  if (!a || !b) return false
  const i = a.findIndex((x, k) => x !== b[k])
  return i >= 0 && a[i] < b[i]
}

export function parseProject(text: string): Project {
  const data = JSON.parse(text) as Partial<ProjectFile>
  if (data.format !== FORMAT || !data.project) throw new Error('This is not an AI Music Studio project file.')
  if ((data.version ?? 1) > VERSION) throw new Error('This project was saved by a newer version of the app. Please update first.')
  const p = data.project
  // up to 1.0.223 the sound-pack instruments had a room by themselves: songs from then keep their sound
  const roomy = savedBefore(data.savedWith, '1.0.224')
  // be forgiving with missing fields so that old or hand-edited files still open
  return {
    ...p,                                // everything else (markers, loop, tempo and signature changes, returns, master effects, …)
    id: p.id ?? crypto.randomUUID(),
    name: p.name ?? 'Untitled Project',
    bpm: p.bpm || 120,
    timeSignature: p.timeSignature ?? [4, 4],
    sampleRate: p.sampleRate || 44100,
    tracks: (p.tracks ?? []).map((t) => ({ ...t, ...(roomy && t.reverb === undefined && (t.type === 'midi' || t.type === 'instrument') ? { reverb: formerRoom(t) } : {}), clips: t.clips ?? [], volume: t.volume ?? 0.8, pan: t.pan ?? 0, muted: !!t.muted, soloed: !!t.soloed })),
    createdAt: p.createdAt ?? new Date().toISOString(),
    updatedAt: p.updatedAt ?? new Date().toISOString()
  }
}
