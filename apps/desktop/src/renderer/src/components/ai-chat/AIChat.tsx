import { tr } from '../../i18n/tr'
import React, { useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useAIStore } from '../../stores/ai.store'
import { useAssistant } from '../../stores/assistant.store'
import { Conversation } from './Conversation'
import { ProviderSwitch } from './ProviderSwitch'

interface AIChatProps {
  compact?: boolean
}

export function AIChat({ compact = false }: AIChatProps): React.ReactElement {
  const { t } = useTranslation()
  const messages = useAIStore((s) => s.messages)
  const isThinking = useAIStore((s) => s.isThinking)
  const stop = useAssistant((s) => s.stop)
  const [input, setInput] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const send = (): void => { if (useAssistant.getState().send(input)) setInput('') }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  const SUGGESTIONS = [
    t('aiChat.suggestions.1'),
    t('aiChat.suggestions.2'),
    t('aiChat.suggestions.3'),
    t('aiChat.suggestions.4'),
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg-secondary)' }}>
      {/* Header */}
      <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 16 }}>✦</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{t('aiChat.title')}</span>
        <div style={{ flex: 1 }} />
        <ProviderSwitch />
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflow: 'auto', padding: '10px 10px' }}>
        {messages.length === 0 && (
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, textAlign: 'center' }}>
              {tr('AI music assistant ready. Try:')}
            </div>
            {SUGGESTIONS.map((s, i) => (
              <div
                key={i}
                onClick={() => { setInput(s); inputRef.current?.focus() }}
                style={{ fontSize: 11, color: 'var(--text-secondary)', background: 'var(--bg-primary)', borderRadius: 6, padding: '7px 10px', marginBottom: 5, cursor: 'pointer', border: '1px solid var(--border)' }}
              >
                {s}
              </div>
            ))}
          </div>
        )}
        <Conversation />
      </div>

      {/* Input */}
      <div style={{ padding: '8px 10px', borderTop: '1px solid var(--border)', display: 'flex', gap: 6 }}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('aiChat.placeholder')}
          rows={2}   // two lines: the placeholder is cut off in the narrow panel in some languages (#264)
          style={{
            flex: 1,
            background: 'var(--bg-primary)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            color: 'var(--text-primary)',
            padding: '7px 10px',
            fontSize: 12,
            resize: 'none',
            fontFamily: 'inherit',
            lineHeight: 1.4
          }}
        />
        <button
          onClick={isThinking && !input.trim() ? stop : send}
          disabled={!isThinking && !input.trim()}
          title={!isThinking ? undefined : input.trim() ? tr('Send as soon as the AI is done') : tr('Stop')}
          style={{
            width: 32,
            height: 32,
            alignSelf: 'flex-end',
            background: isThinking || input.trim() ? 'var(--accent)' : 'var(--bg-hover)',
            border: 'none',
            borderRadius: 6,
            cursor: isThinking || input.trim() ? 'pointer' : 'not-allowed',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: isThinking && !input.trim() ? 12 : 16
          }}
        >
          {isThinking && !input.trim() ? '■' : '↑'}
        </button>
      </div>
    </div>
  )
}
