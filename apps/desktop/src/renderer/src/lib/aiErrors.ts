// Sentences of the server (apps/server/api/routes/ai_chat.py) in the language of the app. The service's own words
// behind them stay as they are. A test checks that every sentence of the server is in this list.
import { tr } from '../i18n/tr'

export const STOPPED = 'Stopped. What was done so far stays in the project.'
const DAY_LIMIT = 'The daily limit of this AI is reached. Go on with another model or another AI.'
const KNOWN = [STOPPED, DAY_LIMIT,
  'The limit of this AI service is reached for now. Wait a minute or switch to another AI.',
  'This AI or this model is not free with your key. Choose another model or another AI, or load credit there.',
  'That was a long piece of work. If something is still missing, write that it should go on.',
  'This AI did not answer in time. Its server may be overloaded: try again later, or choose another model or another AI.',
  'The server of this AI is overloaded right now. The app has already tried several times. Try again in a moment or go on with another AI.',
  'This AI sent an empty answer. Try again or go on with another AI.',
  'The AI is finished, but wrote nothing about it. Look at what has changed in the project.',
  'Available again in:']

export function serverText(text: string): string {
  const first = KNOWN.find((x) => text.includes(x))
  return first ? KNOWN.reduce((t, x) => t.replace(x, tr(x)), text.slice(text.indexOf(first))) : text
}

/** asking the same model again does not help today */
export const isDayLimit = (shown: string): boolean => shown.includes(tr(DAY_LIMIT))

export function chatError(err: unknown): string {
  const text = (err instanceof Error ? err.message : String(err ?? '')).trim()
  return KNOWN.some((x) => text.includes(x)) ? serverText(text) : `${tr('Error')}: ${text || 'Unknown error'}`
}
