import React, { useContext, useEffect, useRef } from 'react'
import { TARGETS, type Chain } from '../../../audio/master/chain'
import { masterPlayer } from '../../../audio/master/player'
import { tr, trf } from '../../../i18n/tr'
import { HwKnob } from './HwKnob'
import { aboutType } from '../../../lib/about'
import { Plate } from './Plate'
import { RackView } from './rackView'

// Master: the loudness (limiter with its "Louder" control and the ceiling) and the loudness goal, with the level display
// showing what comes out right now.

const SHORT: Record<string, string> = { streaming: 'Streaming −14', apple: 'Apple −16', loud: 'Club −9', broadcast: 'Broadcast −23', podcast: 'Podcast −16' }

function LevelDisplay(): React.ReactElement {
  const refs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)]
  const txt = [useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null)]
  useEffect(() => {
    let raf = 0
    const fmt = (v: number | undefined, dec = 1): string => (v !== undefined && Number.isFinite(v) ? v.toFixed(dec) : '–')
    const tick = (): void => {
      const r = masterPlayer.report, live = masterPlayer.playing && r
      const lim = masterPlayer.reduction.limiter < 1 ? -20 * Math.log10(masterPlayer.reduction.limiter) : 0
      const set = (i: number, frac: number, text: string): void => { if (refs[i].current) refs[i].current!.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`; if (txt[i].current) txt[i].current!.textContent = text }
      set(0, live ? (r!.shortTerm + 40) / 40 : 0, `${fmt(live ? r!.shortTerm : undefined)} LUFS`)
      set(1, live ? (r!.truePeak + 30) / 30 : 0, `${fmt(live ? r!.truePeak : undefined)} dBTP`)
      set(2, lim / 12, `−${fmt(lim)} dB`)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  const row = (i: number, label: string): React.ReactElement => (
    <div key={label} style={{ position: 'relative', zIndex: 1, marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#d1d5db' }}><span>{label}</span><b ref={txt[i]}>–</b></div>
      <div style={{ height: 14, background: 'rgba(255,255,255,.08)', borderRadius: 4, marginTop: 3, overflow: 'hidden' }}>
        <div ref={refs[i]} style={{ width: 0, height: '100%', background: 'repeating-linear-gradient(90deg, #22c55e 0 6px, transparent 6px 8px)' }} />
      </div>
    </div>
  )
  return (
    <div className="hw-display" style={{ width: 330, height: 215, padding: '16px 18px' }}>
      <div style={{ position: 'relative', zIndex: 1, fontSize: 11, letterSpacing: '.2em', color: '#9ca3af', textAlign: 'center', marginBottom: 10 }}>{tr('LEVEL')}</div>
      {row(0, tr('Short-term loudness'))}{row(1, tr('True peak'))}{row(2, tr('Limiter reduction'))}
    </div>
  )
}

export function MasterPlate({ chain, onChange, target, onTarget, onReachTarget, reaching, collapsed, onToggle, summary }: {
  chain: Chain; onChange: (c: Chain) => void; target: string; onTarget: (id: string) => void; onReachTarget: () => void; reaching: boolean; collapsed?: boolean; onToggle?: () => void; summary?: string
}): React.ReactElement {
  const before = useContext(RackView) === 'before'
  const t = TARGETS.find((x) => x.id === target) ?? TARGETS[0]
  return (
    <Plate collapsed={collapsed} onToggle={onToggle} summary={summary} title={tr('MASTER · LOUDNESS & LIMITER')} about={aboutType('limiter')} chips={<><span style={{ flex: 1 }} /><span className={`hw-chip${chain.limiter.on ? ' on' : ''}`} onClick={() => { if (!before) onChange({ ...chain, limiter: { ...chain.limiter, on: !chain.limiter.on } }) }}>{chain.limiter.on ? tr('Limiter on') : tr('Limiter off')}</span></>}>
      <div className="hw-grid">
        <HwKnob name={tr('Louder')} value={chain.louderDb} refv={0} min={-12} max={24} step={0.1} unit=" dB" lo="-12" hi="+24" onChange={(v) => onChange({ ...chain, louderDb: v })} hint="drives the song into the limiter: louder, without going over the ceiling" />
        <HwKnob name={tr('Ceiling')} value={chain.limiter.ceilingDb} refv={-1} min={-3} max={0} step={0.1} unit=" dBTP" lo="-3" hi="0" onChange={(v) => onChange({ ...chain, limiter: { ...chain.limiter, ceilingDb: v } })} hint="the highest peak allowed (true peak). −1 is safe for MP3 and AAC" />
        <HwKnob name={tr('Release')} value={chain.limiter.releaseMs} refv={120} min={10} max={500} step={5} unit=" ms" small log lo="10" hi="500" onChange={(v) => onChange({ ...chain, limiter: { ...chain.limiter, releaseMs: v } })} hint="how fast the limiter recovers" />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <LevelDisplay />
        <div className="hw-note" style={{ maxWidth: 300 }}>{trf('Goal: {l} LUFS. One click sets “Louder” so the song reaches it.', { l: t.lufs })}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <div className="hw-name" style={{ fontSize: 11, letterSpacing: '.14em', fontWeight: 800, color: '#e5e7eb' }}>{tr('GOAL')}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', maxWidth: 260 }}>
          {TARGETS.map((x) => <span key={x.id} className={`hw-chip${x.id === target ? ' on' : ''}`} title={tr(x.label)} onClick={() => { if (!before) onTarget(x.id) }}>{SHORT[x.id] ?? tr(x.label)}</span>)}
        </div>
        <button className="hw-btn on" disabled={reaching || before} onClick={onReachTarget}
          title={trf('Sets "Louder" (and the ceiling to {c} dBTP) so the song reaches {l} LUFS', { c: t.ceiling, l: t.lufs })}>{reaching ? tr('Measuring…') : trf('REACH {l} LUFS', { l: t.lufs })}</button>
      </div>
    </Plate>
  )
}
