'use client'
// Shared pieces of the MacroFactor-style layout (docs/design-reference-macrofactor.md).
// Use these instead of re-creating cards, sparklines, dot habits, day strips or range chips per screen.
import { Children, useRef, useState } from 'react'
import Link from 'next/link'
import { CaretRight, Lightbulb } from '@/components/ui/icons'
import { cn } from '@/lib/utils/cn'
import { playSound } from '@/lib/utils/sound'

/* ── Section header: "Estadísticas" + underlined "Ver todo" ── */
export function SectionHeader({ title, href, linkLabel = 'Ver todo', className }: { title: string; href?: string; linkLabel?: string; className?: string }) {
  return (
    <div className={cn('flex items-end justify-between gap-3 px-1', className)}>
      <h2 className="text-[22px] font-semibold tracking-tight leading-none">{title}</h2>
      {href && <Link href={href} className="text-sm font-medium underline underline-offset-4 decoration-1 text-t/90 hover:text-t">{linkLabel}</Link>}
    </div>
  )
}

/* ── Sparkline: tiny line (or bars) for insight cards. values: oldest → newest; null = no data ── */
export function Sparkline({ values, tone = 'text-pu', bars = false, height = 44, target }: {
  values: (number | null)[]; tone?: string; bars?: boolean; height?: number; target?: number
}) {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v))
  if (!nums.length) return <div style={{ height }} aria-hidden />
  const all = target !== undefined ? [...nums, target] : nums
  const min = bars ? 0 : Math.min(...all), max = Math.max(...all)
  const span = max - min || 1
  const W = 140, H = height, pad = 5
  const x = (i: number) => (values.length === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (values.length - 1))
  const y = (v: number) => H - pad - ((v - min) / span) * (H - pad * 2)
  const pts = values.map((v, i) => (v === null ? null : [x(i), y(v)] as const)).filter((p): p is readonly [number, number] => !!p)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn('w-full', tone)} style={{ height }} aria-hidden preserveAspectRatio="none">
      {target !== undefined && <line x1={0} x2={W} y1={y(target)} y2={y(target)} stroke="currentColor" strokeOpacity={0.5} strokeDasharray="2 3" strokeWidth={1} />}
      {bars
        ? values.map((v, i) => v === null ? null : (
            <rect key={i} x={x(i) - 4} width={8} y={y(v)} height={Math.max(2, H - pad - y(v))} rx={1.5} fill="currentColor" />
          ))
        : <>
            <polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {pts.map(([px, py], i) => <circle key={i} cx={px} cy={py} r={3} fill="rgb(var(--c-p))" stroke="currentColor" strokeWidth={1.8} vectorEffect="non-scaling-stroke" />)}
          </>}
    </svg>
  )
}

/* ── Insight card: title, period, chart, divider, big value + unit + chevron. Whole card is a link. ── */
export function InsightCard({ href, title, period, value, unit, chart, className }: {
  href?: string; title: string; period?: string; value: React.ReactNode; unit?: string; chart?: React.ReactNode; className?: string
}) {
  const body = (
    <>
      <div className="min-w-0">
        <div className="text-[17px] font-medium leading-tight truncate">{title}</div>
        {period && <div className="text-[13px] text-mu leading-tight mt-0.5 truncate">{period}</div>}
      </div>
      <div className="flex-1 min-h-[48px] flex items-center py-2">{chart}</div>
      <div className="border-t border-[var(--ln2)] pt-2.5 flex items-center gap-1 min-w-0">
        <span className="text-[19px] tabular-nums leading-none truncate">{value}</span>
        {unit && <span className="text-[13px] text-mu leading-none">{unit}</span>}
        {href && <CaretRight size={14} className="ml-auto text-fa flex-shrink-0" aria-hidden />}
      </div>
    </>
  )
  const cls = cn('min-w-0 rounded-2xl bg-p p-4 flex flex-col aspect-[169/155]', className)
  return href ? <Link href={href} className={cn(cls, 'tap-card')}>{body}</Link> : <div className={cls}>{body}</div>
}

/* ── Habit dots: last N days as a dot grid (oldest first), plus "x/7 esta semana" ── */
export function HabitDots({ days, tone = 'bg-gr', cols = 10 }: { days: boolean[]; tone?: string; cols?: number }) {
  return (
    <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} aria-hidden>
      {days.map((on, i) => <span key={i} className={cn('aspect-square rounded-[2px]', on ? tone : 'bg-p2')} />)}
    </div>
  )
}

/* ── Paged carousel with dots (hero). Each child is one page; scroll-snap, no library. ── */
export function Carousel({ children, label, className }: { children: React.ReactNode; label: string; className?: string }) {
  const pages = Children.toArray(children)
  const ref = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  return (
    <section aria-roledescription="carrusel" aria-label={label} className={className}>
      <div ref={ref} className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={e => { const el = e.currentTarget; const p = Math.round(el.scrollLeft / el.clientWidth); if (p !== page) { setPage(p); playSound('tick') } }}>
        {pages.map((c, i) => (
          <div key={i} className="snap-center flex-shrink-0 w-full min-w-0" aria-hidden={i !== page}>{c}</div>
        ))}
      </div>
      {pages.length > 1 && (
        <div className="flex justify-center gap-1.5 pt-3" role="tablist" aria-label={`Páginas de ${label}`}>
          {pages.map((_, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === page} aria-label={`Página ${i + 1}`}
              onClick={() => ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: 'smooth' })}
              className="hit-44 p-1"><span className={cn('block size-1.5 rounded-full transition-colors', i === page ? 'bg-t' : 'bg-t/25')} /></button>
          ))}
        </div>
      )}
    </section>
  )
}

/* ── Day strip: circles with the day number; the border is that day's progress ring (0..1). ── */
export interface StripDay { date: string; label: string; num: number; progress?: number; dot?: boolean; disabled?: boolean }
export function DayStrip({ days, selected, onSelect, tone = 'rgb(var(--c-bl))' }: {
  days: StripDay[]; selected: string; onSelect?: (date: string) => void; tone?: string
}) {
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} role="tablist" aria-label="Días">
      {days.map(d => {
        const on = d.date === selected, p = Math.max(0, Math.min(1, d.progress ?? 0))
        const R = 21, C = 2 * Math.PI * R
        return (
          <button key={d.date} type="button" role="tab" aria-selected={on} disabled={d.disabled} onClick={() => onSelect?.(d.date)}
            className="flex flex-col items-center gap-1 disabled:opacity-40">
            <span className="relative w-full max-w-[46px] aspect-[46/54] grid place-items-center">
              <svg viewBox="0 0 46 54" className="absolute inset-0 w-full h-full" aria-hidden>
                <rect x={2} y={2} width={42} height={50} rx={21} fill={on ? 'rgb(var(--c-p2))' : 'none'} stroke="rgb(var(--c-p3))" strokeWidth={2} />
                {p > 0 && <rect x={2} y={2} width={42} height={50} rx={21} fill="none" stroke={tone} strokeWidth={2.5} strokeLinecap="round"
                  strokeDasharray={`${p * (C + 16)} ${C + 16}`} pathLength={C + 16} />}
              </svg>
              <span className="relative flex flex-col items-center leading-none">
                <span className="text-[15px] tabular-nums">{d.num}</span>
                <span className="text-[11px] text-mu mt-1">{d.label}</span>
              </span>
            </span>
            <span className={cn('size-1 rounded-full', d.dot ? 'bg-t' : 'bg-transparent')} aria-hidden />
          </button>
        )
      })}
    </div>
  )
}

/* ── Range chips: 1S 1M 3M 6M 1A Todo ── */
export const RANGES = [['1w', '1S'], ['1m', '1M'], ['3m', '3M'], ['6m', '6M'], ['1y', '1A'], ['all', 'Todo']] as const
export type RangeKey = typeof RANGES[number][0]
export function RangeChips({ value, onChange }: { value: RangeKey; onChange: (v: RangeKey) => void }) {
  return (
    <div role="tablist" aria-label="Rango" className="flex gap-1 p-1 rounded-full bg-p2">
      {RANGES.map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => { if (value !== k) playSound('tick'); onChange(k) }}
          className={cn('flex-1 h-9 rounded-full text-[13px] font-medium transition-colors', value === k ? 'bg-t text-bg' : 'text-t/80 hover:text-t')}>{l}</button>
      ))}
    </div>
  )
}
export function rangeStart(k: RangeKey, today: string): string | null {
  const d = new Date(`${today}T12:00:00Z`)
  const back = { '1w': 6, '1m': 29, '3m': 90, '6m': 181, '1y': 364, all: -1 }[k]
  if (back < 0) return null
  d.setUTCDate(d.getUTCDate() - back)
  return d.toISOString().slice(0, 10)
}

/* ── Purple explainer card with a lightbulb ("¿Qué es…?") ── */
export function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-pu/15 p-4 flex gap-3">
      <Lightbulb size={22} weight="fill" className="text-t/80 flex-shrink-0 mt-0.5" aria-hidden />
      <div className="min-w-0">
        <div className="text-[17px] font-medium">{title}</div>
        <div className="text-sm text-t/80 mt-1 text-pretty">{children}</div>
      </div>
    </div>
  )
}

/* ── Big stat with small unit, regular weight (MacroFactor numbers are never bold) ── */
export function BigStat({ label, value, unit, className }: { label: string; value: React.ReactNode; unit?: string; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-sm text-mu">{label}</div>
      <div className="flex items-baseline gap-1 mt-0.5"><span className="text-[30px] leading-none tabular-nums">{value}</span>{unit && <span className="text-sm text-mu">{unit}</span>}</div>
    </div>
  )
}

/* ── Grouped list (settings / sheets): rows with icon, label, optional value and chevron ── */
export function ListGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('rounded-2xl bg-p overflow-hidden divide-y divide-[var(--ln2)]', className)}>{children}</div>
}
export function ListRow({ href, icon, label, value, onClick, danger }: {
  href?: string; icon?: React.ReactNode; label: string; value?: React.ReactNode; onClick?: () => void; danger?: boolean
}) {
  const inner = (
    <>
      {icon && <span className={cn('flex-shrink-0', danger ? 'text-rd' : 'text-t')}>{icon}</span>}
      <span className={cn('min-w-0 flex-1 text-[16px] truncate', danger && 'text-rd')}>{label}</span>
      {value && <span className="text-sm text-mu flex-shrink-0">{value}</span>}
      {(href || onClick) && <CaretRight size={14} className="text-fa flex-shrink-0" aria-hidden />}
    </>
  )
  const cls = 'w-full flex items-center gap-4 px-4 min-h-[60px] text-left hover:bg-p2 transition-colors'
  if (href) return <Link href={href} className={cls}>{inner}</Link>
  return <button type="button" onClick={onClick} className={cls}>{inner}</button>
}
