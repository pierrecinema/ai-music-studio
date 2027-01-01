import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AIMessage } from '../types'
import { AI_PROVIDERS, defaultModel, isAIProvider, isSetUp, providerInfo, type AIProvider } from '../lib/aiProviders'

// models Google has switched off: a stored one is replaced by the default
const OLD_GEMINI = /^gemini-(1(\.\d)?|2(\.\d)?|3(\.0)?)(-|$)/
export const DEFAULT_LOCAL_URL = 'http://127.0.0.1:1234/v1'    // LM Studio's server; KoboldCpp 5001, llama.cpp 8080

type PerProvider = Partial<Record<AIProvider, string>>

interface AIState {
  provider: AIProvider           // the one that answers now
  keys: PerProvider              // one key per service: all of them stay saved, the chat switches between them
  models: PerProvider            // the model chosen for each service
  localUrl: string               // an OpenAI-compatible server on this PC (LM Studio, KoboldCpp, llama.cpp)
  customUrl: string              // the address of "Other service"
  pcUsed: AIProvider[]           // services on this PC that were chosen once: they are offered in the switch
  messages: AIMessage[]
  isThinking: boolean

  setProvider: (p: AIProvider) => void
  setKey: (p: AIProvider, key: string) => void
  setModel: (p: AIProvider, model: string) => void
  setLocalUrl: (url: string) => void
  setCustomUrl: (url: string) => void
  setPcUsed: (p: AIProvider, on: boolean) => void
  addMessage: (msg: Omit<AIMessage, 'timestamp'>) => void
  /** takes the error at the end away before the question is asked once more */
  dropFailed: () => void
  clearMessages: () => void
  setThinking: (v: boolean) => void
}

/** The model of a service: the chosen one or the first of its list. */
export const modelFor = (s: Pick<AIState, 'models'>, p: AIProvider): string => s.models[p]?.trim() || defaultModel(p)

/** The key for the chosen service. Services on this PC need none. */
export const apiKeyFor = (s: Pick<AIState, 'provider' | 'keys'>): string =>
  providerInfo(s.provider).offer === 'pc' ? 'local' : (s.keys[s.provider] ?? '').trim()

export const baseUrlFor = (s: Pick<AIState, 'provider' | 'localUrl' | 'customUrl'>): string =>
  s.provider === 'custom' ? s.customUrl : s.localUrl

/** The services that can be switched to: all that are set up, and always the chosen one. */
export const readyProviders = (s: Pick<AIState, 'provider' | 'keys' | 'customUrl' | 'pcUsed'>): AIProvider[] =>
  AI_PROVIDERS.filter((p) => p.id === s.provider || isSetUp(p.id, s)).map((p) => p.id)

/** Before version 5 every service had its own two fields (claudeApiKey, claudeModel, ...). */
export function migrateAI(persisted: unknown, version: number): Partial<AIState> {
  const old = (persisted ?? {}) as Record<string, unknown>
  if (version >= 5) {                                       // Google answers for 3.5 Flash with 3.6 Flash: say so
    const models = { ...(old.models as PerProvider | undefined) }
    if (models.gemini === 'gemini-3.5-flash') models.gemini = 'gemini-3.6-flash'
    return { ...(old as Partial<AIState>), models }
  }
  const text = (k: string): string => (typeof old[k] === 'string' ? (old[k] as string) : '')
  const provider: AIProvider = isAIProvider(old.provider) ? old.provider : 'claude'
  const keys: PerProvider = {}, models: PerProvider = {}
  for (const p of ['claude', 'openai', 'grok', 'gemini', 'ollama', 'local'] as const) {
    if (text(`${p}ApiKey`)) keys[p] = text(`${p}ApiKey`)
    if (version >= 2 && text(`${p}Model`)) models[p] = text(`${p}Model`)
  }
  if (text('model')) models[provider] = text('model')       // version 1 had only this one, for the chosen service
  if (models.gemini && OLD_GEMINI.test(models.gemini)) delete models.gemini
  return {
    provider, keys, models, localUrl: text('localUrl') || DEFAULT_LOCAL_URL, customUrl: '',
    pcUsed: provider === 'ollama' || provider === 'local' ? [provider] : []
  }
}

export const useAIStore = create<AIState>()(
  persist(
    (set) => ({
      provider: 'claude',
      keys: {},
      models: {},
      localUrl: DEFAULT_LOCAL_URL,
      customUrl: '',
      pcUsed: [],
      messages: [],
      isThinking: false,

      setProvider: (provider) => set((s) => ({
        provider, pcUsed: providerInfo(provider).offer === 'pc' && !s.pcUsed.includes(provider) ? [...s.pcUsed, provider] : s.pcUsed
      })),
      // the first key that is entered makes its service the chosen one, when the chosen one has none
      setKey: (p, key) => set((s) => {
        const keys = { ...s.keys, [p]: key }
        return { keys, provider: key.trim() && !isSetUp(s.provider, { ...s, keys }) ? p : s.provider }
      }),
      setModel: (p, model) => set((s) => ({ models: { ...s.models, [p]: model } })),
      setLocalUrl: (localUrl) => set({ localUrl }),
      setCustomUrl: (customUrl) => set({ customUrl }),
      setPcUsed: (p, on) => set((s) => ({ pcUsed: on ? [...new Set([...s.pcUsed, p])] : s.pcUsed.filter((x) => x !== p) })),
      addMessage: (msg) =>
        set((s) => ({
          messages: [...s.messages, { ...msg, timestamp: Date.now() }]
        })),
      dropFailed: () => set((s) => (s.messages[s.messages.length - 1]?.failed ? { messages: s.messages.slice(0, -1) } : {})),
      clearMessages: () => set({ messages: [] }),
      setThinking: (isThinking) => set({ isThinking })
    }),
    {
      name: 'ams-ai',
      version: 6,
      migrate: (persisted, version) => migrateAI(persisted, version) as AIState,
      partialize: (s) => ({
        provider: s.provider, keys: s.keys, models: s.models, localUrl: s.localUrl, customUrl: s.customUrl, pcUsed: s.pcUsed
      })
    }
  )
)
