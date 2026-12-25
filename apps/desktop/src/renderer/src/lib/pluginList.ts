// the result of a plugin search, checked (kept free of the host, so the tests can use it)
import type { FailedPlugin, PluginInfo } from '../audio/vst/host'

/** only real plugin descriptions: a plugin that prints its own text while it is checked could leave an empty entry
 *  (null), and one such entry made the whole list fail ("cannot read properties of null (reading 'name')") */
export function cleanPlugins(list: unknown): PluginInfo[] {
  if (!Array.isArray(list)) return []
  return list.filter((p): p is PluginInfo => !!p && typeof p === 'object' && typeof (p as PluginInfo).id === 'string' && typeof (p as PluginInfo).name === 'string' && !!(p as PluginInfo).name)
}
export function cleanFailed(list: unknown): FailedPlugin[] {
  return Array.isArray(list) ? list.filter((f): f is FailedPlugin => !!f && typeof f === 'object' && typeof (f as FailedPlugin).file === 'string') : []
}


/** the plugins of a menu in up to three groups: favorites, the last used ones, then all of them (the first two are
 *  shortcuts, so a plugin stays in the full list too) */
export function pluginGroups<T extends { id: string }>(plugins: T[], favs: string[], recent: string[]): { favs: T[]; recent: T[]; all: T[] } {
  return {
    favs: plugins.filter((p) => favs.includes(p.id)),
    recent: recent.filter((id) => !favs.includes(id)).map((id) => plugins.find((p) => p.id === id)).filter((p): p is T => !!p).slice(0, 8),
    all: plugins
  }
}

/** the list of the last used plugins after one more was used: newest first, each once */
export const usedNow = (recent: string[], id: string): string[] => [id, ...recent.filter((x) => x !== id)].slice(0, 30)
