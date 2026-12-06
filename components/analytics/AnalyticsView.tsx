'use client'
// Estadísticas: a grid of insight cards grouped by topic; each opens a detail (?m=<key>) with range chips.
import { useSearchParams } from 'next/navigation'
import { Topbar } from '@/components/layout/Topbar'
import { BigStat, InfoCard, InsightCard, SectionHeader, Sparkline } from '@/components/ui/kit'
import { MetricDetail, type DetailTab } from '@/components/analytics/MetricDetail'
import { Card } from '@/components/ui/Card'
import { cn } from '@/lib/utils/cn'
import type { Profile } from '@/lib/types/database'

export interface BreakdownRow { label: string; value: number; tone?: string }
export interface AnalyticsMetric {
  key: string
  group: string
  title: string
  period: string
  value: string
  unit?: string
  /** Mini chart on the card, oldest → newest. */
  spark?: number[]
  bars?: boolean
  tone: string
  /** Opens another screen instead of a detail. */
  href?: string
  detail?: { kind: 'chart'; tabs: DetailTab[]; info: { title: string; body: string } }
    | { kind: 'breakdown'; rows: BreakdownRow[]; info: { title: string; body: string } }
}

export function AnalyticsView({ profile, metrics, today, footer, emptyText }: {
  profile: Profile; metrics: AnalyticsMetric[]; today: string; footer?: React.ReactNode; emptyText?: string
}) {
  const open = useSearchParams().get('m')
  const current = open ? metrics.find(m => m.key === open && m.detail) : null

  if (current?.detail) {
    const d = current.detail
    const total = d.kind === 'breakdown' ? d.rows.reduce((s, r) => s + r.value, 0) : 0
    return (
      <>
        <Topbar title={current.title} profile={profile} backHref="/analytics" />
        <div className="p-4 lg:p-6 flex flex-col gap-4 max-w-3xl w-full mx-auto">
          {d.kind === 'chart'
            ? <MetricDetail tabs={d.tabs} today={today} info={d.info} />
            : (
              <>
                <BigStat label="Total" value={total} className="px-1" />
                <div className="rounded-2xl bg-p p-4 flex flex-col gap-3">
                  {d.rows.length === 0 ? <p className="text-sm text-mu">Aún no hay datos.</p> : d.rows.map(r => (
                    <div key={r.label} className="flex items-center gap-3">
                      <span className="w-28 text-[15px] truncate">{r.label}</span>
                      <span className="flex-1 h-2 rounded-full bg-p2 overflow-hidden">
                        <span className={cn('block h-full rounded-full bg-current', r.tone ?? 'text-ac')} style={{ width: `${total ? (r.value / total) * 100 : 0}%` }} />
                      </span>
                      <span className="w-8 text-right text-[15px] tabular-nums">{r.value}</span>
                    </div>
                  ))}
                </div>
                <InfoCard title={d.info.title}>{d.info.body}</InfoCard>
              </>
            )}
        </div>
      </>
    )
  }

  const groups = [...new Set(metrics.map(m => m.group))]
  return (
    <>
      <Topbar title="Estadísticas" profile={profile} />
      <div className="p-4 lg:p-6 flex flex-col gap-6 max-w-3xl w-full mx-auto">
        {metrics.length === 0 && <Card className="text-center py-12 text-mu text-sm">{emptyText ?? 'Aún no hay datos.'}</Card>}
        {groups.map(g => (
          <section key={g} className="flex flex-col gap-3">
            <SectionHeader title={g} />
            <div className="grid grid-cols-2 gap-3">
              {metrics.filter(m => m.group === g).map(m => (
                <InsightCard key={m.key} href={m.href ?? (m.detail ? `/analytics?m=${m.key}` : undefined)} title={m.title} period={m.period} value={m.value} unit={m.unit}
                  chart={m.spark?.length ? <Sparkline values={m.spark} bars={m.bars} tone={m.tone} /> : undefined} />
              ))}
            </div>
          </section>
        ))}
        {footer}
      </div>
    </>
  )
}
