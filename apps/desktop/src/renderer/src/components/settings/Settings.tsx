import { AiTab } from './AiTab'
import { AudioTab } from './AudioTab'
import { PluginsTab } from './PluginsTab'
import logo from '../../assets/logo.png'
import { exportSampleRate, setExportSampleRate } from '../../lib/sampleRate'
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '../../i18n'
import { useUIStore, type Theme } from '../../stores/ui.store'
import { EnginesTab } from './EnginesTab'
import { ShortcutsTab } from './ShortcutsTab'
import { MidiTab } from './MidiTab'
import { McpTab } from './McpTab'
import { ModelsTab } from './ModelsTab'
import { HardwareTab } from './HardwareTab'
import { tr, trf } from '../../i18n/tr'
import { UI_SCALES, applyScale, storedScale } from '../../lib/uiScale'

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'it', label: 'Italiano' },
  { code: 'pt', label: 'Português' },
  { code: 'zh', label: '中文' },
  { code: 'ru', label: 'Русский' },
]

// tab names translated through the tables (the older locale files lack the newer tabs)
const TAB_EN: Partial<Record<string, string>> = { midi: 'MIDI', mcp: 'MCP', plugins: 'Plugins', engines: 'AI Engines', hardware: 'Hardware', models: 'Models', shortcuts: 'Shortcuts', audio: 'Audio', updates: 'Updates', help: 'Help', about: 'About' }

type SettingsTab = 'general' | 'midi' | 'plugins' | 'ai' | 'engines' | 'hardware' | 'models' | 'shortcuts' | 'audio' | 'mcp' | 'appearance' | 'updates' | 'help' | 'about'

type UpdatePhase = 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'error'

function UpdatesTab(): React.ReactElement {
  const [phase, setPhase] = useState<UpdatePhase>('idle')
  const [info, setInfo] = useState<{ version?: string; percent?: number; bps?: number; message?: string }>({})

  const u = (window as unknown as { api: { updater: { check: () => void; download: () => void; install: () => void } } }).api?.updater

  const checkNow = () => { setPhase('checking'); u?.check() }
  const download = () => u?.download()
  const install = () => u?.install()

  React.useEffect(() => {
    if (!u) return
    const wa = window as unknown as { api: { updater: {
      onChecking: (cb: () => void) => void
      onAvailable: (cb: (i: { version: string }) => void) => void
      onNotAvailable: (cb: () => void) => void
      onProgress: (cb: (p: { percent: number; bytesPerSecond: number }) => void) => void
      onDownloaded: (cb: (i: { version: string }) => void) => void
      onError: (cb: (m: string) => void) => void
    } } }
    wa.api.updater.onChecking(() => setPhase('checking'))
    wa.api.updater.onAvailable(i => { setPhase('available'); setInfo({ version: i.version }) })
    wa.api.updater.onNotAvailable(() => { setPhase('idle'); setInfo({}) })
    wa.api.updater.onProgress(p => { setPhase('downloading'); setInfo(prev => ({ ...prev, percent: p.percent, bps: p.bytesPerSecond })) })
    wa.api.updater.onDownloaded(i => { setPhase('ready'); setInfo({ version: i.version }) })
    wa.api.updater.onError(m => { setPhase('error'); setInfo({ message: m }) })
  }, [])

  const statusColor = phase === 'ready' ? 'var(--green)' : phase === 'error' ? 'var(--red)' : phase === 'available' ? 'var(--accent-light)' : 'var(--text-muted)'
  const statusText = {
    idle: tr('Up to date'),
    checking: tr('Checking for updates…'),
    available: trf('Update available: v{v}', { v: info.version ?? '' }),
    downloading: trf('Downloading… {p}%', { p: info.percent ?? 0 }),
    ready: trf('v{v} is ready to install', { v: info.version ?? '' }),
    error: trf('Error: {m}', { m: info.message ?? '' })
  }[phase]

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
          {tr('AI Music Studio Updates')}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {tr('Updates are looked for automatically and downloaded in the background.')}
        </div>
      </div>

      {/* Status card */}
      <div style={{
        background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)',
        borderRadius: 8, padding: '14px 16px',
        display: 'flex', alignItems: 'center', gap: 12
      }}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 600 }}>{statusText}</div>
          {phase === 'downloading' && (
            <div style={{ marginTop: 8, height: 4, background: 'var(--bg-tertiary)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${info.percent}%`, background: 'var(--accent)', borderRadius: 2, transition: 'width 400ms' }} />
            </div>
          )}
        </div>
      </div>

      {/* Versions */}
      <div style={{
        background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)', borderRadius: 8,
        padding: '12px 16px', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', fontSize: 12
      }}>
        <span style={{ color: 'var(--text-muted)' }}>{tr('Installed version')}</span>
        <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>v{__APP_VERSION__}</span>
        <span style={{ color: 'var(--text-muted)' }}>{tr('Available update')}</span>
        <span style={{ color: info.version ? 'var(--accent-light)' : 'var(--text-secondary)', fontWeight: 600 }}>
          {info.version
            ? `v${info.version}${phase === 'ready' ? ' (heruntergeladen)' : ''}`
            : phase === 'checking' ? tr('checking…') : tr('none found')}
        </span>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 10 }}>
        {(phase === 'idle' || phase === 'error') && (
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={checkNow}>
            {tr('Check now')}
          </button>
        )}
        {phase === 'available' && (
          <button className="btn btn-primary" style={{ fontSize: 11 }} onClick={download}>
            {tr('Download')}
          </button>
        )}
        {phase === 'ready' && (
          <button className="btn btn-primary" style={{ fontSize: 11 }} onClick={install}>
            {tr('Restart and install')}
          </button>
        )}
      </div>

      <div style={{ fontSize: 10, color: 'var(--text-disabled)' }}>
        {tr('Updates come from github.com/pierrecinema/ai-music-studio')}
      </div>
    </div>
  )
}

// [theme, name, [background, panel, accent, line]]
const THEME_LIST: Array<[Theme, string, string[]]> = [
  ['dark', 'Dark', ['#111214', '#1a1c20', '#7c3aed', '#333']],
  ['light', 'Light', ['#f0f1f3', '#ffffff', '#7c3aed', '#ccc']],
  ['rack', 'Hardware rack', ['#17181b', '#3b3e44', '#f5a623', '#9db48a']],
]

export function Settings(): React.ReactElement {
  const { t } = useTranslation()
  const { theme, setTheme, language, setLanguage } = useUIStore()
  const THEMES = THEME_LIST.map(([th, label, sw]) => [th, tr(label), sw] as [Theme, string, string[]])
  const [tab, setTab] = useState<SettingsTab>(() => {
    return (sessionStorage.getItem('ams-settings-tab') as SettingsTab | null) ?? 'general'
  })
  // another page asks for one tab, also while the settings are open already
  useEffect(() => {
    sessionStorage.removeItem('ams-settings-tab')
    const h = (e: Event): void => { sessionStorage.removeItem('ams-settings-tab'); setTab((e as CustomEvent<SettingsTab>).detail) }
    window.addEventListener('ams-settings-tab', h); return () => window.removeEventListener('ams-settings-tab', h)
  }, [])
  const [uiScale, setUiScale] = useState(storedScale)
  useEffect(() => { const h = (e: Event): void => setUiScale((e as CustomEvent<number>).detail); window.addEventListener('ams-ui-scale', h); return () => window.removeEventListener('ams-ui-scale', h) }, [])
  const closeSettings = useUIStore((s) => s.closeSettings)

  const handleLanguageChange = (code: string) => {
    setLanguage(code)
    i18n.changeLanguage(code)
    localStorage.setItem('ams-language', code)
  }

  return (
    <div style={{ display: 'flex', height: '100%', background: 'var(--bg-primary)', position: 'relative' }}>
      {/* Close button (Esc and a second click on the Settings icon also close it) */}
      <button
        onClick={closeSettings}
        title={tr('Close settings (Esc)')}
        aria-label={tr('Close settings')}
        style={{
          position: 'absolute', top: 10, right: 14, zIndex: 5, width: 30, height: 30, borderRadius: 8,
          border: '1px solid var(--border-mid)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)',
          cursor: 'pointer', fontSize: 16, lineHeight: 1,
        }}
      >✕</button>

      {/* Tab nav */}
      <div style={{ width: 160, background: 'var(--bg-secondary)', borderRight: '1px solid var(--border)', padding: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 10, padding: '0 6px' }}>{t('settings.title')}</div>
        {(['general', 'plugins', 'ai', 'engines', 'hardware', 'models', 'shortcuts', 'audio', 'midi', 'mcp', 'appearance', 'updates', 'help', 'about'] as SettingsTab[]).map(tab2 => (
          <button
            key={tab2}
            onClick={() => setTab(tab2)}
            style={{
              width: '100%',
              padding: '7px 10px',
              borderRadius: 6,
              border: 'none',
              background: tab === tab2 ? 'var(--bg-hover)' : 'transparent',
              color: tab === tab2 ? 'var(--text-primary)' : 'var(--text-secondary)',
              cursor: 'pointer',
              textAlign: 'left',
              fontSize: 13,
              fontWeight: tab === tab2 ? 600 : 400
            }}
          >
            {TAB_EN[tab2] ? tr(TAB_EN[tab2]) : t(`settings.${tab2}`)}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, padding: 24, overflow: 'auto' }}>
        {tab === 'general' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={sectionStyle}>{t('settings.general')}</div>
            <div>
              <label style={labelStyle}>{t('settings.language')}</label>
              <select
                value={language}
                onChange={e => handleLanguageChange(e.target.value)}
                style={inputStyle}
              >
                {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle}>{tr('Interface size')}</label>
              <select value={uiScale} onChange={e => setUiScale(applyScale(Number(e.target.value)))} style={inputStyle}>
                {UI_SCALES.map(sc => <option key={sc} value={sc}>{Math.round(sc * 100)} %</option>)}
              </select>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{tr('Makes the whole app bigger or smaller. Shortcut: Ctrl / Cmd + plus, minus and 0 (back to 100 %).')}</div>
            </div>
            <div>
              <label style={labelStyle}>{t('settings.vstPaths')}</label>
              <button style={smallBtnStyle} onClick={() => setTab('plugins')}>{tr('VST plugins: folders and search →')}</button>
            </div>
          </div>
        )}

        {tab === 'ai' && <AiTab sectionStyle={sectionStyle} />}

        {tab === 'audio' && <AudioTab />}

        {tab === 'appearance' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={sectionStyle}>{t('settings.appearance')}</div>
            <div>
              <label style={labelStyle}>{t('settings.theme')}</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, maxWidth: 820 }}>
                {THEMES.map(([th, label, sw]) => (
                  <button key={th} onClick={() => setTheme(th)}
                    style={{
                      padding: 0, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', textAlign: 'left',
                      border: `2px solid ${theme === th ? 'var(--accent)' : 'var(--border-mid)'}`, background: 'var(--bg-secondary)'
                    }}>
                    {/* a small picture of the look: background, panel, accent */}
                    <div style={{ height: 54, background: sw[0], display: 'flex', alignItems: 'flex-end', gap: 4, padding: 6 }}>
                      <div style={{ flex: 1, height: 26, background: sw[1], border: `1px solid ${sw[3]}` }} />
                      <div style={{ width: 22, height: 22, borderRadius: 11, background: sw[2] }} />
                    </div>
                    <div style={{ padding: '6px 10px', fontSize: 12, color: theme === th ? 'var(--accent-light)' : 'var(--text-secondary)', fontWeight: theme === th ? 700 : 500 }}>{label}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'updates' && <UpdatesTab />}

        {tab === 'help' && <HelpTab />}
        {tab === 'plugins' && <PluginsTab />}
        {tab === 'about' && <AboutTab />}
        {tab === 'engines' && <EnginesTab />}
        {tab === 'hardware' && <HardwareTab />}
        {tab === 'models' && <ModelsTab />}
        {tab === 'shortcuts' && <ShortcutsTab />}
        {tab === 'midi' && <MidiTab />}
        {tab === 'mcp' && <McpTab />}
      </div>
    </div>
  )
}

const sectionStyle: React.CSSProperties = { fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', borderBottom: '1px solid var(--border)', paddingBottom: 10 }
const labelStyle: React.CSSProperties = { display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }
const inputStyle: React.CSSProperties = { width: '100%', maxWidth: 400, background: 'var(--bg-secondary)', border: '1px solid var(--border)', color: 'var(--text-primary)', borderRadius: 6, padding: '8px 10px', fontSize: 13 }
const smallBtnStyle: React.CSSProperties = { padding: '6px 12px', background: 'var(--bg-secondary)', border: '1px solid var(--border)', color: 'var(--text-secondary)', borderRadius: 5, cursor: 'pointer', fontSize: 11 }

// About: what the project is, where it lives, and a friendly ask for a GitHub star
const HELP_PAGES: Array<[string, string, string]> = [
  ['Studio', 'Studio', 'Tracks, clips, automation, effects, recording'],
  ['Piano-Roll', 'Piano Roll', 'Drawing, moving and quantizing notes, MIDI recording'],
  ['Create-Music', 'Create Music', 'Songs, loops and remixes with AI, all parameters'],
  ['Settings', 'Settings', 'Every tab explained'],
  ['Installation-and-Setup', 'Installation and Setup', 'Install, AI engines, uninstall, where files are stored'],
  ['Keyboard-Shortcuts', 'Keyboard Shortcuts', 'Ableton and Cubase layout'],
  ['Feedback-and-Troubleshooting', 'Feedback and Troubleshooting', 'Report a problem, common questions']
]

function HelpTab(): React.ReactElement {
  const open = (page: 'wiki' | `wiki/${string}`): void => { void window.api.shell.openProject(page) }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 640 }}>
      <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>{tr('Help')}</div>
      <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
        {tr('The manual is the project wiki on GitHub: every menu of the app with all its options, each described in detail. It opens in your web browser.')}
      </div>
      <div><button className="btn btn-primary" onClick={() => open('wiki')}>{tr('Open the Help (wiki)')}</button></div>
      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>{tr('Go straight to a page')}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {HELP_PAGES.map(([page, name, what]) => (
          <button key={page} className="btn btn-ghost" style={{ textAlign: 'left', display: 'flex', gap: 10 }} onClick={() => open(`wiki/${page}`)}>
            <b>{tr(name)}</b><span style={{ color: 'var(--text-muted)' }}>{tr(what)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function AboutTab(): React.ReactElement {
  const link = (page: 'home' | 'releases' | 'issues' | 'newIssue' | 'discussions' | 'donate' | 'coffee', text: string, primary = false): React.ReactElement => (
    <button className={`btn ${primary ? 'btn-primary' : 'btn-ghost'}`} onClick={() => void window.api.shell.openProject(page)}>{text}</button>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 640 }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <img src={logo} alt="AI Music Studio" style={{ width: 84, height: 84, borderRadius: 18 }} />
        <div>
          <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--text-primary)' }}>{tr('AI Music Studio')}</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{tr('Version')} {__APP_VERSION__} {tr('· free and open source (GPL-3.0)')}</div>
        </div>
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
        {tr('AI Music Studio is a free music studio for Windows: a DAW with Studio, mixer and piano roll, and AI music\n        generation that runs on your own computer. Describe a style, write lyrics and make songs or seamless loops,\n        without a cloud service or a subscription. Your music and lyrics stay on your PC.')}
      </div>
      <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--accent)', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{tr('⭐ Do you like AI Music Studio?')}</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {tr('Give it a star on GitHub. It takes a second (with a free GitHub account), helps other musicians find the\n          project and shows that it is worth working on.')}
        </div>
        <div>{link('home', '⭐ Star on GitHub', true)}</div>
      </div>
      <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-mid)', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{tr('❤ Support the project')}</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {tr('AI Music Studio is free and stays free. If it is useful to you, a small donation helps to keep it going:\n          new features, more AI models and code signing for the installer.')}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {link('donate', '❤ Donate with PayPal', true)}
          {link('coffee', '☕ Buy me a coffee', true)}
        </div>
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
        {tr('Optional song model:')} <a href="https://acemusic.ai" target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>ACE Music</a> (ACE Music v1 Flash, Community License).
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
        {tr('Whether you may use your songs and loops commercially depends on the model that made them (some are non-commercial only). You are responsible for holding the rights you need; AI Music Studio is not liable for tracks made or published without them.')} <a href="https://github.com/pierrecinema/ai-music-studio/wiki/Rights-on-Your-Tracks" target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>{tr('Rights on your tracks')}</a>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {link('home', 'Project page')}
        {link('releases', 'All versions')}
        {link('newIssue', 'Report a problem')}
        {link('issues', 'Known issues')}
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('github.com/pierrecinema/ai-music-studio')}</div>
    </div>
  )
}
