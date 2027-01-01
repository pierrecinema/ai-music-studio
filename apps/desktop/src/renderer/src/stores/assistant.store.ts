// The AI assistant at work: sending a question, what it is doing, asking back, stopping, taking its work back.
// The panel at the side and the window in the Studio show the same conversation, so it lives here.
import { create } from 'zustand'
import { nanoid } from 'nanoid'
import { api } from '../lib/api'
import { projectContext } from '../lib/aiContext'
import { conversation, doneBefore } from '../lib/aiConversation'
import { chatError, serverText, STOPPED } from '../lib/aiErrors'
import { onStep, type AIStep } from '../lib/aiSteps'
import { tr } from '../i18n/tr'
import { providerInfo, type AIProvider } from '../lib/aiProviders'
import { goTo } from '../shortcuts/history'
import { apiKeyFor, baseUrlFor, modelFor, useAIStore } from './ai.store'
import { useAudioStore } from './audio.store'
import { useMusicJob } from './musicJob.store'
import { useProjectStore } from './project.store'
import { useUIStore } from './ui.store'
import type { AIMessage, Project } from '../types'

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
  /** the last question once more after an error, to the same AI or to another one */
  retry: (ai?: AIProvider, model?: string) => void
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
    ai.addMessage({ role: 'user', content: text })
    ask()
    return true
  },
  retry: (to, model) => {
    const { messages, isThinking, setProvider, setModel, dropFailed } = useAIStore.getState()
    const last = messages[messages.length - 1]
    if (isThinking || !last?.failed) return
    if (to) setProvider(to)
    if (to && model) setModel(to, model)
    if (!apiKeyFor(useAIStore.getState())) { set({ noKey: true }); return }
    if (!last.steps?.length) dropFailed()              // with changes in the project it stays, they are listed there
    ask()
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

/** Sends the conversation as it stands to the chosen AI and adds its answer. */
function ask(): void {
  const get = useAssistant.getState, set = useAssistant.setState
  const ai = useAIStore.getState()
  const messages = conversation(ai.messages), done = doneBefore(ai.messages)
  const me = { id: nanoid(), stop: new AbortController() }
  const st = useProjectStore.getState()
  const before = st.project
  running = me
  set({ noKey: false, steps: [], before: null, after: null, working: { ai: providerInfo(ai.provider).short, since: Date.now() } })
  ai.setThinking(true)
  const off = onStep((s) => set({ steps: [...get().steps, s] }))
  void (async () => {
    let answer: Omit<AIMessage, 'timestamp'>
    try {
      let musicEngine = ''
      try { musicEngine = localStorage.getItem('ams-last-engine') ?? '' } catch { /* no storage */ }
      const r = await api.ai.chat({
        provider: ai.provider, apiKey: apiKeyFor(ai), model: modelFor(ai, ai.provider), messages, baseUrl: baseUrlFor(ai), musicEngine, id: me.id,
        systemContext: projectContext(before, { selectedTrackId: st.selectedTrackId, selectedClipId: st.selectedClipId, beat: useAudioStore.getState().currentBeat, page: useUIStore.getState().activeView }) + done
      }, me.stop.signal)
      answer = { role: 'assistant', content: serverText(r.reply || '…'), choices: r.choices?.length ? r.choices : undefined }
      // a song the AI started: its progress shows here and in the status bar, like one from Create music
      const job = r.jobs[r.jobs.length - 1]
      if (job) { set({ jobId: job }); useMusicJob.getState().track(job) }
    } catch (err) {
      answer = me.stop.signal.aborted ? { role: 'assistant', content: tr(STOPPED) } : { role: 'assistant', content: chatError(err), failed: true }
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
}
