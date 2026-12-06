'use client'
// "Estadísticas" (insight cards with sparklines) and "Hábitos" (30-day dot grids) of the athlete home.
import { HabitDots, InsightCard, SectionHeader, Sparkline } from '@/components/ui/kit'
import { lbToKg } from '@/lib/utils/units'
import type { Progress } from '@/lib/utils/progress'
import type { HomeStats } from '@/components/home/home-data'

export interface PrLike { recorded_at: string; metric: string; value_lb: number; movements: { name: string } | null }

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

function mainLift(prs: PrLike[], unit: 'kg' | 'lb') {
  const by = new Map<string, PrLike[]>()
  for (const p of prs) if (p.metric === '1rm' && p.movements?.name) by.set(p.movements.name, [...(by.get(p.movements.name) ?? []), p])
  let best: [string, PrLike[]] | null = null
  for (const e of by) if (!best || e[1].length > best[1].length) best = e
  if (!best) return null
  const rows = [...best[1]].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at)).slice(-8)
  const values = rows.map(r => (unit === 'kg' ? Number(lbToKg(r.value_lb)) : Math.round(r.value_lb)))
  return { name: best[0], values, last: values[values.length - 1] }
}

export function HomeInsights({ stats, prs, unit, progress }: { stats: HomeStats; prs: PrLike[]; unit: 'kg' | 'lb'; progress: Progress | null }) {
  const lift = mainLift(prs, unit)
  const wodDays = sum(stats.last7.wod)
  const xp7 = sum(stats.last7.xp)
  return (
    <section className="pt-5 flex flex-col gap-3" aria-label="Estadísticas">
      <SectionHeader title="Estadísticas" href="/prs" />
      <div className="grid grid-cols-2 gap-2.5">
        <InsightCard href="/classes" title="Asistencia" period="Últimas 4 semanas" value={sum(stats.weekly.cls)} unit="clases"
          chart={<Sparkline values={stats.weekly.cls} bars tone="text-or" />} />
        <InsightCard href="/prs" title="Récords" period="Últimos 30 días" value={sum(stats.weekly.rec)} unit="récords"
          chart={<Sparkline values={stats.weekly.rec} bars tone="text-pu" />} />
        <InsightCard href="/wod/history" title="WOD" period="Últimos 7 días" value={`${wodDays}/7`} unit="días"
          chart={<Sparkline values={stats.last7.wod} bars tone="text-bl" />} />
        <InsightCard href="/prs" title={lift ? lift.name : '1RM principal'} period="Tu progreso"
          value={lift ? lift.last : '—'} unit={lift ? unit : undefined}
          chart={<Sparkline values={lift ? lift.values : []} tone="text-gr" />} />
        <InsightCard href="/league" title="XP" period="Últimos 7 días" value={progress ? progress.week : xp7} unit="XP"
          chart={<Sparkline values={stats.last7.xp} tone="text-ac" />} />
        <InsightCard href="/wod/history" title="Constancia" period="Últimas 4 semanas" value={sum(stats.weekly.train)} unit="días"
          chart={<Sparkline values={stats.weekly.train} bars tone="text-gr" />} />
      </div>
    </section>
  )
}

function HabitCard({ title, days, tone, weekCount }: { title: string; days: boolean[]; tone: string; weekCount: number }) {
  return (
    <div className="min-w-0 rounded-2xl bg-p p-4 flex flex-col gap-3">
      <div>
        <div className="text-[17px] font-medium leading-tight truncate">{title}</div>
        <div className="text-[13px] text-mu leading-tight mt-0.5">Últimos 30 días</div>
      </div>
      <HabitDots days={days} tone={tone} cols={10} />
      <div className="border-t border-[var(--ln2)] pt-2.5 text-[15px] tabular-nums">{weekCount}<span className="text-[13px] text-mu">/7 esta semana</span></div>
    </div>
  )
}

export function HomeHabits({ stats }: { stats: HomeStats }) {
  const wk = stats.week.filter(d => !d.future)
  return (
    <section className="pt-5 flex flex-col gap-3" aria-label="Hábitos">
      <SectionHeader title="Hábitos" href="/wod/history" />
      <div className="grid grid-cols-2 gap-2.5">
        <HabitCard title="Registro de WOD" days={stats.days30.map(d => d.wod)} tone="bg-gr" weekCount={wk.filter(d => d.wod > 0).length} />
        <HabitCard title="Asistencia" days={stats.days30.map(d => d.cls)} tone="bg-bl" weekCount={wk.filter(d => d.cls > 0).length} />
      </div>
    </section>
  )
}
