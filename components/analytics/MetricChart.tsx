'use client'
// Line or bar chart with the value axis on the right (MacroFactor style). Plain SVG, no library.
import { formatDateOnly } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'

export interface ChartPoint { date: string; value: number }

const W = 340, H = 210
const PAD = { l: 8, r: 46, t: 12, b: 26 }

const dayNum = (ymd: string) => Math.round(Date.parse(`${ymd.slice(0, 10)}T12:00:00Z`) / 86_400_000)

function niceTicks(min: number, max: number, n = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1]
  if (max - min < 1e-9) { max = min + 1 }
  const raw = (max - min) / n
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) ?? raw
  const start = Math.floor(min / step) * step
  const out: number[] = []
  for (let v = start; v < max + step; v += step) { out.push(Math.round(v * 1e6) / 1e6); if (out.length > 8) break }
  return out
}

export function MetricChart({ points, mode = 'line', tone = 'text-pu', format, from, to, className }: {
  points: ChartPoint[]; mode?: 'line' | 'bars'; tone?: string; format?: (v: number) => string
  from: string; to: string; className?: string
}) {
  const fmt = format ?? ((v: number) => String(Math.round(v * 10) / 10))
  if (!points.length) {
    return <div className={cn('h-[210px] grid place-items-center text-sm text-mu text-center px-6', className)}>Sin datos en este rango</div>
  }
  const vals = points.map(p => p.value)
  let lo = mode === 'bars' ? 0 : Math.min(...vals), hi = Math.max(...vals)
  if (mode === 'line') { const pad = (hi - lo || Math.abs(hi) || 1) * 0.15; lo -= pad; hi += pad }
  const ticks = niceTicks(lo, hi)
  const yMin = mode === 'bars' ? 0 : ticks[0], yMax = ticks[ticks.length - 1]
  const x0 = dayNum(from), x1 = Math.max(dayNum(to), x0 + 1)
  const pw = W - PAD.l - PAD.r, ph = H - PAD.t - PAD.b
  const X = (d: string) => PAD.l + ((dayNum(d) - x0) / (x1 - x0)) * pw
  const Y = (v: number) => PAD.t + ph - ((v - yMin) / (yMax - yMin || 1)) * ph
  const sorted = [...points].sort((a, b) => (a.date < b.date ? -1 : 1))
  const barW = Math.max(1.5, Math.min(14, (pw / Math.max(1, x1 - x0 + 1)) * 0.7))
  const label = (d: string) => formatDateOnly(d.slice(0, 10), { day: 'numeric', month: 'short' })

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn('w-full h-auto', tone, className)} role="img" aria-label="Gráfico">
      {ticks.map(t => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={Y(t)} y2={Y(t)} className="stroke-t/10" strokeDasharray="3 4" strokeWidth={1} />
          <text x={W - PAD.r + 6} y={Y(t) + 3.5} className="fill-mu" style={{ fontSize: 10 }}>{fmt(t)}</text>
        </g>
      ))}
      {mode === 'bars'
        ? sorted.map(p => (
            <rect key={p.date} x={X(p.date) - barW / 2} width={barW} y={Y(p.value)} height={Math.max(p.value > 0 ? 2 : 0, PAD.t + ph - Y(p.value))} rx={Math.min(2, barW / 2)} className="fill-current" />
          ))
        : <>
            <polyline points={sorted.map(p => `${X(p.date)},${Y(p.value)}`).join(' ')} fill="none" className="stroke-current" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
            {sorted.length <= 40 && sorted.map(p => <circle key={p.date + p.value} cx={X(p.date)} cy={Y(p.value)} r={3.6} className="fill-p stroke-current" strokeWidth={2} />)}
          </>}
      <text x={PAD.l} y={H - 6} className="fill-mu" style={{ fontSize: 10 }}>{label(from)}</text>
      <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-mu" style={{ fontSize: 10 }}>{label(to)}</text>
    </svg>
  )
}
