'use client'
// MacroFactor-style metric detail: icon tabs with underline, two big numbers, date range, chart, range chips, legend, explainer.
import { useMemo, useState } from 'react'
import { BigStat, InfoCard, RangeChips, rangeStart, type RangeKey } from '@/components/ui/kit'
import { MetricChart, type ChartPoint } from '@/components/analytics/MetricChart'
import { BarChart3, Dumbbell, Flame, LineChart, Trophy, Users } from '@/components/ui/icons'
import { formatDateOnly } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'

export type TabIcon = 'chart' | 'users' | 'barbell' | 'clock' | 'flame' | 'trophy'
const ICONS = { chart: BarChart3, users: Users, barbell: Dumbbell, clock: LineChart, flame: Flame, trophy: Trophy }

export interface DetailTab {
  key: string
  label: string
  icon: TabIcon
  unit: string
  points: ChartPoint[]
  mode: 'line' | 'bars'
  tone: string
  value: 'num' | 'time' | 'pct'
  /** What the two big numbers show for the selected range. */
  stats: 'record-high' | 'record-low' | 'avg-total' | 'avg-max'
  legend: string
}

export const fmtTime = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.round(Math.abs(s)) % 60).padStart(2, '0')}`
const round1 = (v: number) => Math.round(v * 10) / 10

function show(v: number, kind: DetailTab['value']): string {
  return kind === 'time' ? fmtTime(v) : String(round1(v))
}

export function MetricDetail({ tabs, today, info, defaultRange = '3m', children }: {
  tabs: DetailTab[]; today: string; info: { title: string; body: string }; defaultRange?: RangeKey; children?: React.ReactNode
}) {
  const [key, setKey] = useState(tabs[0]?.key ?? '')
  const [range, setRange] = useState<RangeKey>(defaultRange)
  const tab = tabs.find(t => t.key === key) ?? tabs[0]
  const start = rangeStart(range, today)

  const pts = useMemo(() => {
    if (!tab) return []
    return tab.points.filter(p => !start || p.date.slice(0, 10) >= start)
      .map(p => ({ date: p.date.slice(0, 10), value: p.value }))
      .sort((a, b) => (a.date < b.date ? -1 : 1))
  }, [tab, start])
  if (!tab) return null

  const from = start ?? pts[0]?.date ?? today
  const vals = pts.map(p => p.value)
  const sum = vals.reduce((s, v) => s + v, 0)
  const avg = vals.length ? sum / vals.length : 0
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '')
  const diff = vals.length > 1 ? vals[vals.length - 1] - vals[0] : null
  let a: { label: string; value: string; unit?: string }, b: { label: string; value: string; unit?: string }
  if (tab.stats === 'record-high' || tab.stats === 'record-low') {
    const best = vals.length ? (tab.stats === 'record-high' ? Math.max(...vals) : Math.min(...vals)) : null
    a = { label: 'Mejor', value: best === null ? '—' : show(best, tab.value), unit: best === null ? undefined : tab.unit }
    b = { label: 'Diferencia', value: diff === null ? '—' : `${sign(diff)}${show(Math.abs(diff), tab.value)}`, unit: diff === null ? undefined : tab.unit }
  } else {
    const avgUnit = tab.value === 'pct' ? '%' : `${tab.unit}/día`
    a = { label: 'Promedio', value: vals.length ? show(avg, tab.value) : '—', unit: vals.length ? avgUnit : undefined }
    b = tab.stats === 'avg-total'
      ? { label: 'Total', value: show(sum, tab.value), unit: tab.unit }
      : { label: 'Máximo', value: vals.length ? show(Math.max(...vals), tab.value) : '—', unit: vals.length ? (tab.value === 'pct' ? '%' : tab.unit) : undefined }
  }
  const rangeText = vals.length
    ? `${formatDateOnly(from, { day: 'numeric', month: 'short' })} – ${formatDateOnly(today, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : 'Sin datos en este rango'
  const yFmt = tab.value === 'time' ? fmtTime : undefined

  return (
    <div className="flex flex-col gap-4">
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Métrica" className="flex border-b border-[var(--ln)] overflow-x-auto [scrollbar-width:none]">
          {tabs.map(t => {
            const Icon = ICONS[t.icon], on = t.key === tab.key
            return (
              <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => setKey(t.key)}
                className={cn('flex-1 min-w-[88px] h-12 px-3 flex items-center justify-center gap-2 text-[15px] border-b-2 -mb-px transition-colors whitespace-nowrap',
                  on ? 'border-t text-t font-medium' : 'border-transparent text-mu hover:text-t')}>
                <Icon size={18} aria-hidden /> {t.label}
              </button>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 px-1">
        <BigStat label={a.label} value={a.value} unit={a.unit} />
        <BigStat label={b.label} value={b.value} unit={b.unit} />
      </div>
      <p className="text-sm text-mu px-1 -mt-2">{rangeText}</p>

      <div className="rounded-2xl bg-p p-3">
        <MetricChart points={pts} mode={tab.mode} tone={tab.tone} format={yFmt} from={from} to={today} />
      </div>
      <RangeChips value={range} onChange={setRange} />

      <div className="rounded-2xl bg-p p-4 flex items-center gap-3">
        <span className={cn('size-3 rounded-full bg-current flex-shrink-0', tab.tone)} aria-hidden />
        <span className="flex-1 min-w-0 text-[15px] truncate">{tab.legend}</span>
        <span className="text-sm text-mu flex-shrink-0">{pts.length} {pts.length === 1 ? 'punto' : 'puntos'}</span>
      </div>

      <InfoCard title={info.title}>{info.body}</InfoCard>
      {children}
    </div>
  )
}
