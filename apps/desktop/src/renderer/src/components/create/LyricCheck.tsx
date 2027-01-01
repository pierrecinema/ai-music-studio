import React, { useMemo, useState } from 'react'
import { checkLyrics, fillPart, isRap, writeAs, type LyricHint } from '../../lib/lyricCheck'
import { autoStructure } from '../../lib/lyrics'
import { tr, trf } from '../../i18n/tr'

/** One line under the lyrics: fine, or how many hints; a click opens them. Every hint shows its line, most can be put right with one click. */
export default function LyricCheck({ lyrics, prompt, language, seconds, onLyrics, onSeconds, field }: {
  lyrics: string; prompt: string; language: string; seconds: number | null
  onLyrics: (v: string) => void; onSeconds: (s: number) => void; field: React.RefObject<HTMLTextAreaElement>
}): React.ReactElement | null {
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState<string[]>([])            // hints the user does not want to see again
  const key = (h: LyricHint): string => h.kind === 'say' ? `say ${h.word.toLowerCase()}` : 'line' in h ? `${h.kind} ${lyrics.split('\n')[h.line]}` : h.kind
  const hints = useMemo(() => checkLyrics(lyrics, { seconds, language, rap: isRap(prompt, lyrics) }), [lyrics, prompt, language, seconds])
    .filter((h) => !done.includes(key(h)))
  if (!lyrics.trim()) return null

  const show = (line: number): void => {
    const el = field.current
    if (!el) return
    const lines = lyrics.split('\n'), from = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0)
    el.focus()
    el.setSelectionRange(from, from + lines[line].length)
    // the coloured copy of the text beside the field knows where a line is, also below lines that take several rows
    const row = el.previousElementSibling?.children[line] as HTMLElement | undefined
    el.scrollTop = Math.max(0, (row ? row.offsetTop : line * 19) - el.clientHeight / 2)
  }
  const text = (h: LyricHint): string => {
    switch (h.kind) {
      case 'long': return trf('Too much text for {s} seconds: words or whole parts may be left out. About {f} seconds would fit.', { s: h.seconds, f: h.fit })
      case 'short': return trf('Little text for {s} seconds: there will be long stretches without singing, or lines are repeated.', { s: h.seconds })
      case 'untagged': return tr('The text has no parts like [Verse] and [Chorus]: with them the song gets a clearer structure.')
      case 'empty': return trf('[{n}] has no words: the music model does not repeat the text by itself.', { n: h.name })
      case 'uneven': return tr('This line is much longer than the others of its part: it may be sung in a hurry.')
      case 'say': return h.why === 'two' ? trf('“{w}” can be sung in two ways. Write it as it should sound:', { w: h.word })
        : h.why === 'letters' ? trf('“{w}” may be sung as one word. Spelled out:', { w: h.word })
          : h.say.length ? trf('“{w}” is safer in words:', { w: h.word }) : trf('“{w}” is safer in words, as it should be sung.', { w: h.word })
    }
  }
  const fixes = (h: LyricHint): Array<{ label: string; run: () => void }> => {
    if (h.kind === 'long' && h.fit > h.seconds) return [{ label: trf('Set {f} s', { f: h.fit }), run: () => onSeconds(h.fit) }]
    if (h.kind === 'untagged') return [{ label: tr('Auto structure'), run: () => onLyrics(autoStructure(lyrics)) }]
    if (h.kind === 'empty' && h.copy) return [{ label: tr('Copy the words in'), run: () => onLyrics(fillPart(lyrics, h.line, h.copy!)) }]
    if (h.kind === 'say') return h.say.map((s) => ({ label: s.like ? `${s.text} (${trf('like {w}', { w: s.like })})` : s.text,
      run: () => { onLyrics(writeAs(lyrics, h.word, s.text)); setDone((d) => [...d, key(h)]) } }))
    return []
  }
  const chip: React.CSSProperties = { fontSize: 10.5, padding: '1px 8px', whiteSpace: 'nowrap' }
  // too much text costs whole parts of the song: that is always seen, the smaller hints are behind the triangle
  const first = hints.filter((h) => h.kind === 'long'), rest = hints.filter((h) => h.kind !== 'long')
  const row = (h: LyricHint, strong = false): React.ReactElement => (
      <div key={key(h)} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, color: strong ? 'var(--yellow)' : 'var(--text-secondary)', fontWeight: strong ? 600 : undefined }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        {'line' in h && <button className="btn btn-ghost" style={chip} title={tr('Show this line')} onClick={() => show(h.line)}>{trf('Line {n}', { n: h.line + 1 })}</button>}
        <span>{text(h)}</span>
        {fixes(h).map((f) => <button key={f.label} className="btn btn-ghost" style={{ ...chip, color: 'var(--accent-light)' }} onClick={f.run}>{f.label}</button>)}
        </div>
        <button className="btn btn-ghost" style={chip} title={tr('Hide this hint')} aria-label={tr('Hide this hint')} onClick={() => setDone((d) => [...d, key(h)])}>×</button>
      </div>
  )
  return (
    <div style={{ borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', flexShrink: 0, fontSize: 11 }}>
      {first.map((h) => <div key="long" role="status" style={{ padding: '6px 14px 2px' }}>{row(h, true)}</div>)}
      {(rest.length > 0 || !first.length) && <button onClick={() => setOpen(!open)} disabled={!rest.length} aria-expanded={open && !!rest.length}
        title={tr('Checks before the song is made: does the text fit the length, parts without words, very long lines and words that may be sung wrong. These are only hints.')}
        style={{ display: 'flex', gap: 6, width: '100%', padding: '5px 14px', border: 'none', background: 'none', textAlign: 'left', fontSize: 11, cursor: rest.length ? 'pointer' : 'default', color: rest.length ? 'var(--yellow)' : 'var(--text-muted)' }}>
        <span>{rest.length ? (open ? '▾' : '▸') : '✓'}</span>
        <span>{tr('Lyrics check')}: {!rest.length ? tr('all fine') : rest.length === 1 ? tr('1 hint') : trf('{n} hints', { n: rest.length })}</span>
      </button>}
      {open && rest.length > 0 && (
        <div style={{ maxHeight: 150, overflowY: 'auto', padding: '0 14px 6px', display: 'grid', gap: 4 }}>
          {rest.map((h) => row(h))}
        </div>
      )}
    </div>
  )
}
