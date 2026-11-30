import type { CSSProperties, ReactNode } from 'react'
import type { LicenseResult } from '@easy-candle/easychart-core/license'

const OVERLAY_STYLE: CSSProperties = {
  position: 'absolute',
  inset: 0,
  zIndex: 50,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: 16,
  textAlign: 'center',
  background: 'rgba(9, 9, 11, 0.82)',
  backdropFilter: 'blur(3px)',
  color: '#e4e4e7',
  fontFamily: 'system-ui, sans-serif'
}

/** Covers the chart (and blocks input) when the license check fails. */
export function LicenseOverlay({ result }: { result: LicenseResult }): ReactNode {
  return (
    <div style={OVERLAY_STYLE} role="alert" data-easychart-license={result.status}>
      <strong style={{ fontSize: 15 }}>EasyChart license required</strong>
      <span style={{ fontSize: 13, opacity: 0.75 }}>{result.message}</span>
    </div>
  )
}
