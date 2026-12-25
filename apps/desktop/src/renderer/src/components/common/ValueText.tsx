// The value next to a slider or under a knob: click it and type a new one. Enter takes it, Escape leaves it as it was.
import React, { useRef, useState } from 'react'
import { tr } from '../../i18n/tr'

export function ValueText({ text, raw, parse, onSet, disabled = false, title, style, editWidth = 44 }: {
  text: string
  raw?: string                                   // what the field starts with (default: the text itself)
  parse: (typed: string) => number | null
  onSet: (v: number) => void
  disabled?: boolean
  title?: string
  style?: React.CSSProperties
  editWidth?: number
}): React.ReactElement {
  const [editing, setEditing] = useState(false)
  const done = useRef(false)
  const finish = (typed: string | null): void => {
    if (done.current) return
    done.current = true
    setEditing(false)
    const v = typed === null ? null : parse(typed)
    if (v !== null) onSet(v)
  }
  if (editing && !disabled) {
    return (
      <input type="text" data-value-input="1" autoFocus defaultValue={raw ?? text} onFocus={(e) => e.target.select()}
        onClick={(e) => { e.stopPropagation(); e.preventDefault() }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') finish(e.currentTarget.value)
          else if (e.key === 'Escape') finish(null)
        }}
        onBlur={(e) => finish(e.target.value)}
        style={{ width: editWidth, flexShrink: 0, boxSizing: 'border-box', fontSize: 10, padding: '0 3px', textAlign: 'right' }} />
    )
  }
  const hint = tr('Click: type a value')
  return (
    <span data-value-text="1" title={disabled ? title : title ? `${title} · ${hint}` : hint}
      onPointerDown={(e) => { if (!disabled) e.stopPropagation() }}
      onDoubleClick={(e) => e.stopPropagation()}
      // preventDefault: inside a label a click would go on to the slider
      onClick={(e) => { if (disabled) return; e.preventDefault(); e.stopPropagation(); done.current = false; setEditing(true) }}
      style={{ ...style, cursor: disabled ? 'default' : 'text' }}>{text}</span>
  )
}
