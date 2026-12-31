// What the AI assistant is doing right now, in words: every command that comes through the bridge (lib/appBridge.ts)
// is one step. The assistant shows them while it works and under its answer.

export interface AIStep { kind: string; what: string; ok: boolean }

const KINDS: Array<[RegExp, string]> = [
  [/^(mix_report)$/, 'Measuring the mix'],
  [/^(get_|list_|export_status|audio_to_midi_status|plugin_params|sound_packs)/, 'Looking at the project'],
  [/^(add_track|add_midi_track|duplicate_track|group_tracks)$/, 'New track'],
  [/^(band_part|generate_song)$/, 'Playing a part'],
  [/(note|chords|pattern)/, 'Writing notes'],
  [/^(set_instrument|add_midi_effect)$/, 'Instrument'],
  [/automation/, 'Automation'],
  [/(effect|plugin)/, 'Effect'],
  [/^(set_track|add_return|set_return|remove_return|set_send|mix_apply)$/, 'Mix'],
  [/^(arrange|edit_clip|remove_clip|split_clip|duplicate_clip|add_marker|remove_marker|move_track|remove_track|ungroup)$/, 'Arrangement'],
  [/^(set_bpm|set_project|set_loop)$/, 'Tempo and settings'],
]
export const stepKind = (name: string): string => KINDS.find(([re]) => re.test(name))?.[1] ?? 'Working in the app'

export function describeStep(name: string, args: Record<string, unknown>, result: unknown, ok: boolean): AIStep {
  const r = (result ?? {}) as Record<string, unknown>
  const pick = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v) : '')
  return { kind: stepKind(name), what: stepKind(name) === 'Looking at the project' ? '' : pick(r.track) || pick(r.name) || pick(args.name) || pick(args.track) || pick(args.bpm), ok }
}

type Listener = (s: AIStep) => void
const listeners = new Set<Listener>()
export const onStep = (f: Listener): (() => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export function noteStep(name: string, args: Record<string, unknown>, result: unknown, ok: boolean): void {
  const s = describeStep(name, args, result, ok)
  listeners.forEach((f) => f(s))
}
