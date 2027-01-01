// Knobs of MIDI devices send well over a hundred values a second. Only the newest one counts: older ones that could not be used in
// time are left out, never queued up (owner, 1.1.2027: the volume followed the knob seconds later).

/** every id runs once per picture, with what was given last. `next` asks for the next picture */
export function oncePerPicture(next: (go: () => void) => void): (id: string, run: () => void) => void {
  const waiting = new Map<string, () => void>()
  let asked = false
  return (id, run) => {
    waiting.set(id, run)
    if (asked) return
    asked = true
    next(() => { asked = false; const all = [...waiting.values()]; waiting.clear(); for (const f of all) f() })
  }
}

/** sends a value and waits for the answer; of those that come meanwhile only the newest is sent, and the last one always arrives */
export function newestOnly(): (id: string, v: number, send: (v: number) => Promise<unknown>) => Promise<void> {
  const busy = new Map<string, { next: number | null }>()
  return async (id, v, send) => {
    const now = busy.get(id)
    if (now) { now.next = v; return }
    const mine: { next: number | null } = { next: v }
    busy.set(id, mine)
    try {
      while (mine.next !== null) { const value = mine.next; mine.next = null; await send(value) }
    } catch { /* plugin not loaded */ } finally { busy.delete(id) }
  }
}
