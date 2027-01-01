import type { StemModel } from '../stores/stemSplit.store'

// Which stems a model of the Stem Splitter can make. Only "6 Stems" knows guitar and piano: with any other model they could be ticked, and were
// then simply missing in the result (a user wondered about 4 tracks, 1.1.2027).
const FOUR = ['vocals', 'drums', 'bass', 'other']
const SIX_ONLY = ['piano', 'guitar']

/** The ticked stems after choosing a model: only what it can make */
export function stemsFor(model: StemModel, stems: string[]): string[] {
  if (model === 'htdemucs_6s') return ['vocals', 'drums', 'bass', 'piano', 'guitar', 'other']
  if (model === 'mdx_vocals') return ['vocals', 'instrumental']
  if (model === 'mdx_4stems' || stems.includes('instrumental')) return [...FOUR]
  const left = stems.filter((s) => FOUR.includes(s))
  return left.length ? left : [...FOUR]
}

/** A stem ticked or unticked: guitar and piano choose the model that can make them */
export function withStem(model: StemModel, stems: string[], stem: string): { model: StemModel; stems: string[] } {
  if (stems.includes(stem)) return { model, stems: stems.filter((s) => s !== stem) }
  return { model: SIX_ONLY.includes(stem) ? 'htdemucs_6s' : model, stems: [...stems, stem] }
}
