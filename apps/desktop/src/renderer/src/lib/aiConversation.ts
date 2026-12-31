// The conversation as an AI service gets it.
import type { AIMessage } from '../types'

type Turn = { role: 'user' | 'assistant'; content: string }

/** the choices the AI offered belong to its question */
const forService = (m: Pick<AIMessage, 'role' | 'content' | 'choices'>): Turn =>
  ({ role: m.role, content: m.choices?.length ? `${m.content}\n(${m.choices.join(' / ')})` : m.content })

/** All messages without the errors, and without two in a row from the same side: some services refuse that. */
export function conversation(messages: Array<Pick<AIMessage, 'role' | 'content' | 'choices' | 'failed'>>): Turn[] {
  const out: Turn[] = []
  for (const m of messages) {
    if (m.failed) continue
    const x = forService(m), last = out[out.length - 1]
    if (last?.role === x.role) last.content += `\n\n${x.content}`; else out.push(x)
  }
  return out
}

/** What was already done since the last real answer before the service failed, so that it is not done twice. */
export function doneBefore(messages: Array<Pick<AIMessage, 'role' | 'failed' | 'steps'>>): string {
  const done: string[] = []
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role === 'assistant' && !m.failed) break
    if (m.failed) done.unshift(...(m.steps ?? []).map((s) => `${s.kind}: ${s.what}`))
  }
  return done.length ? `\nThe last try for this request broke off. Already done: ${done.join('; ')}. Look at the project first and do only what is still missing.` : ''
}
