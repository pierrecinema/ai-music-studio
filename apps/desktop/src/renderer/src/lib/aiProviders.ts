// The AI services of the assistant, in the order Settings → AI shows them. The addresses the server talks to are in
// apps/server/services/ai_providers.py (a test checks that both lists have the same services).
// Limits and prices change often: the texts say what kind of offer it is, the link leads to the page that knows.

export type AIProvider = 'claude' | 'openai' | 'gemini' | 'grok' | 'groq' | 'openrouter' | 'nvidia' | 'cohere' | 'zai' | 'mistral' | 'cerebras' | 'deepseek' | 'custom' | 'ollama' | 'local'

/** free: a key costs nothing (with limits) · trial: starting credit, then paid · paid · pc: runs on this computer */
export type AIOffer = 'free' | 'trial' | 'paid' | 'pc'

export interface AIProviderInfo {
  id: AIProvider
  name: string
  short: string                  // in the switch of the chat
  offer: AIOffer
  keyUrl?: string                // the page where the user creates a key
  keyHint?: string               // how a key begins
  note?: string                  // one sentence in Settings (English, translated with tr)
  models: Array<{ id: string; label: string }>      // the first one is the default
  spare?: { model: string; name: string }           // the model with the most free requests: offered when another one is used up
}

export const AI_PROVIDERS: AIProviderInfo[] = [
  { id: 'gemini', name: 'Gemini (Google)', short: 'Gemini', offer: 'free', keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'AIza...',
    note: 'Every step the AI takes in the Studio counts as a request. Free of charge, Flash-Lite allows many a day, the larger Flash models only about 20.',
    spare: { model: 'gemini-3.5-flash-lite', name: 'Gemini Flash-Lite' },
    models: [{ id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (most free requests)' }, { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' }, { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash' }, { id: 'gemini-3.5-pro', label: 'Gemini 3.5 Pro' }] },
  { id: 'groq', name: 'Groq', short: 'Groq', offer: 'free', keyUrl: 'https://console.groq.com/keys', keyHint: 'gsk_...',
    note: 'Very fast answers. Free level with a small limit per minute: long orders in the Studio can pause for a moment.',
    models: [{ id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' }, { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' }] },
  { id: 'openrouter', name: 'OpenRouter', short: 'OpenRouter', offer: 'free', keyUrl: 'https://openrouter.ai/settings/keys', keyHint: 'sk-or-...',
    note: 'One key for hundreds of models. The free ones allow about 50 requests a day; every step the AI takes in the Studio counts.',
    models: [{ id: 'openrouter/free', label: 'A free model (automatic)' }] },
  { id: 'nvidia', name: 'NVIDIA', short: 'NVIDIA', offer: 'free', keyUrl: 'https://build.nvidia.com/settings/api-keys', keyHint: 'nvapi-...',
    note: 'Many open models, free for trying out. The account has to be confirmed with a phone number. Some models hang at times: Check tells you whether the chosen one answers.',
    models: [{ id: 'z-ai/glm-5.3-flash', label: 'GLM 5.3 Flash' }, { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' }] },
  { id: 'cohere', name: 'Cohere', short: 'Cohere', offer: 'free', keyUrl: 'https://dashboard.cohere.com/api-keys',
    note: 'The free trial key allows about 1,000 requests a month.',
    models: [{ id: 'command-a-plus-05-2026', label: 'Command A+' }] },
  { id: 'zai', name: 'Z.ai (GLM)', short: 'Z.ai', offer: 'free', keyUrl: 'https://z.ai/manage-apikey/apikey-list',
    note: 'GLM 4.7 Flash is free. All others cost money, GLM 5.3 Flash too.',
    models: [{ id: 'glm-4.7-flash', label: 'GLM 4.7 Flash (free)' }, { id: 'glm-5.4', label: 'GLM 5.4' }] },
  { id: 'cerebras', name: 'Cerebras', short: 'Cerebras', offer: 'trial', keyUrl: 'https://cloud.cerebras.ai', keyHint: 'csk-...',
    note: 'Very fast. A small starting credit after adding a payment method, then paid.',
    models: [{ id: 'gpt-oss-120b', label: 'GPT-OSS 120B' }, { id: 'qwen-3.8-27b', label: 'Qwen 3.8 27B' }] },
  { id: 'mistral', name: 'Mistral', short: 'Mistral', offer: 'trial', keyUrl: 'https://console.mistral.ai/api-keys',
    note: 'From Europe. Whether a new account can be used for free here depends on its plan: Mistral has changed this several times.',
    models: [{ id: 'mistral-medium-latest', label: 'Mistral Medium' }, { id: 'mistral-small-latest', label: 'Mistral Small' }, { id: 'mistral-large-latest', label: 'Mistral Large' }] },
  { id: 'deepseek', name: 'DeepSeek', short: 'DeepSeek', offer: 'paid', keyUrl: 'https://platform.deepseek.com/api_keys', keyHint: 'sk-...',
    note: 'Very cheap, not free: you load a small credit first.',
    models: [{ id: 'deepseek-flash', label: 'DeepSeek Flash' }, { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro' }] },
  { id: 'claude', name: 'Claude (Anthropic)', short: 'Claude', offer: 'paid', keyUrl: 'https://platform.claude.com/settings/keys', keyHint: 'sk-ant-...',
    models: [
      { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5' }, { id: 'claude-opus-5-5', label: 'Opus 5.5' }, { id: 'claude-fable-5-1', label: 'Fable 5.1' },
      { id: 'claude-haiku-5-5', label: 'Haiku 5.5' }, { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' }, { id: 'claude-opus-4-5', label: 'Opus 4.5' },
      { id: 'claude-sonnet-4-5', label: 'Sonnet 4.5' }, { id: 'claude-haiku-4-5', label: 'Haiku 4.5' }
    ] },
  { id: 'openai', name: 'ChatGPT (OpenAI)', short: 'GPT', offer: 'paid', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-...',
    models: [
      { id: 'gpt-4o', label: 'GPT-4o' }, { id: 'gpt-4o-mini', label: 'GPT-4o mini' }, { id: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
      { id: 'o1', label: 'o1' }, { id: 'o1-mini', label: 'o1-mini' }
    ] },
  { id: 'grok', name: 'Grok (xAI)', short: 'Grok', offer: 'paid', keyUrl: 'https://console.x.ai', keyHint: 'xai-...',
    models: [{ id: 'grok-4.1-fast', label: 'Grok 4.1 Fast' }, { id: 'grok-4.3', label: 'Grok 4.3' }] },
  { id: 'custom', name: 'Other service', short: 'Other', offer: 'paid',
    note: 'Any other service that works like OpenAI\'s: enter its address, your key and the model.',
    models: [] },
  { id: 'ollama', name: 'Ollama (free, on this PC)', short: 'Ollama (local)', offer: 'pc',
    models: [      // any model pulled with "ollama pull <name>"
      { id: 'llama3.2', label: 'Llama 3.2 (3B, small and quick)' }, { id: 'qwen2.5', label: 'Qwen 2.5 (7B)' }, { id: 'gemma3', label: 'Gemma 3' }, { id: 'mistral', label: 'Mistral (7B)' }
    ] },
  { id: 'local', name: 'Local server (LM Studio, KoboldCpp)', short: 'Local server', offer: 'pc', models: [] }
]

export const providerInfo = (id: AIProvider): AIProviderInfo => AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[0]
export const isAIProvider = (id: unknown): id is AIProvider => AI_PROVIDERS.some((p) => p.id === id)
export const defaultModel = (id: AIProvider): string => providerInfo(id).models[0]?.id ?? (id === 'local' ? 'local-model' : '')

/** Can this service be used right now? Services on this PC need no key, but have to be chosen once. */
export function isSetUp(id: AIProvider, s: { keys: Partial<Record<AIProvider, string>>; customUrl: string; pcUsed: AIProvider[] }): boolean {
  if (providerInfo(id).offer === 'pc') return s.pcUsed.includes(id)
  return !!s.keys[id]?.trim() && (id !== 'custom' || /^https?:\/\/\S+/.test(s.customUrl))
}
