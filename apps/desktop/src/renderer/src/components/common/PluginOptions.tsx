// The plugins of a drop-down menu: favorites and the last used ones first, then all of them.
import React from 'react'
import type { PluginInfo } from '../../audio/vst/host'
import { pluginGroups } from '../../lib/pluginList'
import { usePluginsStore } from '../../stores/plugins.store'
import { tr } from '../../i18n/tr'

export function PluginOptions({ plugins, label, prefix = '', shortcuts = true }: { plugins: PluginInfo[]; label: string; prefix?: string; shortcuts?: boolean }): React.ReactElement {
  const favs = usePluginsStore((s) => s.favs)
  const recent = usePluginsStore((s) => s.recent)
  const g = pluginGroups(plugins, favs, recent)
  const option = (p: PluginInfo): React.ReactElement => (
    <option key={p.id} value={`${prefix}${p.id}`}>{p.name}{p.vendor ? ` (${p.vendor})` : ''} · {p.format}{p.arch === 'x86' ? ' · 32-bit' : ''}</option>
  )
  return (
    <>
      {shortcuts && g.favs.length > 0 && <optgroup label={`★ ${tr('Favorites')}`}>{g.favs.map(option)}</optgroup>}
      {shortcuts && g.recent.length > 0 && <optgroup label={tr('Last used')}>{g.recent.map(option)}</optgroup>}
      {g.all.length > 0 && <optgroup label={label}>{g.all.map(option)}</optgroup>}
    </>
  )
}

/** ☆ / ★: puts a plugin at the top of the plugin menus */
export function PluginStar({ id, size = 11 }: { id: string; size?: number }): React.ReactElement {
  const on = usePluginsStore((s) => s.favs.includes(id))
  return (
    <button className="btn btn-ghost" data-star={id} aria-pressed={on} style={{ fontSize: size, padding: '0 3px', color: on ? '#facc15' : 'var(--text-muted)' }}
      title={on ? tr('Favorite: click to take it off the favorites') : tr('Make it a favorite: it is then at the top of the plugin menus')}
      onClick={(e) => { e.stopPropagation(); usePluginsStore.getState().toggleFav(id) }}>{on ? '★' : '☆'}</button>
  )
}
