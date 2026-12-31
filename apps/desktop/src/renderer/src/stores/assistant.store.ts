// The AI assistant at work: sending a question, what it is doing, asking back, stopping, taking its work back.
// The panel at the side and the window in the Studio show the same conversation, so it lives here.
import { create } from 'zustand'
import { nanoid } from 'nanoid'
import { api } from '../lib/api'
import { projectContext } from '../lib/aiContext'
import { onStep, type AIStep } from '../lib/aiSteps'
import { tr } from '../i18n/tr'
import { providerInfo } from '../lib/aiProviders'
import { goTo } from '../shortcuts/history'
import { apiKeyFor, baseUrlFor, modelFor, useAIStore } from './ai.store'
import { useAudioStore } from './audio.store'
import { useMusicJob } from './musicJob.store'
import { useProjectStore } from './project.store'
import { useUIStore } from './ui.store'
import type { AIMessage, Project } from '../types'

// sentences of the server that are translated here; the service's own words behind them stay as they are
const KNOWN = ['The limit of this AI service is reached for now. Wait a minute or switch to another AI.',
  'Stopped. What was done so far stays in the project.', 'That was a long piece of work. If something is still missing, write that it should go on.',
  'This AI did not answer in time. Its server may be overloaded: try again later, or choose another model or another AI.']
const known = (text: string): string => { const k = KNOWN.find((x) => text.includes(x)); return k ? text.slice(text.indexOf(k)).replace(k, tr(k)) : text }
export function chatError(err: unknown): string {
  const text = (err instanceof Error ? err.message : String(err ?? '')).trim()
  if (KNOWN.some((k) => text.includes(k))) return known(text)
  return `${tr('Error')}: ${text || 'Unknown error'}`
}

/** the conversation as the service gets it: the choices the AI offered belong to its question */
export const forService = (m: Pick<AIMessage, 'role' | 'content' | 'choices'>): { role: 'user' | 'assistant'; content: string } =>
  ({ role: m.role, content: m.choices?.length ? `${m.content}\n(${m.choices.join(' / ')})` : m.content })

interface Assistant {
  noKey: boolean                         // the chosen AI has no key: the conversation says where to enter one
  jobId: string | null                   // the song the AI started
  steps: AIStep[]                        // what it did for the question it is working on
  before: Project | null                 // the project before the last answer, and after it
  after: Project | null
  working: { ai: string; since: number } | null      // who is at work, and since when
  next: string | null                    // written while the AI was working: goes out as soon as it is done
  setNoKey: (on: boolean) => void
  /** false: nothing was sent (no text or no key). While the AI is working the text waits as `next`. */
  send: (text: string) => boolean
  setNext: (text: string | null) => void
  stop: () => void
  /** the project as it was before the last answer, or with it again */
  takeBack: () => void
  clear: () => void
}

let running: { id: string; stop: AbortController } | null = null

export const useAssistant = create<Assistant>()((set, get) => ({
  noKey: false, jobId: null, steps: [], before: null, after: null, working: null, next: null,
  setNoKey: (noKey) => set({ noKey }),
  setNext: (next) => set({ next }),
  send: (raw) => {
    const text = raw.trim()
    const ai = useAIStore.getState()
    if (!text) return false
    if (ai.isThinking) { const had = get().next; set({ next: had ? `${had}\n${text}` : text }); return true }
    if (!apiKeyFor(ai)) { set({ noKey: true }); return false }
    const messages = [...ai.messages.map(forService), { role: 'user' as const, content: text }]
    const me = { id: nanoid(), stop: new AbortController() }
    const st = useProjectStore.getState()
    const before = st.project
    running = me
    set({ noKey: false, steps: [], before: null, after: null, working: { ai: providerInfo(ai.provider).short, since: Date.now() } })
    ai.addMessage({ role: 'user', content: text })
    ai.setThinking(true)
    const off = onStep((s) => set({ steps: [...get().steps, s] }))
    void (async () => {
      let answer: Omit<AIMessage, 'timestamp'>
      try {
        let musicEngine = ''
        try { musicEngine = localStorage.getItem('ams-last-engine') ?? '' } catch { /* no storage */ }
        const r = await api.ai.chat({
          provider: ai.provider, apiKey: apiKeyFor(ai), model: modelFor(ai, ai.provider), messages, baseUrl: baseUrlFor(ai), musicEngine, id: me.id,
          systemContext: projectContext(before, { selectedTrackId: st.selectedTrackId, selectedClipId: st.selectedClipId, beat: useAudioStore.getState().currentBeat, page: useUIStore.getState().activeView })
        }, me.stop.signal)
        answer = { role: 'assistant', content: known(r.reply || '…'), choices: r.choices?.length ? r.choices : undefined }
        // a song the AI started: its progress shows here and in the status bar, like one from Create music
        const job = r.jobs[r.jobs.length - 1]
        if (job) { set({ jobId: job }); useMusicJob.getState().track(job) }
      } catch (err) {
        answer = { role: 'assistant', content: me.stop.signal.aborted ? tr(KNOWN[1]) : chatError(err) }
      }
      off()
      if (running === me) running = null
      const after = useProjectStore.getState().project
      const steps = get().steps.filter((s) => s.ok && s.what)
      useAIStore.getState().addMessage({ ...answer, steps: steps.length ? steps : undefined })
      useAIStore.getState().setThinking(false)
      const changed = after !== before && after.id === before.id        // another project was opened: nothing to take back
      const next = get().next
      set({ steps: [], before: changed ? before : null, after: changed ? after : null, working: null, next: null })
      if (next && !get().send(next)) set({ next: null })
    })()
    return true
  },
  stop: () => {
    if (!running) return
    void api.ai.stop(running.id).catch(() => undefined)       // no more tools for this question
    running.stop.abort()
  },
  takeBack: () => {
    const { before, after } = get()
    const now = useProjectStore.getState().project
    if (before && after) goTo(now === before ? after : before)
  },
  clear: () => { useAIStore.getState().clearMessages(); set({ before: null, after: null, jobId: null, noKey: false, next: null }) },
}))
