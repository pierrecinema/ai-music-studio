import { tr, trf } from '../../i18n/tr'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { serverText } from '../../lib/aiErrors'
import { AI_PROVIDERS, isSetUp, type AIOffer, type AIProvider, type AIProviderInfo } from '../../lib/aiProviders'
import { modelFor, useAIStore } from '../../stores/ai.store'

// everything that costs nothing first, each group in a frame of its own
const OFFERS: Array<{ offer: AIOffer; title: string; note: string }> = [
  { offer: 'free', title: 'With a free key', note: 'Creating the key costs nothing. Each service has limits per minute, day or month.' },
  { offer: 'pc', title: 'On this PC, no key', note: 'Runs without internet and without limits, but needs a fast computer.' },
  { offer: 'trial', title: 'With a starting credit', note: 'Free only at first or only with some plans, then paid.' },
  { offer: 'paid', title: 'Paid (your own key)', note: 'You pay the service for what you use.' }
]
const FREE: AIOffer[] = ['free', 'pc']
const CUSTOM = '__custom__'

/** Settings → AI: every service one below the other, with its key, the page to create one, and a mark when it is set up. */
export function AiTab({ sectionStyle }: { sectionStyle: React.CSSProperties }): React.ReactElement {
  const { t } = useTranslation()
  const s = useAIStore()
  const ready = AI_PROVIDERS.filter((p) => isSetUp(p.id, s)).length
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={sectionStyle}>{t('settings.ai')}</div>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: 820 }}>
        {tr('Save the keys of as many services as you like and switch between them in the AI assistant at any time. The keys stay on this computer.')}{' '}
        <b style={{ color: 'var(--text-primary)' }}>{trf('Set up: {n}', { n: ready })}</b>
      </div>
      {OFFERS.map(({ offer, title, note }) => (
        <section key={offer} data-offer={offer} style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 844, padding: 12, borderRadius: 10, border: `1px solid ${FREE.includes(offer) ? 'color-mix(in srgb, var(--green) 55%, transparent)' : 'var(--border-mid)'}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.05em', padding: '3px 8px', borderRadius: 6, color: FREE.includes(offer) ? '#fff' : 'var(--text-secondary)', background: FREE.includes(offer) ? 'var(--green)' : 'var(--bg-elevated)' }}>
              {tr(FREE.includes(offer) ? 'FREE' : offer === 'trial' ? 'CREDIT' : 'PAID')}</span>
            <b style={{ fontSize: 14, color: 'var(--text-primary)' }}>{tr(title)}</b>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tr(note)}</span>
          </div>
          {AI_PROVIDERS.filter((p) => p.offer === offer).map((p) => <ProviderRow key={p.id} p={p} />)}
        </section>
      ))}
    </div>
  )
}

function ProviderRow({ p }: { p: AIProviderInfo }): React.ReactElement {
  const s = useAIStore()
  const [show, setShow] = useState(false)
  const [check, setCheck] = useState<{ state: 'idle' | 'busy' | 'ok' | 'bad'; text?: string }>({ state: 'idle' })
  const [found, setFound] = useState<string[]>([])
  const key = s.keys[p.id] ?? '', up = isSetUp(p.id, s), used = s.provider === p.id, pc = p.offer === 'pc'
  const baseUrl = p.id === 'custom' ? s.customUrl : s.localUrl
  const runCheck = async (): Promise<void> => {
    setCheck({ state: 'busy' })
    try {
      const m = modelFor(s, p.id)
      const { models, answer } = await api.ai.models({ provider: p.id, apiKey: pc ? 'local' : key.trim(), baseUrl, model: m })
      setFound(models)
      const known = !models.length || models.includes(m)
      if (answer) {              // what the model itself says counts: some services leave one out of their list that answers
        setCheck(answer.ok ? { state: 'ok', text: trf('It works: {n} models, "{m}" answers after {s} s', { n: models.length, m, s: answer.seconds ?? 0 }) }
          : { state: 'bad', text: `${trf('The key is right, but the model "{m}" gives no answer. Choose another one.', { m })} ${serverText(answer.error ?? '')}` })
      } else setCheck({ state: known ? 'ok' : 'bad', text: known ? trf('It works: {n} models', { n: models.length }) : trf('It works, but the model "{m}" is not offered. Choose another one.', { m }) })
      if (pc) s.setPcUsed(p.id, true)
    } catch (e) {
      setCheck({ state: 'bad', text: e instanceof Error ? e.message : String(e) })
    }
  }
  return (
    <div data-provider={p.id} style={{
      display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 8, background: 'var(--bg-secondary)',
      border: `1px solid ${used ? 'var(--accent)' : 'var(--border)'}`
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span title={up ? tr('Set up') : tr('Not set up yet')} style={{
          width: 18, height: 18, borderRadius: '50%', flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 800, color: up ? '#fff' : 'transparent', background: up ? 'var(--green)' : 'transparent',
          border: up ? 'none' : '2px solid var(--border-mid)'
        }}>✓</span>
        <b style={{ fontSize: 13, color: 'var(--text-primary)' }}>{tr(p.name)}</b>
        <span style={{ fontSize: 11, color: up ? 'var(--green)' : 'var(--text-muted)' }}>{up ? tr('Set up') : tr('Not set up yet')}</span>
        <span style={{ flex: 1 }} />
        {p.keyUrl && <a href={p.keyUrl} target="_blank" rel="noreferrer" title={p.keyUrl} style={{ fontSize: 12, color: 'var(--accent-light)', fontWeight: 600 }}>{tr('Create a key')} ↗</a>}
        <button className={used ? 'btn btn-primary' : 'btn btn-ghost'} style={{ fontSize: 11 }} disabled={!up && !pc} onClick={() => s.setProvider(p.id)}
          title={up || pc ? tr('The assistant answers with this AI') : tr('Enter a key first')}>{used ? tr('In use') : tr('Use this one')}</button>
      </div>
      {p.id === 'custom' && (
        <div style={{ display: 'flex' }}>
          <input value={s.customUrl} onChange={(e) => s.setCustomUrl(e.target.value.trim())} placeholder="https://…/v1" aria-label={tr('Address')} style={field} />
        </div>
      )}
      {p.id === 'local' && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <input value={s.localUrl} onChange={(e) => s.setLocalUrl(e.target.value.trim())} placeholder="http://127.0.0.1:1234/v1" aria-label={tr('Server address')} style={field} />
          {[['LM Studio', 'http://127.0.0.1:1234/v1'], ['KoboldCpp', 'http://127.0.0.1:5001/v1'], ['llama.cpp server', 'http://127.0.0.1:8080/v1']].map(([n, u]) => (
            <button key={n} className="btn btn-ghost" style={{ fontSize: 11, fontWeight: s.localUrl === u ? 700 : 400 }} onClick={() => s.setLocalUrl(u)}>{n}</button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {!pc && <>
          <input type={show ? 'text' : 'password'} value={key} autoComplete="off" spellCheck={false} aria-label={trf('Key for {name}', { name: p.name })}
            onChange={(e) => { s.setKey(p.id, e.target.value); setCheck({ state: 'idle' }) }} placeholder={p.keyHint ?? tr('Paste your key')} style={field} />
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setShow((v) => !v)}>{show ? tr('Hide') : tr('Show')}</button>
        </>}
        <ModelPicker id={p.id} models={p.models} found={found} />
        <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={check.state === 'busy' || (!pc && !key.trim())} onClick={() => void runCheck()}
          title={tr('Asks the service for its models, and the chosen model for one word.')}>{check.state === 'busy' ? '…' : tr('Check')}</button>
      </div>
      {check.text && <div style={{ fontSize: 11, color: check.state === 'ok' ? 'var(--green)' : 'var(--red)', lineHeight: 1.5, overflowWrap: 'anywhere' }}>{check.text}</div>}
      {p.note && <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>{tr(p.note)}</div>}
      {p.id === 'ollama' && <Steps steps={['Install Ollama from ollama.com (Windows installer).', 'Open a command prompt once and type: ollama pull llama3.2 (about 2 GB).', 'Keep Ollama running and choose the same model here.']} />}
      {p.id === 'local' && <Steps steps={[
        'Install LM Studio (lmstudio.ai) or KoboldCpp (github.com/LostRuins/koboldcpp, file koboldcpp.exe).',
        'Choose Vulkan as backend: it also runs on older AMD graphics cards (LM Studio: runtime "Vulkan llama.cpp"; KoboldCpp: preset "Use Vulkan"). Load a small GGUF model.',
        'Start the server (LM Studio: Developer → Start Server; KoboldCpp starts it by itself), then choose the address above.']} />}
    </div>
  )
}

const Steps = ({ steps }: { steps: string[] }): React.ReactElement => (
  <ol style={{ margin: '0 0 0 18px', padding: 0, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>{steps.map((x) => <li key={x}>{tr(x)}</li>)}</ol>
)

/** The models of the list, those the service named when the key was checked, or any other name typed in. */
function ModelPicker({ id, models, found }: { id: AIProvider; models: AIProviderInfo['models']; found: string[] }): React.ReactElement {
  const s = useAIStore()
  const value = modelFor(s, id)
  const listed = [...models, ...found.filter((f) => !models.some((m) => m.id === f)).map((f) => ({ id: f, label: '' }))]
  const [typed, setTyped] = useState(false)
  const free = typed || !listed.some((m) => m.id === value)
  return (
    <>
      {listed.length > 0 && (
        <select value={free ? CUSTOM : value} aria-label={tr('Model')} style={{ ...field, flex: '0 1 230px' }}
          onChange={(e) => { if (e.target.value === CUSTOM) setTyped(true); else { setTyped(false); s.setModel(id, e.target.value) } }}>
          {listed.map((m) => <option key={m.id} value={m.id}>{m.label ? tr(m.label) : m.id}</option>)}
          <option value={CUSTOM}>{tr('Other model ID…')}</option>
        </select>
      )}
      {free && <input value={s.models[id] ?? value} onChange={(e) => s.setModel(id, e.target.value.trim())} placeholder={tr('exact model ID')} aria-label={tr('exact model ID')} style={{ ...field, flex: '0 1 200px' }} />}
    </>
  )
}

const field: React.CSSProperties = {
  flex: '1 1 200px', minWidth: 0, maxWidth: 400, background: 'var(--bg-primary)', border: '1px solid var(--border)', color: 'var(--text-primary)',
  borderRadius: 6, padding: '7px 10px', fontSize: 12
}
