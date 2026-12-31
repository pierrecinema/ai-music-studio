// What the AI is told about the open project with every question: enough to know what "this track" or "here" means,
// short enough for services with small limits. Everything else it reads with its tools.
import type { Project } from '../types'

interface Here { selectedTrackId: string | null; selectedClipId: string | null; beat: number; page: string }

export function projectContext(p: Project, here: Here): string {
  const bpb = p.timeSignature?.[0] || 4
  const bar = (beat: number): number => Math.floor(beat / bpb + 1e-6) + 1
  const end = Math.max(0, ...p.tracks.flatMap((t) => t.clips.map((c) => c.startTime + c.duration)))
  const lines = [`Current project: "${p.name}", BPM: ${p.bpm}, time signature ${p.timeSignature.join('/')}, ${end ? `${Math.ceil(end / bpb)} bars long` : 'still empty'}. The user sees the page "${here.page}".`]
  if (p.tracks.length) {
    const shown = p.tracks.slice(0, 30)
    lines.push(`Tracks: ${shown.map((t, i) => `${i + 1} "${t.name}" (${t.type}${t.muted ? ', muted' : ''}${t.locked ? ', locked' : ''}${t.clips.length ? '' : ', no clips'})`).join(', ')}${p.tracks.length > shown.length ? ` and ${p.tracks.length - shown.length} more` : ''}.`)
  }
  const t = p.tracks.find((x) => x.id === here.selectedTrackId) ?? p.tracks.find((x) => x.clips.some((c) => c.id === here.selectedClipId))
  if (t) {
    const c = t.clips.find((x) => x.id === here.selectedClipId)
    lines.push(`Selected track ("this track"): "${t.name}"${c ? `, selected clip "${c.name ?? ''}" at bars ${bar(c.startTime)}-${bar(c.startTime + c.duration - 0.001)}` : ''}.`)
  }
  lines.push(`Playhead ("here"): bar ${bar(here.beat)}.${p.loop?.enabled ? ` Loop: bars ${bar(p.loop.start)}-${bar(p.loop.end - 0.001)}.` : ''}`)
  return lines.join('\n')
}
