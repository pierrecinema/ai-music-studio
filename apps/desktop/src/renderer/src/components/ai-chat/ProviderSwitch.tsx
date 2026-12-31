import { tr } from '../../i18n/tr'
import React from 'react'
import { providerInfo, type AIProvider } from '../../lib/aiProviders'
import { readyProviders, useAIStore } from '../../stores/ai.store'
import { useUIStore } from '../../stores/ui.store'

const MORE = '__more__'

export function openAISettings(): void {
  sessionStorage.setItem('ams-settings-tab', 'ai')
  useUIStore.getState().setActiveView('settings')
  window.dispatchEvent(new CustomEvent('ams-settings-tab', { detail: 'ai' }))
}

/** Which AI answers: every service that is set up in Settings → AI, and the way there. */
export function ProviderSwitch({ style }: { style?: React.CSSProperties }): React.ReactElement {
  const s = useAIStore()
  return (
    <select value={s.provider} title={tr('Which AI answers. Add more in Settings → AI.')} aria-label={tr('Which AI answers. Add more in Settings → AI.')}
      onChange={(e) => {
        if (e.target.value === MORE) openAISettings()
        else s.setProvider(e.target.value as AIProvider)
      }}
      style={{
        fontSize: 11, fontWeight: 600, padding: '2px 4px 2px 8px', borderRadius: 10, maxWidth: 130, cursor: 'pointer',
        background: 'color-mix(in srgb, var(--accent) 15%, transparent)', color: 'var(--accent-light)', border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)', ...style
      }}>
      {readyProviders(s).map((id) => <option key={id} value={id} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>{tr(providerInfo(id).short)}</option>)}
      <option value={MORE} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>+ {tr('Set up another AI…')}</option>
    </select>
  )
}
