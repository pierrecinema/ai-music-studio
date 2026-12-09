import { create } from 'zustand'
import { api, type MusicJob, type MusicResult } from '../lib/api'

// The running music job lives here, not inside the Create screen, so it keeps going and stays
// visible when the user opens another view and comes back.
interface MusicJobState {
  job: MusicJob | null
  error: string | null
  handled: string[]                       // finished jobs whose tracks were already put on the timeline
  setJob: (j: MusicJob | null) => void
  markHandled: (id: string) => void
  track: (jobId: string) => void
  startSweep: (bodies: Array<{ body: Record<string, unknown>; label: string }>) => Promise<void>
  cancel: () => Promise<void>
}

let timer: number | null = null
let watching = false

/** shows music jobs that an AI agent (MCP) or the AI Chat started: they appear in the status bar and on Create music */
export function watchExternalJobs(): void {
  if (watching) return
  watching = true
  window.setInterval(async () => {
    const st = useMusicJob.getState()
    if (st.job && (st.job.status === 'queued' || st.job.status === 'running')) return
    try {
      const { jobs } = await api.music.activeJobs()
      const j = jobs[0]
      if (j && j.id !== st.job?.id) { st.markHandled(j.id); st.setJob({ id: j.id, status: j.status as 'queued', warnings: [], results: [] }); st.track(j.id) }
    } catch { /* backend not running */ }
  }, 4000)
}

export const useMusicJob = create<MusicJobState>((set, get) => ({
  job: null,
  error: null,
  handled: [],
  setJob: (job) => set({ job, error: null }),
  markHandled: (id) => set((s) => ({ handled: [...s.handled, id] })),
  track: (jobId) => {
    if (timer) clearInterval(timer)
    let misses = 0
    timer = window.setInterval(async () => {
      try {
        const j = await api.music.job(jobId)
        misses = 0
        set({ job: j })
        if (j.status === 'done' || j.status === 'error' || j.status === 'cancelled') {
          if (timer) clearInterval(timer)
          timer = null
        }
      } catch (e) {
        // a busy backend may miss a poll: only give up after a minute of silence
        if (++misses > 40) {
          if (timer) clearInterval(timer)
          timer = null
          set({ error: String((e as Error).message) })
        }
      }
    }, 1500)
  },
  // One job after the other (one per LoRA): the shown job collects all finished takes, the status stays "running" in between
  startSweep: async (bodies) => {
    if (timer) clearInterval(timer)
    timer = null
    let acc: MusicResult[] = []
    const warnings: string[] = []
    const per = (b: Record<string, unknown>): number => ((b.songs as number) || 1) * ((b.queue as number) || 1)
    const totalAll = bodies.reduce((n, b) => n + per(b.body), 0)
    let last: MusicJob | null = null
    const failed: string[] = []
    for (let i = 0; i < bodies.length; i++) {
      const { jobId } = await api.music.generate(bodies[i].body)
      set({ job: { id: jobId, status: 'queued', warnings, results: acc, progress: { done: acc.length, total: totalAll } }, error: null })
      let j: MusicJob | null = null
      let misses = 0
      for (;;) {
        await new Promise((r) => window.setTimeout(r, 1500))
        try { j = await api.music.job(jobId); misses = 0 } catch { if (++misses > 40) { set({ error: 'The backend does not answer.' }); return } continue }
        const finished = j.status === 'done' || j.status === 'error' || j.status === 'cancelled'
        const lastOne = i === bodies.length - 1
        set({ job: { ...j, status: finished && (j.status === 'done' || j.status === 'error') && !lastOne ? 'running' : j.status, warnings: [...warnings, ...j.warnings],
          results: [...acc, ...j.results], progress: { done: acc.length + (j.progress?.done ?? 0), total: totalAll },
          stage_text: `${bodies[i].label} (${i + 1}/${bodies.length}): ${j.stage_text ?? ''}` } })
        if (finished) break
      }
      acc = [...acc, ...j!.results]
      warnings.push(...j!.warnings.filter((w) => !warnings.includes(w)))
      last = j
      if (j!.status === 'cancelled') return
      if (j!.status === 'error') {
        // one LoRA failed (for example the graphics card lost its driver): say so, give the card a moment and go on with the next LoRA
        failed.push(bodies[i].label)
        warnings.push(`${bodies[i].label}: ${j!.error ?? 'failed'}`)
        if (i === bodies.length - 1 && acc.length === 0) { set({ job: { ...j!, warnings, results: acc } }); return }
        await new Promise((r) => window.setTimeout(r, 8000))
      }
    }
    if (last) set({ job: { ...last, status: acc.length > 0 || !failed.length ? 'done' : 'error', results: acc, warnings, progress: { done: acc.length, total: totalAll } } })
  },
  // Cancel button: the backend stops at the next step; finished songs stay in the library
  cancel: async () => {
    const j = get().job
    if (!j || !isBusy(j)) return
    set({ job: { ...j, cancel: true, stage_text: 'Cancelling: stops at the next step' } })
    try {
      const r = await api.music.cancel(j.id)
      if (r.status === 'cancelled') set({ job: await api.music.job(j.id) })
    } catch (e) {
      set({ error: String((e as Error).message) })
    }
    // A model that does not stop in time makes the backend restart itself (about 10 s): do not wait for it
    window.setTimeout(() => {
      const cur = get().job
      if (cur && cur.id === j.id && isBusy(cur)) {
        if (timer) clearInterval(timer)
        timer = null
        set({ job: { ...cur, status: 'cancelled', stage_text: 'Cancelled (the AI engine was restarted to stop at once)' } })
      }
    }, 12000)
  },
}))

export const isBusy = (j: MusicJob | null): boolean => j?.status === 'queued' || j?.status === 'running'
