// The fast ACE-Step engine (acestep.cpp): which files to fetch. Pure functions, no Electron: they are tested.
// The program is built from the upstream source by this project's workflow (.github/workflows/acestep-cpp.yml) and
// attached to a pre-release; the models are GGUF files from the Hugging Face repository below.

export const MODEL_REPO = 'Serveurperso/ACE-Step-1.5-GGUF'
export const BUILD_REPO = 'pierrecinema/ai-music-studio'
export const BUILD_ASSET = 'acestep-windows-x64.zip'
/** the program: count up together with BUILD in acestep-cpp.yml. Build 1 (without build.txt) cannot use a LoRA with the 4-bit models; build 3 needs much less graphics memory for long songs; build 4 fixes a stop of build 3 on cards that want memory blocks aligned to more than 4 bytes; build 5 computes the layers with a sliding window only where they look (long songs faster, the same result). */
export const ACECPP_BUILD = '5'
export const PROGRAM_URL = `https://github.com/${BUILD_REPO}/releases/download/acestep-cpp-973517be-${ACECPP_BUILD}/${BUILD_ASSET}`

export interface ModelPlan {
  files: string[]      // what to download, in this order
  missing: string[]    // essentials that the repository does not list (an install cannot work without them)
  notes: string[]      // optional parts that are not there (the install goes on)
}

function find(listing: string[], re: RegExp): string | undefined {
  return listing.find((f) => re.test(f))
}

/** From the file list of the repository: VAE, text encoder, the small (0.6B) language model and the two turbo DiT models in 4 bit. */
export function planModels(listing: string[]): ModelPlan {
  const files: string[] = []
  const missing: string[] = []
  const notes: string[] = []
  const vae = find(listing, /^vae-BF16\.gguf$/i)
  const emb = find(listing, /^Qwen3-Embedding-0\.6B-Q8_0\.gguf$/i)
  const lm = find(listing, /^acestep-5Hz-lm-0\.6B-Q8_0\.gguf$/i) ?? find(listing, /^acestep-5Hz-lm-1\.7B-Q8_0\.gguf$/i)
  const turbo = find(listing, /^acestep-v15-turbo-Q4_K_M\.gguf$/i)
  const xl = find(listing, /^acestep-v15-xl-turbo-Q4_K_M\.gguf$/i)
  if (vae) files.push(vae); else missing.push('VAE')
  if (emb) files.push(emb); else missing.push('text encoder')
  if (lm) files.push(lm); else missing.push('language model')
  if (xl) files.push(xl); else notes.push('The XL turbo model (4 bit) is not in the repository.')
  if (turbo) files.push(turbo); else notes.push('The turbo model (4 bit) is not in the repository.')
  if (!xl && !turbo) missing.push('turbo model')
  return { files, missing, notes }
}

export interface ReleaseAsset { name: string; browser_download_url: string; size: number }
export interface Release { tag_name: string; draft?: boolean; published_at?: string; assets: ReleaseAsset[] }

/** The newest build of the program: a release whose tag starts with "acestep-cpp-" and that carries the Windows zip. */
export function pickBuild(releases: Release[], prefix = 'acestep-cpp-', name = BUILD_ASSET): { tag: string; asset: ReleaseAsset } | null {
  const sorted = [...releases].filter((r) => !r.draft && r.tag_name.toLowerCase().startsWith(prefix))
    .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''))
  for (const r of sorted) {
    const asset = r.assets.find((a) => a.name.toLowerCase() === name)
    if (asset) return { tag: r.tag_name, asset }
  }
  return null
}

/** The program sits on an old pre-release and every app version adds a newer release, so it can be far down the list:
 *  read the list page by page (100 per page, at most 10 pages) until a build is found. */
export async function findBuild(fetchPage: (page: number) => Promise<Release[]>, prefix?: string, name?: string): Promise<{ tag: string; asset: ReleaseAsset } | null> {
  for (let page = 1; page <= 10; page++) {
    const releases = await fetchPage(page)
    const build = pickBuild(releases, prefix, name)
    if (build) return build
    if (releases.length < 100) break
  }
  return null
}

export const modelUrl = (file: string): string => `https://huggingface.co/${MODEL_REPO}/resolve/main/${encodeURIComponent(file)}`

/** the engines that are a program with model files, without Python */
export const CPP_GROUPS = ['acecpp', 'flashcpp', 'yuecpp']
/** The fast engines alone need no Python, but the AI backend that lists and starts the engines is a Python program:
 *  without its environment ("core") nothing in Create works. So the Python-free path is only for a PC that has the
 *  environment already; otherwise the normal path runs, which sets it up first. */
export const installsOnlyCpp = (groups: string[], hasPythonEnv: boolean): boolean =>
  groups.length > 0 && groups.every((g) => CPP_GROUPS.includes(g)) && hasPythonEnv
