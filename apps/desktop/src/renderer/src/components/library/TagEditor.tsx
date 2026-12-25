import React, { useRef, useState } from 'react'
import { tr, trf } from '../../i18n/tr'
import { cleanTag, forgetTag, joinTags, offeredTags, rememberTags, rememberedTags } from '../../lib/tagMemory'

const MOST = 20                                          // the backend keeps as many (services/library.py)
const box: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, padding: '2px 8px', borderRadius: 6, border: '1px solid var(--border-mid)', background: 'var(--bg-hover)', color: 'var(--text-secondary)', cursor: 'pointer' }
const cross: React.CSSProperties = { background: 'none', border: 'none', padding: 0, color: 'inherit', cursor: 'pointer', fontSize: 11, lineHeight: 1, opacity: 0.75 }

/** The tags of one song as boxes, and below them every tag used before. Each change is saved at once. */
export function TagEditor({ tags, inUse, onSave, onClose }: {
  tags: string[]; inUse: string[]; onSave: (tags: string[]) => Promise<void>; onClose: () => void
}): React.ReactElement {
  const [own, setOwn] = useState(() => joinTags(tags, []))
  const [typed, setTyped] = useState('')
  const [known, setKnown] = useState(rememberedTags)
  const last = useRef<Promise<void>>(Promise.resolve())    // one after the other, so an older list never overwrites a newer one
  const change = (next: string[]): void => { setOwn(next); last.current = last.current.then(() => onSave(next)) }
  const add = (text: string): void => {
    const news = joinTags(text.split(','), []).filter((t) => !own.includes(t)).slice(0, Math.max(0, MOST - own.length))
    setTyped('')
    if (!news.length) return
    rememberTags(news); setKnown(rememberedTags())
    change([...own, ...news])
  }
  const remove = (t: string): void => { rememberTags([t]); setKnown(rememberedTags()); change(own.filter((x) => x !== t)) }
  const used = joinTags(inUse, [], Infinity)
  const offered = offeredTags([...used, ...known], own, typed)
  const stay = (e: React.MouseEvent): void => e.preventDefault()       // a click on a box leaves the cursor in the field

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '4px 0' }}>
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
        {own.map((t) => (
          <span key={t} style={{ ...box, background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff', cursor: 'default' }}>
            {t}<button type="button" style={cross} aria-label={trf('Remove the tag "{tag}"', { tag: t })} title={trf('Remove the tag "{tag}"', { tag: t })} onMouseDown={stay} onClick={() => remove(t)}>✕</button>
          </span>
        ))}
        <input autoFocus value={typed} maxLength={200} disabled={own.length >= MOST} placeholder={tr('New tag, then Enter')} style={{ width: 170, fontSize: 11 }}
          onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setTyped(e.target.value))}
          onBlur={() => add(typed)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { if (cleanTag(typed)) add(typed); else onClose() }
            if (e.key === 'Escape') { setTyped(''); onClose() }
            if (e.key === 'Backspace' && !typed && own.length) remove(own[own.length - 1])
          }} />
        <button type="button" className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 9px' }} onMouseDown={stay} onClick={() => { add(typed); onClose() }}>{tr('Done')}</button>
      </div>
      {offered.length > 0 && own.length < MOST && (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', maxHeight: 110, overflowY: 'auto' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tr('Used before:')}</span>
          {offered.map((t) => (
            <span key={t} style={{ ...box, padding: 0, gap: 0 }}>
              <button type="button" style={{ ...cross, padding: '3px 8px', opacity: 1 }} title={tr('Click: add this tag to the song')} onMouseDown={stay} onClick={() => add(t)}>+ {t}</button>
              {!used.includes(t) && <button type="button" style={{ ...cross, padding: '3px 7px 3px 0' }} aria-label={trf('Forget the tag "{tag}"', { tag: t })} title={trf('Forget the tag "{tag}"', { tag: t })}
                onMouseDown={stay} onClick={() => { forgetTag(t); setKnown(rememberedTags()) }}>✕</button>}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
