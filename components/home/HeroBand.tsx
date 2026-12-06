'use client'
// Hero zone of the athlete home (MacroFactor style): a three-page carousel on a lighter band.
import { useState } from 'react'
import Link from 'next/link'
import { Carousel } from '@/components/ui/kit'
import { Segmented } from '@/components/ui/motion'
import { cn } from '@/lib/utils/cn'
import { leagueFor, type Progress } from '@/lib/utils/progress'
import { WEEK_TARGET_DAYS, XP_GOAL_DAY, type DayStat, type HomeStats } from '@/components/home/home-data'

const ROWS = [
  { key: 'wod', label: 'WOD registrado', bar: 'bg-bl', target: 1 },
  { key: 'cls', label: 'Clase', bar: 'bg-or', target: 1 },
  { key: 'rec', label: 'Récords', bar: 'bg-pu', target: 1 },
  { key: 'xp', label: 'XP', bar: 'bg-gr', target: XP_GOAL_DAY },
] as const

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-3">
      <h3 className="text-[17px] font-medium leading-tight">{title}</h3>
      {sub && <p className="text-[13px] text-mu leading-tight mt-0.5">{sub}</p>}
    </div>
  )
}

/* ── a) Tu semana: days x metrics ── */
function WeekPage({ week }: { week: DayStat[] }) {
  const [mode, setMode] = useState<'done' | 'left'>('done')
  const today = week.find(d => d.today)
  return (
    <div>
      <PageTitle title="Tu semana" sub={mode === 'done' ? 'Lo que ya hiciste' : 'Lo que te falta'} />
      <div className="flex gap-3">
        <div className="grid flex-1 min-w-0 grid-cols-7 gap-1">
          {week.map(d => (
            <div key={d.date} className={cn('min-w-0 flex flex-col items-center rounded-2xl py-2', d.today && 'ring-[1.5px] ring-inset ring-t')}>
              <span className={cn('h-5 text-xs leading-5', d.today ? 'text-t' : 'text-mu')}>{d.label}</span>
              {ROWS.map(r => {
                const v = d[r.key]
                const done = clamp01(v / r.target)
                const f = mode === 'done' ? done : d.future ? 0 : 1 - done
                return (
                  <div key={r.key} className="h-10 w-full flex items-end justify-center pb-1.5">
                    <span className={cn('w-1.5 rounded-full', f > 0 ? r.bar : 'bg-p3')} style={{ height: 6 + Math.round(f * 22) }} />
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <div className="w-[92px] flex-shrink-0 pt-7 text-right">
          {ROWS.map(r => {
            const v = today ? today[r.key] : 0
            const shown = mode === 'done' ? Math.min(v, r.target) : Math.max(0, r.target - v)
            return (
              <div key={r.key} className="h-10 flex flex-col justify-center min-w-0">
                <span className="text-[11px] text-mu leading-tight truncate">{r.label}</span>
                <span className="text-[15px] tabular-nums leading-tight">{shown} <span className="text-mu text-[12px]">de {r.target}</span></span>
              </div>
            )
          })}
        </div>
      </div>
      <Segmented id="home-week" value={mode} onChange={setMode} className="mt-4"
        options={[['done', 'Hecho'], ['left', 'Pendiente']] as const} />
    </div>
  )
}

/* ── b) Hoy: arc gauge ── */
function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)]
  const [x0, y0] = p(a0), [x1, y1] = p(a1)
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

function MiniBar({ label, value, target, tone }: { label: string; value: number; target: number; tone: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-1 mb-1.5">
        <span className="text-[13px] text-mu truncate">{label}</span>
        <span className="text-[13px] tabular-nums flex-shrink-0">{value} / {target}</span>
      </div>
      <div className="h-1.5 rounded-full bg-p3 overflow-hidden">
        <div className={cn('h-full rounded-full transition-[width] duration-700', tone)} style={{ width: `${clamp01(value / Math.max(1, target)) * 100}%` }} />
      </div>
    </div>
  )
}

function TodayPage({ xpToday, wodDone, classes, streak }: { xpToday: number; wodDone: boolean; classes: number; streak: number }) {
  const pct = clamp01(xpToday / XP_GOAL_DAY)
  const left = Math.max(0, XP_GOAL_DAY - xpToday)
  return (
    <div>
      <PageTitle title="Hoy" sub="XP del día" />
      <div className="relative mx-auto w-full max-w-[260px]">
        <svg viewBox="0 0 200 165" className="w-full" aria-hidden>
          <path d={arc(100, 95, 78, 135, 405)} fill="none" strokeWidth={13} strokeLinecap="round" className="stroke-p3" />
          {pct > 0 && <path d={arc(100, 95, 78, 135, 405)} fill="none" strokeWidth={13} strokeLinecap="round" pathLength={100}
            strokeDasharray={`${pct * 100} 100`} className="stroke-bl" style={{ transition: 'stroke-dasharray .8s cubic-bezier(.22,1,.36,1)' }} />}
        </svg>
        <div className="absolute inset-x-0 top-[26%] text-center">
          <div className="text-[44px] leading-none tabular-nums">{xpToday}</div>
          <div className="text-[13px] text-mu mt-1">XP hoy</div>
        </div>
        <div className="absolute left-[4%] bottom-[2%]">
          <div className="text-[20px] leading-none tabular-nums">{left}</div>
          <div className="text-[12px] text-mu mt-0.5">Falta</div>
        </div>
        <div className="absolute right-[4%] bottom-[2%] text-right">
          <div className="text-[20px] leading-none tabular-nums">{XP_GOAL_DAY}</div>
          <div className="text-[12px] text-mu mt-0.5">Meta</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 mt-4">
        <MiniBar label="WOD" value={wodDone ? 1 : 0} target={1} tone="bg-bl" />
        <MiniBar label="Clase" value={Math.min(classes, 1)} target={1} tone="bg-or" />
        <MiniBar label="Racha" value={Math.min(streak, 7)} target={7} tone="bg-gr" />
      </div>
    </div>
  )
}

/* ── c) Racha y liga: three rings ── */
function Ring({ value, size, stroke, tone, children }: { value: number; size: number; stroke: number; tone: string; children: React.ReactNode }) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r
  return (
    <span className="relative grid place-items-center flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-p3" />
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          className={cn('stroke-current', tone)} strokeDasharray={C} strokeDashoffset={C * (1 - clamp01(value))}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.22,1,.36,1)' }} />}
      </svg>
      <span className="relative text-center leading-none">{children}</span>
    </span>
  )
}

const MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365]

function LeaguePage({ weekDays, streak, xpWeek, progress }: { weekDays: number; streak: number; xpWeek: number; progress: Progress | null }) {
  const nextStreak = MILESTONES.find(m => m > streak) ?? streak + 1
  const xpTarget = 150
  const lg = progress ? leagueFor(progress.total) : null
  const side = (label: string, left: number, unit: string) => (
    <div className="mt-2 text-center">
      <div className="text-[13px] text-mu">{label}</div>
      <div className="text-[12px] text-mu tabular-nums">{left > 0 ? `faltan ${left} ${unit}` : 'Meta lograda'}</div>
    </div>
  )
  return (
    <div>
      <PageTitle title="Tu racha y liga" sub={lg ? `Liga ${lg.league.name} · ${progress?.total ?? 0} XP` : 'Esta semana'} />
      <div className="flex items-end justify-center gap-3">
        <div>
          <Ring value={weekDays / WEEK_TARGET_DAYS} size={84} stroke={9} tone="text-bl">
            <span className="text-[22px] tabular-nums">{weekDays}</span>
          </Ring>
          {side('Días', Math.max(0, WEEK_TARGET_DAYS - weekDays), 'días')}
        </div>
        <div>
          <Ring value={streak / nextStreak} size={116} stroke={11} tone="text-or">
            <span className="block text-[32px] tabular-nums">{streak}</span>
            <span className="block text-[12px] text-mu mt-1">{streak === 1 ? 'día' : 'días'}</span>
          </Ring>
          {side('Racha', Math.max(0, nextStreak - streak), 'días')}
        </div>
        <div>
          <Ring value={xpWeek / xpTarget} size={84} stroke={9} tone="text-gr">
            <span className="text-[22px] tabular-nums">{xpWeek}</span>
          </Ring>
          {side('XP semana', Math.max(0, xpTarget - xpWeek), 'XP')}
        </div>
      </div>
      <Link href="/league" className="mt-4 w-full h-11 rounded-full bg-t text-bg text-[15px] font-medium flex items-center justify-center">Ver liga</Link>
    </div>
  )
}

export function HeroBand({ stats, progress, streak, wodDoneToday }: {
  stats: HomeStats; progress: Progress | null; streak: number; wodDoneToday: boolean
}) {
  const today = stats.week.find(d => d.today)
  const xpToday = progress?.today ?? today?.xp ?? 0
  const weekDays = stats.week.filter(d => d.train).length
  const xpWeek = progress?.week ?? stats.week.reduce((s, d) => s + d.xp, 0)
  return (
    <div data-tour="hero" className="-mx-4 lg:mx-0 lg:rounded-3xl bg-p px-4 pt-5 pb-3">
      <Carousel label="Resumen">
        <WeekPage week={stats.week} />
        <TodayPage xpToday={xpToday} wodDone={wodDoneToday || (today?.wod ?? 0) > 0} classes={today?.cls ?? 0} streak={progress?.streak ?? streak} />
        <LeaguePage weekDays={weekDays} streak={progress?.streak ?? streak} xpWeek={xpWeek} progress={progress} />
      </Carousel>
    </div>
  )
}
