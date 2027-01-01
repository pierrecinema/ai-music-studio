// A music model with a compact program of its own (acemusic.cpp, yue2.cpp): the program is built by a workflow of this project and attached to
// a pre-release, the model files come from Hugging Face. Windows only for now. Used by flashcpp.ts and yuecpp.ts
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import { enginesRoot, modelsDir } from './settings'
import { isWindows } from './platform'
import { fetchFile, unzip } from './acecpp'

export interface CppModel {
  name: string                                   // as the user knows it
  program: string                                // acemusic.cpp: for the log
  folder: string                                 // in the engines folder and in the models folder
  exe: string
  build: string                                  // the number in build.txt of the program
  programUrl: string
  files: { name: string; bytes: number }[]
  fileUrl: (name: string) => string
  gb: number
  notice?: string                                // the licence of the model, kept next to its files
  done: string                                   // what the log says at the end
}

export interface CppEngine {
  dir: () => string
  models: () => string
  has: () => boolean
  /** at the start of the app: the program of an earlier app version is replaced by itself (the models stay) */
  update: () => Promise<void>
  install: (freeGb: number | null, log: (l: string) => void) => Promise<{ ok: boolean; error?: string }>
}

export function cppEngine(m: CppModel): CppEngine {
  const dir = (): string => join(enginesRoot(), m.folder)
  const models = (): string => join(modelsDir(), m.folder)
  const exe = (at: string): string => join(at, isWindows() ? `${m.exe}.exe` : m.exe)
  const complete = (f: { name: string; bytes: number }): boolean => {
    const path = join(models(), f.name)
    return existsSync(path) && statSync(path).size === f.bytes
  }
  const programIsCurrent = (): boolean => {
    try { return existsSync(exe(dir())) && readFileSync(join(dir(), 'build.txt'), 'utf-8').trim() === m.build } catch { return false }
  }

  /** unpacked next to the old one and then put in its place, so that a half unpacked one is never started */
  async function fetchProgram(log: (l: string) => void): Promise<void> {
    const fresh = dir() + '-new'
    const zip = join(app.getPath('temp'), `ams-${m.folder}-${Date.now()}.zip`)
    try {
      await fetchFile(m.programUrl, zip, log)
      rmSync(fresh, { recursive: true, force: true }); mkdirSync(fresh, { recursive: true })
      await unzip(zip, fresh)
      if (!existsSync(exe(fresh))) throw new Error('the program is not complete')
      rmSync(dir(), { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
      renameSync(fresh, dir())
    } finally { rmSync(zip, { force: true }); rmSync(zip + '.part', { force: true }); rmSync(fresh, { recursive: true, force: true }) }
  }

  return {
    dir,
    models,
    has: () => existsSync(exe(dir())) && m.files.every(complete),
    async update() {
      try {
        if (!isWindows() || !existsSync(exe(dir())) || programIsCurrent()) return
        await fetchProgram((l) => console.log(`[${m.program}] ${l}`))
      } catch (e) { console.error(`[${m.program}] the program could not be updated:`, e) }
    },
    async install(freeGb, log) {
      if (!isWindows()) return { ok: false, error: `${m.name} is available for Windows only so far.` }
      try {
        const missing = m.files.filter((f) => !complete(f))
        const need = missing.reduce((n, f) => n + f.bytes, 0) / 1e9
        if (freeGb !== null && freeGb < need + 1) return { ok: false, error: `${m.name} needs ${m.gb} GB, only ${Math.round(freeGb)} GB are free.` }
        if (!programIsCurrent()) { log(`The program (${m.program})`); await fetchProgram(log) }
        mkdirSync(models(), { recursive: true })
        for (const f of missing) {
          const path = join(models(), f.name)
          if (existsSync(path)) rmSync(path, { force: true })          // not the right size: an older or a broken file
          await fetchFile(m.fileUrl(f.name), path, log, f.bytes)
        }
        if (m.notice) writeFileSync(join(models(), 'LICENCE.txt'), m.notice)
        log(m.done)
        return { ok: true }
      } catch (e) {
        return { ok: false, error: `${m.name} could not be installed (${(e as Error).message}). Press Install again: what is there already is kept.` }
      }
    }
  }
}
