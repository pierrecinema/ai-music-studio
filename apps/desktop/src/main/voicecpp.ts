// The voice exchange on an AMD graphics card under Windows (services/voicecpp.py): the audio.cpp program (Vulkan) of this
// project's workflow audiocpp.yml and its model, which is a file of the audio.cpp project on Hugging Face.
import { createHash } from 'crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'fs'
import { join } from 'path'
import { pipeline } from 'stream/promises'
import { app } from 'electron'
import { fetchFile, unzip } from './acecpp'
import { BUILD_REPO } from './acecpp-files'

// the program: count up together with BUILD in audiocpp.yml and services/voicecpp.py
const VOICECPP_BUILD = '2'
const PROGRAM_URL = `https://github.com/${BUILD_REPO}/releases/download/audiocpp-9d6b50e9-${VOICECPP_BUILD}/audiocpp-windows-x64.zip`
const MODEL = 'seed-vc-mlx-q8_0.gguf'
const MODEL_URL = `https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/main/SeedVC-MLX-GGUF/${MODEL}`
const MODEL_BYTES = 3120809440
const MODEL_SHA256 = '17aaccb16e230a5b105187b7bccf3a67ec9899047cddac255c335c73091a88c8'

async function sha256(file: string): Promise<string> {
  const h = createHash('sha256')
  await pipeline(createReadStream(file), h)
  return h.digest('hex')
}

function programIsCurrent(dir: string): boolean {
  try { return existsSync(join(dir, 'cpp', 'audiocpp_cli.exe')) && readFileSync(join(dir, 'cpp', 'build.txt'), 'utf-8').trim() === VOICECPP_BUILD } catch { return false }
}

/** the program is unpacked next to the old one and then put in its place, so that a half unpacked one is never started */
async function fetchProgram(dir: string, log: (l: string) => void): Promise<void> {
  const cpp = join(dir, 'cpp'), fresh = join(dir, 'cpp-new')
  const zip = join(app.getPath('temp'), `ams-audiocpp-${Date.now()}.zip`)
  log('Program for the graphics card (22 MB)')
  try {
    await fetchFile(PROGRAM_URL, zip, log)
    rmSync(fresh, { recursive: true, force: true }); mkdirSync(fresh, { recursive: true })
    await unzip(zip, fresh)
    if (!existsSync(join(fresh, 'audiocpp_cli.exe'))) throw new Error('the program is not complete')
    rmSync(cpp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
    renameSync(fresh, cpp)
  } finally { rmSync(zip, { force: true }); rmSync(zip + '.part', { force: true }) }
}

/** At the start of the app: a program of an earlier app version is replaced by itself (the model stays). */
export async function updateVoiceCpp(dir: string): Promise<void> {
  try {
    if (process.platform !== 'win32' || !existsSync(join(dir, 'cpp', 'audiocpp_cli.exe')) || programIsCurrent(dir)) return
    await fetchProgram(dir, (l) => console.log(`[voice exchange] ${l}`))
  } catch (e) { console.error('[voice exchange] the program for the graphics card could not be updated:', e) }
}

/** `dir`: the folder of the voice exchange. Installing again also forgets earlier failures (new driver, new card). */
export async function installVoiceCpp(dir: string, freeGb: number | null, log: (l: string) => void): Promise<{ ok: boolean; error?: string }> {
  try {
    const cpp = join(dir, 'cpp'), models = join(dir, 'models', 'cpp'), model = join(models, MODEL)
    mkdirSync(cpp, { recursive: true }); mkdirSync(models, { recursive: true })
    for (const f of ['failed.txt', 'failed-2.txt']) rmSync(join(cpp, f), { force: true })
    if (!programIsCurrent(dir)) await fetchProgram(dir, log)
    if (existsSync(model) && statSync(model).size === MODEL_BYTES) { log(`${MODEL} is already there.`); return { ok: true } }
    if (freeGb !== null && freeGb < 5) return { ok: false, error: `The model for the graphics card needs 3.1 GB, only ${Math.round(freeGb)} GB are free.` }
    log('The model for the graphics card (3.1 GB, once)')
    await fetchFile(MODEL_URL, model, log, MODEL_BYTES)
    log('Checking the model ...')
    if (await sha256(model) !== MODEL_SHA256) { rmSync(model, { force: true }); return { ok: false, error: 'The model for the graphics card arrived damaged. Press Install again.' } }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: `The support for the graphics card could not be installed (${(e as Error).message}). Press Install again: what is there already is kept.` }
  }
}
