import { useMemo } from 'react'
import { qrMatrix } from '@/lib/utils/qr'

/** A QR as crisp SVG. Always dark on white with a quiet zone so every scanner reads it, in any theme. */
export function QrCode({ value, size = 240, label }: { value: string; size?: number; label?: string }) {
  const { path, n } = useMemo(() => {
    const m = qrMatrix(value)
    let d = ''
    m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + 4} ${y + 4}h1v1h-1z` }))
    return { path: d, n: m.length + 8 }
  }, [value])
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width={size} height={size} role="img" aria-label={label ?? 'Código QR'} shapeRendering="crispEdges"
      className="block rounded-2xl" style={{ background: '#fff' }}>
      <path d={path} fill="#000" />
    </svg>
  )
}
