// The Mac has no silent Python installer (the python.org package asks for an administrator password), so the app
// unpacks its own Python from a standalone build (python-build-standalone, Apple Silicon) into its data folder.
// Linux gets the same when the distribution has no fitting version: Ubuntu 24.04 and its relatives only have 3.12, and the
// AI Instruments need 3.10 or 3.11 (issue #512).
// This file is only the pure part: which file of a GitHub release to take. Used by engines.ts and the Mac check in CI.

export interface ReleaseAsset { name: string; browser_download_url: string; size?: number }
export interface ReleaseInfo { tag_name?: string; assets?: ReleaseAsset[] }

export const PBS_RELEASE_API = 'https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest'

export const MAC_TARGET = 'aarch64-apple-darwin'
export const LINUX_TARGET = 'x86_64-unknown-linux-gnu'

// The list above is asked for at api.github.com, which refuses (403) when many requests come from one connection (an
// office, a mobile network, a CI machine). Then this known release is taken: the same files, without the list.
const FIXED_RELEASE = '20261215'
const FIXED_VERSION = '3.11.18'
export function fixedPython(target = MAC_TARGET): ReleaseAsset {
  const name = `cpython-${FIXED_VERSION}+${FIXED_RELEASE}-${target}-install_only.tar.gz`
  return { name, browser_download_url: `https://github.com/astral-sh/python-build-standalone/releases/download/${FIXED_RELEASE}/${encodeURIComponent(name)}` }
}

/** the "install_only" archive of Python <minor> (for example "3.11") for a system, the newest patch version of it */
export function pickPythonAsset(release: ReleaseInfo | null | undefined, minor = '3.11', target = MAC_TARGET): ReleaseAsset | null {
  if (!release || !Array.isArray(release.assets)) return null
  const esc = minor.replace(/\./g, '\\.')
  const re = new RegExp(`^cpython-${esc}\\.(\\d+)\\+\\d+-${target}-install_only\\.tar\\.gz$`)
  let best: { a: ReleaseAsset; patch: number } | null = null
  for (const a of release.assets) {
    const m = re.exec(a.name ?? '')
    if (m && a.browser_download_url && (!best || Number(m[1]) > best.patch)) best = { a, patch: Number(m[1]) }
  }
  return best?.a ?? null
}
