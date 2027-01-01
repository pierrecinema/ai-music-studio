import React, { useEffect, useRef, useState } from 'react'
import { masterPlayer } from '../../audio/master/player'
import { repair, setting, type Spot } from '../../audio/master/check'
import type { EditOp } from '../../audio/master/edit'
import { themeColor } from '../../lib/themeColor'
import { tr, trf } from '../../i18n/tr'

// "Check the song" (#428): the list of the spots that were found and, for the chosen one, what the problem is, how it can be
// put right, a small graph, and the proposal for just that spot. Nothing is changed before "Apply only here".

const COLOR = { 1: '#eac54f', 2: '#f05252' } as const
const time = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const hz = (f: number): string => (f < 950 ? `${Math.round(f / 10) * 10} Hz` : `${(Math.round(f / 100) / 10).toString()} kHz`)
const n1 = (v: number): string => Math.abs(v).toFixed(1)

interface Words { area: string; title: string; problem: string; fix: string; graph: string; control?: string }
function words(s: Spot): Words {
  const at = { a: time(s.start), b: time(Math.ceil(s.end)) }
  switch (s.kind) {
    case 'tone': {
      const f = s.hz ?? 1000, h = { hz: hz(f) }
      return {
        area: tr('Tone balance'),
        title: trf(f < 250 ? 'Too much at {hz}: booms' : f < 500 ? 'Too much at {hz}: sounds muffled' : f < 1200 ? 'Too much at {hz}: sounds like a box' : f < 5000 ? 'Too much at {hz}: sounds hard' : 'Too much at {hz}: sounds sharp', h),
        problem: trf('Here the song has {db} dB more at {hz} than in its other parts. That can cover other instruments or tire the ear. A single loud note or a solo can also be the reason: then leave it.', { ...h, db: n1(s.value) }),
        fix: trf('Turn down {hz} a little, only from {a} to {b}.', { ...h, ...at }),
        graph: tr('Sound here (colour) and in the whole song (grey)'), control: trf('Level at {hz}', h),
      }
    }
    case 'bass': return {
      area: tr('Bass and mono'), title: tr('The bass is wide and gets lost in mono'),
      problem: trf('In a club and on a phone, left and right are put together. The bass below 120 Hz loses {db} dB there because both sides partly cancel each other out.', { db: n1(s.value) }),
      fix: trf('Move the bass below 120 Hz to the middle, only from {a} to {b}.', at), graph: tr('Mono stability of the bass in the song'), control: tr('Width of the bass'),
    }
    case 'phase': return {
      area: tr('Phase'), title: tr('Parts of the sound get lost in mono'),
      problem: trf('Left and right work against each other here (correlation {c}). In mono, wide synths, choirs or effects become quiet or disappear.', { c: s.value.toFixed(2) }),
      fix: trf('Make the sound narrower, only from {a} to {b}.', at), graph: tr('Mono stability in the song'), control: tr('Stereo width'),
    }
    case 'level': return {
      area: tr('Loudness'), title: tr('This loud part is quieter than the loudest one'),
      problem: trf('From {a} to {b} the song is {db} LU quieter than in its loudest part. If both are meant to hit equally hard, this one sounds weak. If it is meant to build up, leave it.', { ...at, db: n1(s.value) }),
      fix: trf('Turn up this part, only from {a} to {b}.', at), graph: tr('Loudness in the song'), control: tr('Volume'),
    }
    case 'peak': return {
      area: tr('Peaks'), title: (s.count ?? 1) > 1 ? trf('{n} moments above 0 dB', { n: s.count ?? 1 }) : tr('A peak above 0 dB'),
      problem: trf('Between the samples the wave reaches {db} dB above 0. Some players and the conversion to MP3 or for streaming distort there, although the normal level meter shows nothing.', { db: n1(s.value) }),
      fix: tr('Turn down only these short moments. The rest stays as it is. The limiter at the end of the chain with a ceiling of −1 dB also prevents it.'), graph: tr('The wave at this moment'), control: tr('Highest peak'),
    }
    case 'click': return {
      area: tr('Clicks'), title: (s.count ?? 1) > 1 ? trf('{n} short clicks', { n: s.count ?? 1 }) : tr('A short click'),
      problem: tr('A few samples jump out of the wave. That happens at hard cuts or when the computer was too busy while recording. Listen first: a very short percussion sound can look like this too.'),
      fix: tr('Replace only these samples by the course of the sound around them (less than a thousandth of a second).'), graph: tr('The wave at this moment'),
    }
  }
}

function Num({ n, s, done }: { n: number; s: Spot; done: boolean }): React.ReactElement {
  return <span style={{ width: 20, height: 20, borderRadius: 10, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700,
    background: done ? '#3fb970' : COLOR[s.level], color: '#111' }}>{done ? '✓' : n}</span>
}

function Graph({ s }: { s: Spot }): React.ReactElement {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const draw = (): void => {
      const W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1
      if (!W) return
      cv.width = W * dpr; cv.height = H * dpr
      const c = cv.getContext('2d')!, g = s.graph, v = g.here, all = [...v, ...(g.usual ?? [])]
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      c.fillStyle = '#0e1014'; c.fillRect(0, 0, W, H)
      let lo = Math.min(...all), hi = Math.max(...all)
      if (s.kind === 'bass' || s.kind === 'phase') { lo = -1; hi = 1 }
      if (s.kind === 'tone') lo = Math.max(lo, hi - 50)
      if (s.kind === 'peak' || s.kind === 'click') { hi = Math.max(0.05, -lo, hi); lo = -hi }
      const pad = (hi - lo || 1) * 0.08
      const B = H - 14, y = (q: number): number => 2 + (B - 4) * (1 - (Math.max(lo, q) - lo + pad) / (hi - lo + 2 * pad)), x = (i: number): number => (v.length < 2 ? 0 : (i / (v.length - 1)) * W)
      const log = (f: number): number => (Math.log(f / g.from) / Math.log(g.to / g.from)) * W
      c.fillStyle = s.level === 2 ? 'rgba(240,82,82,0.22)' : 'rgba(234,197,79,0.2)'
      if (g.x === 'hz') c.fillRect(log(s.hz! * 0.84), 0, log(s.hz! * 1.19) - log(s.hz! * 0.84), B)
      else if (s.kind !== 'peak' && s.kind !== 'click') c.fillRect((s.start / g.to) * W, 0, Math.max(2, ((s.end - s.start) / g.to) * W), B)
      c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 1
      for (const q of s.kind === 'peak' ? [1, -1] : s.kind === 'level' || s.kind === 'tone' ? [] : [0]) { c.beginPath(); c.moveTo(0, y(q)); c.lineTo(W, y(q)); c.stroke() }
      const line = (d: number[], col: string, w: number): void => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); d.forEach((q, i) => (i ? c.lineTo(x(i), y(q)) : c.moveTo(x(i), y(q)))); c.stroke() }
      if (g.usual) line(g.usual, '#7c8591', 1.5)
      line(v, themeColor('--accent-light', '#9d5ff8'), 2)
      c.fillStyle = '#7c8591'; c.font = '10px system-ui'
      if (g.x === 'hz') for (const f of [50, 100, 250, 1000, 4000, 10000]) c.fillText(f < 1000 ? `${f}` : `${f / 1000}k`, Math.min(W - 16, log(f) - 6), H - 3)
      else { c.fillText(s.kind === 'peak' || s.kind === 'click' ? `${g.from.toFixed(2)} s` : '0:00', 2, H - 3); const e = s.kind === 'peak' || s.kind === 'click' ? `${g.to.toFixed(2)} s` : time(g.to); c.fillText(e, W - c.measureText(e).width - 2, H - 3) }
    }
    draw()
    const ob = new ResizeObserver(draw); ob.observe(cv)
    return () => ob.disconnect()
  }, [s])
  return <canvas ref={ref} style={{ width: '100%', height: 130, borderRadius: 6, display: 'block' }} />
}

const head: React.CSSProperties = { fontSize: 10.5, letterSpacing: 0.6, textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, margin: '0 0 5px' }

export function MasterCheck({ spots, done, left, sel, onSel, onApply, onTakeBack, onLeave, children }: {
  spots: Spot[] | null                        // null: still checking
  done: Set<string>                           // put right
  left: Set<string>                           // looked at and left as it is
  sel: string | null
  onSel: (id: string) => void
  onApply: (s: Spot, op: EditOp) => void
  onTakeBack: (s: Spot) => void
  onLeave: (s: Spot, v: boolean) => void
  children: React.ReactNode                   // the waveform
}): React.ReactElement {
  const [values, setValues] = useState<Record<string, number>>({})
  useEffect(() => () => { masterPlayer.setMono(false) }, [])
  const i = spots?.findIndex((s) => s.id === sel) ?? -1
  const s = i >= 0 ? spots![i] : null
  const set = s && setting(s), val = s && set ? values[s.id] ?? set.value : 0, w = s && words(s)
  const count = spots?.filter((x) => done.has(x.id) || left.has(x.id)).length ?? 0

  // a little before and after a very short spot, or there is nothing to hear
  const region = (x: Spot): { start: number; end: number } => {
    const [a, b] = x.show ?? [x.start, x.end], pad = Math.max(0, 1.2 - (b - a)) / 2
    return { start: Math.max(0, a - pad), end: Math.min(masterPlayer.duration, b + pad) }
  }
  const hearing = (x: Spot, mono: boolean): boolean => masterPlayer.playing && masterPlayer.loopOn && masterPlayer.mono === mono && Math.abs((masterPlayer.loop?.start ?? -1) - region(x).start) < 0.01
  const hear = (x: Spot, mono = false): void => {
    if (hearing(x, mono)) { masterPlayer.pause(); masterPlayer.setMono(false); return }
    onSel(x.id)
    masterPlayer.setMono(mono)
    masterPlayer.setLoop(region(x), true)
    void masterPlayer.play(region(x).start)
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(250px, 340px)', gap: 10, alignItems: 'start' }}>
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {children}
        {s && w && (
          <div style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: 12 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
              <Num n={i + 1} s={s} done={done.has(s.id)} /><b style={{ fontSize: 15 }}>{w.title}</b>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18, fontSize: 12.5, lineHeight: 1.55 }}>
              <div>
                <div style={head}>{tr('What is the problem?')}</div><div style={{ marginBottom: 14 }}>{w.problem}</div>
                <div style={head}>{tr('How you can fix it')}</div><div>{w.fix}</div>
              </div>
              <div><div style={head}>{w.graph}</div><Graph s={s} /></div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 14 }}>
              <button className="btn btn-ghost" onClick={() => hear(s)}>{hearing(s, false) ? '■' : '▶'} {tr('Hear the spot')}</button>
              <button className={`btn ${hearing(s, true) ? 'btn-primary' : 'btn-ghost'}`} title={tr('Left and right together, as on a phone or in a club. Only for listening.')} onClick={() => hear(s, true)}>{tr('Hear in mono')}</button>
              <span style={{ flex: 1 }} />
              {done.has(s.id) ? <>
                <span style={{ color: '#3fb970', fontSize: 12 }}>✓ {tr('Applied here')}</span>
                <button className="btn btn-ghost" onClick={() => onTakeBack(s)}>↶ {tr('Take back')}</button>
              </> : <>
                {set && w.control && (
                  <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: 12, color: 'var(--text-secondary)' }}>{w.control}
                    <input type="range" min={set.min} max={set.max} step={set.step} value={val} style={{ width: 110 }} onChange={(e) => setValues({ ...values, [s.id]: Number(e.target.value) })} />
                    <b style={{ minWidth: 52, color: 'var(--text-primary)' }}>{val > 0 && set.unit === 'dB' ? '+' : ''}{val} {set.unit}</b>
                  </label>
                )}
                <button className="btn btn-ghost" title={tr('Ticks the spot off without changing anything')} onClick={() => onLeave(s, !left.has(s.id))}>{left.has(s.id) ? '✓ ' : ''}{tr('Leave as it is')}</button>
                <button className="btn btn-primary" onClick={() => { onLeave(s, false); onApply(s, repair(s, val)) }}>{tr('Apply only here')}</button>
              </>}
            </div>
          </div>
        )}
      </div>
      <div style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', borderRadius: 8, overflow: 'hidden' }}>
        <div style={{ padding: '10px 12px', fontSize: 13 }}><b>{tr('Spots found')}</b>{spots && spots.length > 0 && <span style={{ color: 'var(--text-muted)' }}> {trf('{a} of {n} done', { a: count, n: spots.length })}</span>}</div>
        {!spots && <div style={{ padding: '4px 12px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>{tr('Listening through the song…')}</div>}
        {spots?.length === 0 && <div style={{ padding: '4px 12px 14px', fontSize: 12, lineHeight: 1.5, color: 'var(--text-secondary)' }}>✓ {tr('Nothing stands out: tone balance, bass in mono, phase, loudness, peaks and clicks are fine.')}</div>}
        {spots?.map((x, k) => {
          const t = words(x), ok = done.has(x.id) || left.has(x.id)
          return (
            <div key={x.id} role="button" tabIndex={0} onClick={() => onSel(x.id)} onKeyDown={(e) => { if (e.key === 'Enter') onSel(x.id) }}
              style={{ display: 'flex', gap: 10, padding: '9px 12px', borderTop: '1px solid var(--border-subtle)', cursor: 'pointer', fontSize: 12.5, lineHeight: 1.4, background: x.id === sel ? 'var(--accent-dim)' : undefined, opacity: ok && x.id !== sel ? 0.6 : 1 }}>
              <Num n={k + 1} s={x} done={ok} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ marginBottom: 2 }}><span style={{ fontFamily: 'monospace' }}>{time(x.show?.[0] ?? x.start)}</span> <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>{t.area}</span></div>
                {t.title}
              </div>
              <button className="btn btn-ghost" style={{ alignSelf: 'flex-start', padding: '1px 7px', fontSize: 11 }} title={tr('Hear the spot')} onClick={(e) => { e.stopPropagation(); hear(x) }}>{hearing(x, false) ? '■' : '▶'}</button>
            </div>
          )
        })}
        <div style={{ borderTop: '1px solid var(--border-subtle)', padding: '9px 12px', fontSize: 11, lineHeight: 1.5, color: 'var(--text-muted)' }}>
          {tr('Red: should be put right. Yellow: listen and decide. Nothing is changed by itself, and the original file stays as it is.')}
        </div>
      </div>
    </div>
  )
}
