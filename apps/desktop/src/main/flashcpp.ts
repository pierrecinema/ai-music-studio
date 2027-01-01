// ACE Music v1 Flash (Settings → AI Engines), run by acemusic.cpp on graphics cards of any make: the program of this project's workflow
// acemusic-cpp.yml and three model files from Hugging Face. Windows only for now. Server part: services/acemusic_cpp.py
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import { enginesRoot, modelsDir } from './settings'
import { isWindows } from './platform'
import { fetchFile, unzip } from './acecpp'
import { FLASH_BUILD, FLASH_GB, FLASH_MODELS, FLASH_PROGRAM_URL, flashModelUrl } from './flashcpp-files'

export const flashDir = (): string => join(enginesRoot(), 'acemusic-cpp')
export const flashModels = (): string => join(modelsDir(), 'acemusic-cpp')
const exe = (dir: string): string => join(dir, isWindows() ? 'am-server.exe' : 'am-server')
const complete = (f: { name: string; bytes: number }): boolean => {
  const path = join(flashModels(), f.name)
  return existsSync(path) && statSync(path).size === f.bytes
}

export const hasFlash = (): boolean => existsSync(exe(flashDir())) && FLASH_MODELS.every(complete)

const programIsCurrent = (): boolean => {
  try { return existsSync(exe(flashDir())) && readFileSync(join(flashDir(), 'build.txt'), 'utf-8').trim() === FLASH_BUILD } catch { return false }
}

/** unpacked next to the old one and then put in its place, so that a half unpacked one is never started */
async function fetchProgram(log: (l: string) => void): Promise<void> {
  const dir = flashDir(), fresh = dir + '-new'
  const zip = join(app.getPath('temp'), `ams-acemusic-${Date.now()}.zip`)
  try {
    await fetchFile(FLASH_PROGRAM_URL, zip, log)
    rmSync(fresh, { recursive: true, force: true }); mkdirSync(fresh, { recursive: true })
    await unzip(zip, fresh)
    if (!existsSync(exe(fresh))) throw new Error('the program is not complete')
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
    renameSync(fresh, dir)
  } finally { rmSync(zip, { force: true }); rmSync(zip + '.part', { force: true }); rmSync(fresh, { recursive: true, force: true }) }
}

/** at the start of the app: the program of an earlier app version is replaced by itself (the models stay) */
export async function updateFlash(): Promise<void> {
  try {
    if (!isWindows() || !existsSync(exe(flashDir())) || programIsCurrent()) return
    await fetchProgram((l) => console.log(`[acemusic.cpp] ${l}`))
  } catch (e) { console.error('[acemusic.cpp] the program could not be updated:', e) }
}

export async function installFlash(freeGb: number | null, log: (l: string) => void): Promise<{ ok: boolean; error?: string }> {
  if (!isWindows()) return { ok: false, error: 'ACE Music v1 Flash is available for Windows only so far.' }
  try {
    const missing = FLASH_MODELS.filter((f) => !complete(f))
    const need = missing.reduce((n, f) => n + f.bytes, 0) / 1e9
    if (freeGb !== null && freeGb < need + 1) return { ok: false, error: `ACE Music v1 Flash needs ${FLASH_GB} GB, only ${Math.round(freeGb)} GB are free.` }
    if (!programIsCurrent()) { log('The program (acemusic.cpp)'); await fetchProgram(log) }
    mkdirSync(flashModels(), { recursive: true })
    for (const f of missing) {
      const path = join(flashModels(), f.name)
      if (existsSync(path)) rmSync(path, { force: true })          // not the right size: an older or a broken file
      await fetchFile(flashModelUrl(f.name), path, log, f.bytes)
    }
    log('ACE Music v1 Flash is installed. Choose it as the model in Create.')
    return { ok: true }
  } catch (e) {
    return { ok: false, error: `ACE Music v1 Flash could not be installed (${(e as Error).message}). Press Install again: what is there already is kept.` }
  }
}
