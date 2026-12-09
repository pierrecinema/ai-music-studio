import { useCallback } from 'react'
import { create } from 'zustand'
import type { StemResult } from '../types'

// The state of the Stem Splitter lives here, not inside the screen: when the user opens another menu while a split is
// running and comes back, the progress, the result and the chosen file are still there (the polling loop of the split
// keeps running, its setters write into this store).
export type StemModel = 'htdemucs' | 'htdemucs_ft' | 'mdx_extra' | 'htdemucs_6s' | 'mdx_vocals' | 'mdx_4stems'

export interface StemSplitState {
  file: string | null
  fileName: string
  isProcessing: boolean
  progress: number
  stage: string
  elapsed: number
  jobId: string | null
  result: StemResult | null
  model: StemModel
  stems: string[]
  leadBacking: boolean
  error: string | null
  title: string
  tags: string
}

export const useStemSplit = create<StemSplitState>()(() => ({
  file: null, fileName: '', isProcessing: false, progress: 0, stage: '', elapsed: 0, jobId: null, result: null,
  model: 'htdemucs_ft', stems: ['vocals', 'drums', 'bass', 'other'], leadBacking: false, error: null, title: '', tags: ''
}))

/** like useState, but kept in the store */
export function useSplitState<K extends keyof StemSplitState>(key: K): [StemSplitState[K], (v: StemSplitState[K] | ((p: StemSplitState[K]) => StemSplitState[K])) => void] {
  const value = useStemSplit((s) => s[key])
  const set = useCallback((v: StemSplitState[K] | ((p: StemSplitState[K]) => StemSplitState[K])) => {
    useStemSplit.setState((s) => ({ [key]: typeof v === 'function' ? (v as (p: StemSplitState[K]) => StemSplitState[K])(s[key]) : v }) as Partial<StemSplitState>)
  }, [key])
  return [value, set]
}
