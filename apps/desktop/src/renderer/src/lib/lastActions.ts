// What the app last asked the AI backend to do, for a problem report: which page, which engine, and whether it failed.
// Only the kind of action is kept, never what the user typed: no prompts, lyrics, names, file names or ids.
const KEY = 'ams-last-actions'
const MAX = 8
const FIELDS = ['engine', 'model', 'mode', 'steps', 'duration']

export interface Action { at: string; what: string; times: number; failed?: string }

/** "POST /myvoice/my-anna/rename" -> "POST /myvoice/…/rename": what stands between is an id and may hold a name */
export function actionName(method: string, path: string, body?: unknown): string {
  const seg = path.split('?')[0].split('/').filter(Boolean)
  const ids = method === 'POST' ? seg.length > 2 : seg.length > 1
  const end = method === 'POST' && seg.length > 1 ? seg[seg.length - 1] : ''
  const where = ids ? `/${seg[0]}/…${/^[a-z-]+$/.test(end) ? `/${end}` : ''}` : `/${seg.join('/')}`
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const more = FIELDS.filter((k) => typeof b[k] === 'number' || (typeof b[k] === 'string' && /^[a-z0-9._-]{1,30}$/i.test(b[k] as string)))
    .map((k) => `${k}=${b[k]}`)
  return [`${method} ${where}`, ...more].join(' ')
}

export function lastActions(): Action[] {
  try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l : [] } catch { return [] }
}

const keep = (l: Action[]): void => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(-MAX))) } catch { /* only for reports */ } }

/** returns a function that marks this action as failed */
export function noteAction(method: string, path: string, body?: unknown): (status: string) => void {
  const what = actionName(method, path, body)
  const at = new Date().toISOString()
  const l = lastActions()
  const last = l[l.length - 1]
  if (last && last.what === what && !last.failed) { last.at = at; last.times++ } else l.push({ at, what, times: 1 })
  keep(l)
  return (status) => {
    const now = lastActions()
    const a = [...now].reverse().find((x) => x.what === what)
    if (a) { a.failed = status; keep(now) }
  }
}

export const actionsText = (l: Action[]): string =>
  l.map((a) => `[${a.at}] ${a.what}${a.times > 1 ? ` (${a.times} times)` : ''}${a.failed ? `, failed: ${a.failed}` : ''}`).join('\n') || '(none)'
