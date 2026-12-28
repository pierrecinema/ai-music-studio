// The fast ACE-Step engine (Settings → AI Engines → "ACE-Step fast"): the acestep.cpp program (Vulkan, so AMD / Intel
// graphics cards work, also old ones; NVIDIA through Vulkan too) plus GGUF model files. Windows only for now.
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'fs'
import { join } from 'path'
import { spawn } from 'child_process'
import { Readable } from 'stream'
import { pipeline } from 'stream/promises'
import { app } from 'electron'
import { enginesRoot, modelsDir } from './settings'
import { isWindows } from './platform'
import { ACECPP_BUILD, BUILD_ASSET, BUILD_REPO, MODEL_REPO, PROGRAM_URL, modelUrl, findBuild, planModels, type Release } from './acecpp-files'

export const acecppDir = (): string => join(enginesRoot(), 'acestep-cpp')
export const acecppModels = (): string => join(modelsDir(), 'acestep-cpp')

const exeName = (): string => (isWindows() ? 'ace-server.exe' : 'ace-server')

/** the program and what it needs to make a song: VAE, text encoder, a language model and a DiT model */
export function hasAceCpp(): boolean {
  if (!existsSync(join(acecppDir(), exeName()))) return false
  let names: string[] = []
  try { names = readdirSync(acecppModels()) } catch { return false }
  const has = (re: RegExp): boolean => names.some((n) => re.test(n))
  return has(/^vae-/i) && has(/^Qwen3-Embedding/i) && has(/^acestep-5Hz-lm-/i) && has(/^acestep-v15-(xl-)?turbo-Q/i)
}

const UA = { 'User-Agent': 'AI-Music-Studio' }

export async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { headers: { ...UA, Accept: 'application/json' } })
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`)
  return await r.json() as T
}

/** download with a progress line every 5 %, to <dest>.part and renamed at the end; an existing file of the right size stays */
export async function fetchFile(url: string, dest: string, log: (l: string) => void, expected?: number): Promise<void> {
  if (existsSync(dest) && (!expected || statSync(dest).size === expected)) { log(`${dest.split(/[\\/]/).pop()} is already there.`); return }
  const part = dest + '.part'
  // a large download that was interrupted goes on where it stopped (only when the full size is known)
  const have = expected && existsSync(part) && statSync(part).size < expected ? statSync(part).size : 0
  const res = await fetch(url, { headers: have ? { ...UA, Range: `bytes=${have}-` } : UA, redirect: 'follow' })
  const goOn = have > 0 && res.status === 206
  if (!res.ok || !res.body) throw new Error(`download failed (${res.status})`)
  const total = goOn ? expected! : Number(res.headers.get('content-length') || expected || 0)
  const name = dest.split(/[\\/]/).pop()
  let got = goOn ? have : 0
  let last = -1
  const body = Readable.fromWeb(res.body as never)
  body.on('data', (c: Buffer) => {
    got += c.length
    const pct = total ? Math.floor((got / total) * 100) : 0
    if (pct !== last && pct % 5 === 0) { last = pct; log(`Downloading ${name}: ${pct}%|`) }
  })
  await pipeline(body, createWriteStream(part, { flags: goOn ? 'a' : 'w' }))
  if (expected && statSync(part).size !== expected) { const n = statSync(part).size; if (n > expected) rmSync(part, { force: true }); throw new Error(`${name} is not complete (${n} of ${expected} bytes)`) }
  renameSync(part, dest)
}

export async function unzip(zip: string, dest: string): Promise<void> {
  await new Promise<void>((res, rej) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`], { windowsHide: true })
    p.on('error', rej)
    p.on('exit', (c) => (c === 0 ? res() : rej(new Error(`unpacking failed (${c})`))))
  })
}

/** At the start of the app: the program of an earlier app version is replaced by itself (the models stay). The new one is unpacked next to
 *  the old one and then put in its place; without internet the old one stays. */
export async function updateAceCpp(): Promise<void> {
  const dir = acecppDir(), fresh = dir + '-new', old = dir + '-old'
  const zip = join(app.getPath('temp'), `ams-acecpp-${Date.now()}.zip`)
  try {
    if (!isWindows() || !existsSync(join(dir, exeName()))) return
    const build = join(dir, 'build.txt')
    if (existsSync(build) && readFileSync(build, 'utf-8').trim() === ACECPP_BUILD) return
    await fetchFile(PROGRAM_URL, zip, (l) => console.log(`[acestep.cpp] ${l}`))
    rmSync(fresh, { recursive: true, force: true }); mkdirSync(fresh, { recursive: true })
    await unzip(zip, fresh)
    if (!existsSync(join(fresh, exeName())) || !existsSync(join(fresh, 'build.txt'))) throw new Error('the program is not complete')
    rmSync(old, { recursive: true, force: true })
    renameSync(dir, old)                    // fails while a song is being made: then it is tried again at the next start
    try { renameSync(fresh, dir) } catch (e) { renameSync(old, dir); throw e }
    rmSync(old, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
    console.log(`[acestep.cpp] the engine program is now build ${ACECPP_BUILD}`)
  } catch (e) { console.error('[acestep.cpp] the engine program could not be updated:', e)
  } finally { rmSync(zip, { force: true }); rmSync(zip + '.part', { force: true }); rmSync(fresh, { recursive: true, force: true }) }
}

export async function installAceCpp(log: (l: string) => void): Promise<{ ok: boolean; error?: string }> {
  if (!isWindows()) return { ok: false, error: 'The fast ACE-Step engine is available for Windows only so far (a Linux build will follow).' }
  try {
    // 1. the program
    if (!existsSync(join(acecppDir(), exeName()))) {
      log('Looking up the engine program ...')
      const build = await findBuild((page) => getJson<Release[]>(`https://api.github.com/repos/${BUILD_REPO}/releases?per_page=100&page=${page}`))
      if (!build) return { ok: false, error: `No engine program was found yet (${BUILD_ASSET} on a release of ${BUILD_REPO} tagged acestep-cpp-...). Try again later.` }
      log(`Engine program ${build.tag} (${Math.round(build.asset.size / 1e6)} MB)`)
      mkdirSync(acecppDir(), { recursive: true })
      const zip = join(app.getPath('temp'), `ams-acecpp-${Date.now()}.zip`)
      try {
        await fetchFile(build.asset.browser_download_url, zip, log, build.asset.size)
        log('Unpacking ...')
        await unzip(zip, acecppDir())
      } finally { rmSync(zip, { force: true }); rmSync(zip + '.part', { force: true }) }
      if (!existsSync(join(acecppDir(), exeName()))) return { ok: false, error: 'The engine program was unpacked, but ace-server is not in it.' }
    }
    // 2. the models: the exact file names come from the repository listing (nothing is guessed)
    log('Looking up the model files ...')
    const info = await getJson<{ siblings?: Array<{ rfilename: string }> }>(`https://huggingface.co/api/models/${MODEL_REPO}`)
    const plan = planModels((info.siblings ?? []).map((s) => s.rfilename))
    if (plan.missing.length) return { ok: false, error: `The model repository has no: ${plan.missing.join(', ')}. The names may have changed; please report this.` }
    for (const n of plan.notes) log(n)
    mkdirSync(acecppModels(), { recursive: true })
    for (const f of plan.files) await fetchFile(modelUrl(f), join(acecppModels(), f), log)
    if (!hasAceCpp()) return { ok: false, error: 'The engine was installed, but a part is missing (see the log).' }
    log('The fast ACE-Step engine is installed. Choose "ACE-Step 1.5 XL Turbo, fast" in Create.')
    return { ok: true }
  } catch (e) {
    return { ok: false, error: `Installing the fast ACE-Step engine failed: ${(e as Error).message}` }
  }
}
