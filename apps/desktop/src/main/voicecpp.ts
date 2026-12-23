// The voice exchange on an AMD graphics card under Windows (services/voicecpp.py): the audio.cpp program (Vulkan) of this
// project's workflow audiocpp.yml and its model, which is a file of the audio.cpp project on Hugging Face.
import { createHash } from 'crypto'
import { createReadStream, existsSync, mkdirSync, rmSync, statSync } from 'fs'
import { join } from 'path'
import { pipeline } from 'stream/promises'
import { app } from 'electron'
import { fetchFile, getJson, unzip } from './acecpp'
import { BUILD_REPO, findBuild, type Release } from './acecpp-files'

const MODEL = 'seed-vc-mlx-q8_0.gguf'
const MODEL_URL = `https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/main/SeedVC-MLX-GGUF/${MODEL}`
const MODEL_BYTES = 3120809440
const MODEL_SHA256 = '17aaccb16e230a5b105187b7bccf3a67ec9899047cddac255c335c73091a88c8'

async function sha256(file: string): Promise<string> {
  const h = createHash('sha256')
  await pipeline(createReadStream(file), h)
  return h.digest('hex')
}

/** `dir`: the folder of the voice exchange. Installing again also forgets earlier failures (new driver, new card). */
export async function installVoiceCpp(dir: string, freeGb: number | null, log: (l: string) => void): Promise<{ ok: boolean; error?: string }> {
  try {
    const cpp = join(dir, 'cpp'), models = join(dir, 'models', 'cpp'), model = join(models, MODEL)
    mkdirSync(cpp, { recursive: true }); mkdirSync(models, { recursive: true })
    rmSync(join(cpp, 'failed.txt'), { force: true })
    if (!existsSync(join(cpp, 'audiocpp_cli.exe'))) {
      const build = await findBuild((page) => getJson<Release[]>(`https://api.github.com/repos/${BUILD_REPO}/releases?per_page=100&page=${page}`), 'audiocpp-', 'audiocpp-windows-x64.zip')
      if (!build) return { ok: false, error: 'The program for the graphics card was not found on GitHub. Try again later.' }
      log(`Program for the graphics card: ${build.tag} (${Math.round(build.asset.size / 1e6)} MB)`)
      const zip = join(app.getPath('temp'), `ams-audiocpp-${Date.now()}.zip`)
      try { await fetchFile(build.asset.browser_download_url, zip, log, build.asset.size); await unzip(zip, cpp) } finally { rmSync(zip, { force: true }); rmSync(zip + '.part', { force: true }) }
      if (!existsSync(join(cpp, 'audiocpp_cli.exe'))) return { ok: false, error: 'The program for the graphics card was unpacked, but it is not complete.' }
    }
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
