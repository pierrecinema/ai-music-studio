// Reading a project file: kept apart from io.ts (no stores, no audio) so the tests can use it.
import type { Marker, Project } from '../types'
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

// Up to 1.0.240 the song generator put a marker at every part of a song, and a project kept them for ever, whatever was done in it
// later. The owner does not want them in the Studio (1.1.2027). They are told by their names (in the language of the app then), on whole
// bars, three or more of them; other markers stay. Nothing is lost: they are kept aside and can be brought back.
const PARTS = new Set(['Bridge', 'Chorus', 'Couplet', 'Drop', 'Estribillo', 'Estrofa', 'Intro', 'Outro', 'Pont', 'Ponte', 'Pre-Chorus', 'Pre-chorus', 'Pre-estribillo', 'Pre-ritornello', 'Pré-refrain', 'Pré-refrão', 'Puente', 'Refrain', 'Refrão', 'Ritornello', 'Strofa', 'Strophe', 'Verse', 'Verso', 'Бридж', 'Вступление', 'Дроп', 'Концовка', 'Куплет', 'Предприпев', 'Припев', '主歌', '前奏', '副歌', '尾奏', '桥段', '预副歌'])
function withoutParts(p: Project): Pick<Project, 'markers' | 'partMarkers'> {
  const isPart = (m: Marker): boolean => m.end === undefined && PARTS.has(m.name) && Math.abs(m.beat / 4 - Math.round(m.beat / 4)) < 0.01
  const parts = (p.markers ?? []).filter(isPart)
  if (p.keepParts || parts.length < 3) return { markers: p.markers, partMarkers: p.partMarkers }
  return { markers: p.markers!.filter((m) => !isPart(m)), partMarkers: [...(p.partMarkers ?? []), ...parts] }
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
    ...withoutParts(p),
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
