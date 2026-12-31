import React from 'react'
import { tr } from '../../../i18n/tr'
import './hw.css'

/** A rack faceplate: ears with screws, a title and chips (presets, switches) in the header, the controls in the body.
 *  `about`: what the unit does, shown when the mouse is over its name. */
export function Plate({ title, about, chips, children, columns, collapsed, onToggle, summary }: { title: string; about?: string; chips?: React.ReactNode; children: React.ReactNode; columns?: string; collapsed?: boolean; onToggle?: () => void; summary?: string }): React.ReactElement {
  return (
    <div className="hw-plate">
      <div className="hw-ear l"><span className="hw-screw" /><span className="hw-screw" /></div>
      <div className="hw-ear r"><span className="hw-screw" /><span className="hw-screw" /></div>
      <div className="hw-head" style={collapsed ? { borderBottom: 'none' } : undefined}>
        <span className="hw-title" style={{ cursor: onToggle ? 'pointer' : undefined }} title={[about, onToggle ? `${tr('Click')}: ${collapsed ? tr('Open') : tr('Minimize')}` : ''].filter(Boolean).join('\n\n') || undefined} onClick={onToggle}>{onToggle ? (collapsed ? '▸ ' : '▾ ') : ''}{title}</span>{collapsed && summary ? <span className="hw-sum">{summary}</span> : null}{chips}
      </div>
      {!collapsed && <div className="hw-body" style={{ gridTemplateColumns: columns ?? '1fr 330px 1fr' }}>{children}</div>}
    </div>
  )
}
