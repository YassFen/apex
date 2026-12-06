'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { useShell } from '@/lib/hooks/useShell'
import { useToast } from '@/components/ui/Toast'
import { WOD_TYPE_META } from '@/lib/utils/wod-types'
import { todayISO, formatDateOnly } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import {
  Flame, BarChart3, Calculator, Timer, ArrowLeftRight, Dumbbell, Plus,
  ChevronRight, Radio, Copy, Check, Share2, Pencil,
} from '@/components/ui/icons'
import type { Profile, Box } from '@/lib/types/database'
import { NextEventCard, type NextEvent } from '@/components/calendar/NextEventCard'
import { WidgetBoard } from '@/components/home/WidgetBoard'
import { ChallengesWidget } from '@/components/challenges/ChallengesWidget'
import { SectionHeader, InsightCard, Sparkline, HabitDots } from '@/components/ui/kit'
import { Segmented } from '@/components/ui/motion'
import type { ChallengeSummary } from '@/lib/utils/challenges'

export interface CoachActivity {
  days: { date: string; athletes: number }[]
  inactive: { id: string; name: string; avatar: string | null; days: number | null }[]
  /** Last 30 days, oldest first: was a WOD published that day. */
  wodDays?: boolean[]
  /** Athletes who logged a WOD from Monday to today. */
  weekAthletes?: number
  /** Classes of today and of the week (cancelled ones left out); weekAttended = distinct athletes who came this week. */
  classes?: { todayTotal: number; todayDone: number; weekTotal: number; weekDone: number; weekAttended: number }
  /** Records logged by box athletes: last 30 days and per week (last 6, oldest first). */
  records?: { last30: number; weekly: number[] }
}

interface Props {
  profile: Profile
  box: Box | null
  athleteCount: number
  todayWod: { id: string; title: string; type: string } | null
  todayResults: number
  recentMembers: { id: string; name: string; avatar: string | null; joinedAt: string }[]
  nextEvent?: NextEvent | null
  activity?: CoachActivity
  challenges?: ChallengeSummary[] | null
  banners?: React.ReactNode
}

const TOOLS = [
  { href: '/analytics', icon: BarChart3,  label: 'Analytics' },
  { href: '/timer',     icon: Timer,      label: 'Timer' },
  { href: '/calc',      icon: Calculator, label: 'Calculadora' },
]

export function CoachDashboard({ profile, box, athleteCount, todayWod, todayResults, recentMembers, nextEvent = null, activity = { days: [], inactive: [] }, challenges = null, banners = null }: Props) {
  const { setViewMode } = useShell()
  const { fire } = useToast()
  const [copied, setCopied] = useState(false)

  const firstName = profile.full_name.split(' ')[0]
  const dateLabel = formatDateOnly(todayISO(), { weekday: 'long', day: 'numeric', month: 'long' })
  const participation = athleteCount > 0 ? Math.min(100, Math.round((todayResults / athleteCount) * 100)) : 0
  const meta = todayWod ? WOD_TYPE_META[todayWod.type] : null

  async function copyCode() {
    if (!box) return
    try {
      await navigator.clipboard.writeText(box.invite_code)
      setCopied(true)
      fire('Código copiado', 'ok')
      setTimeout(() => setCopied(false), 1800)
    } catch {
      fire('No se pudo copiar. Mantén presionado el código para copiarlo.', 'error')
    }
  }

  async function shareCode() {
    if (!box) return
    const text = `Únete a ${box.name} en APEX: ${location.origin}/auth/register — código de invitación: ${box.invite_code}`
    if (navigator.share) {
      try { await navigator.share({ title: `APEX · ${box.name}`, text }) } catch { /* cancelled */ }
    } else {
      try { await navigator.clipboard.writeText(text); fire('Invitación copiada. Pégala en WhatsApp.', 'ok') } catch {}
    }
  }

  return (
    <>
      <Topbar title="Inicio" profile={profile}
        actions={
          <Link href="/coach/publish-wod" aria-label="Nuevo WOD"
            className="inline-flex items-center gap-1.5 h-10 px-3 sm:px-4 rounded-full bg-t text-bg text-sm font-semibold hover:bg-t/90 transition active:scale-95">
            <Plus size={16} strokeWidth={2.5} aria-hidden />
            <span className="hidden sm:inline">Nuevo WOD</span>
          </Link>
        }
      />
      {banners}

      <div className="p-4 lg:p-6 flex flex-col gap-4 max-w-3xl w-full mx-auto">
        {!box ? (
          <Card className="p-8 text-center">
            <div className="size-16 rounded-2xl bg-ac/15 text-ac grid place-items-center mx-auto mb-4 animate-pop">
              <Dumbbell size={30} strokeWidth={2} aria-hidden />
            </div>
            <div className="font-display text-3xl font-bold mb-2 tracking-tight">Crea tu box</div>
            <p className="text-mu text-sm mb-6 max-w-xs mx-auto text-pretty">Configura tu box para publicar WODs, invitar atletas y ver el leaderboard en vivo.</p>
            <Link href="/coach/create-box"
              className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-t text-bg font-bold hover:bg-ac/90 transition active:scale-95">
              <Plus size={18} strokeWidth={2.5} aria-hidden /> Crear mi box
            </Link>
          </Card>
        ) : (
          <WidgetBoard scope="coach" profile={profile}
            header={<>
              <p className="text-mu text-sm first-letter:uppercase">{dateLabel}</p>
              <h2 className="font-display text-[34px] font-bold leading-tight tracking-tight">Hola, {firstName}</h2>
            </>}
            widgets={[
              { id: 'rings', label: 'Anillos del día', desc: 'Registros, clases y asistencia', render: () => <CoachRings activity={activity} athleteCount={athleteCount} todayResults={todayResults} /> },
              { id: 'today', label: 'WOD de hoy', desc: 'El WOD y cuántos registraron', render: () => (<>
            {todayWod ? (
              <Card padding={false} className="overflow-hidden">
                <div className="p-5">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="relative flex size-2.5" aria-hidden>
                      <span className="absolute inset-0 rounded-full bg-rd animate-ping-slow" />
                      <span className="relative size-2.5 rounded-full bg-rd" />
                    </span>
                    <span className="text-xs text-rd font-semibold">En vivo hoy</span>
                    {meta && <span className={cn('ml-auto px-2.5 py-1 rounded-full text-[11px] font-bold uppercase', meta.cls)}>{meta.label}</span>}
                  </div>
                  <h3 className="font-display text-3xl font-bold leading-tight text-balance tracking-tight">{todayWod.title}</h3>
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between text-sm mb-1.5">
                      <span className="text-mu"><span className="text-t font-bold tabular-nums">{todayResults}</span> de {athleteCount} registraron</span>
                      <span className="font-display text-xl font-bold tabular-nums tracking-tight">{participation}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-p3 overflow-hidden">
                      <div className="h-full rounded-full bg-ac transition-[width] duration-700 ease-out" style={{ width: `${participation}%` }} />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-px bg-[var(--ln)] border-t border-[var(--ln)]">
                  <Link href="/coach/wod-live" className="bg-p flex items-center justify-center gap-2 h-12 text-sm font-bold hover:bg-p2 transition-colors">
                    <Radio size={16} aria-hidden /> Ver en vivo
                  </Link>
                  <Link href="/coach/publish-wod" className="bg-p flex items-center justify-center gap-2 h-12 text-sm font-bold text-mu hover:text-t hover:bg-p2 transition-colors">
                    <Pencil size={15} aria-hidden /> Editar
                  </Link>
                </div>
              </Card>
            ) : (
              <Link href="/coach/publish-wod" className="tap-card block rounded-[20px] bg-ac text-onac p-5 relative overflow-hidden">
                <Flame size={120} className="absolute -right-6 -bottom-8 opacity-15" aria-hidden />
                <div className="text-xs font-semibold opacity-80">WOD de hoy</div>
                <div className="font-display text-3xl font-bold leading-tight mt-1 max-w-[16ch] tracking-tight">Aún no lo publicas</div>
                <p className="text-sm opacity-80 mt-1 max-w-[30ch]">Tus atletas lo verán al instante, sin recargar.</p>
                <span className="mt-4 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-onac text-ac text-sm font-bold">
                  Publicar WOD <ChevronRight size={16} aria-hidden />
                </span>
              </Link>
            )}
              </>) },
              { id: 'activity', label: 'Estadísticas', desc: 'Asistencia, resultados, inactivos y récords', render: () => <StatsGrid activity={activity} /> },
              { id: 'habits', label: 'Hábitos', desc: 'Días con WOD publicado', render: () => <HabitsCard days={activity.wodDays ?? []} /> },
              { id: 'inactive', label: 'Atletas por recuperar', desc: '14+ días sin registrar un WOD', render: () => <InactiveCard list={activity.inactive} /> },
              { id: 'nextEvent', label: 'Próximo evento', desc: 'Competencias del box', render: () => <NextEventCard event={nextEvent} /> },
              { id: 'challenges', label: 'Retos', desc: 'Retos activos en tu box', render: () => <ChallengesWidget challenges={challenges} /> },
              { id: 'box', label: 'Tu box e invitación', desc: 'Código para sumar atletas', render: () => (<>
            <Card>
              <div className="flex items-center gap-4">
                {box.logo_url ? (
                  <img src={box.logo_url} alt="" className="size-14 rounded-2xl object-cover flex-shrink-0" />
                ) : (
                  <div className="size-14 rounded-2xl bg-ac/15 text-ac grid place-items-center flex-shrink-0">
                    <Dumbbell size={24} strokeWidth={2} aria-hidden />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-display text-xl font-bold leading-tight tracking-tight break-words">{box.name}</div>
                  <div className="text-mu text-sm">{[box.city, box.country].filter(Boolean).join(' · ')}</div>
                </div>
                <Link href="/settings/box" className="flex-shrink-0 h-9 px-3 rounded-full bg-p2 text-mu text-xs font-bold grid place-items-center hover:bg-p3 hover:text-t transition">
                  Editar
                </Link>
              </div>
              <div className="mt-4 flex items-center gap-2 p-2 pl-4 rounded-2xl bg-p2">
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-mu font-semibold">Código de invitación</div>
                  <div className="font-display text-2xl font-bold tracking-[0.2em] text-ac select-all">{box.invite_code}</div>
                </div>
                <button type="button" onClick={copyCode} aria-label="Copiar código"
                  className="size-11 rounded-xl bg-p3 grid place-items-center text-t hover:bg-p transition active:scale-90">
                  {copied ? <Check size={18} className="text-gr animate-pop" aria-hidden /> : <Copy size={18} aria-hidden />}
                </button>
                <button type="button" onClick={shareCode} aria-label="Compartir invitación"
                  className="size-11 rounded-xl bg-ac text-onac grid place-items-center hover:bg-ac/90 transition active:scale-90">
                  <Share2 size={18} aria-hidden />
                </button>
              </div>
            </Card>
              </>) },
              { id: 'athletes', label: 'Atletas', desc: 'Total y los últimos en unirse', render: () => (<>
            <Link href="/coach/athletes" className="tap-card block rounded-[20px] bg-p p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-mu font-semibold">Atletas</div>
                  <div className="text-[34px] tabular-nums leading-none mt-1">{athleteCount}</div>
                </div>
                <div className="flex -space-x-2.5">
                  {recentMembers.slice(0, 4).map(m => m.avatar ? (
                    <img key={m.id} src={m.avatar} alt="" className="size-9 rounded-full object-cover ring-2 ring-p" />
                  ) : (
                    <span key={m.id} className="size-9 rounded-full bg-p3 ring-2 ring-p grid place-items-center text-[11px] font-bold text-mu">
                      {m.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                    </span>
                  ))}
                </div>
                <ChevronRight size={18} className="text-fa" aria-hidden />
              </div>
              {recentMembers[0] && (
                <p className="text-mu text-xs mt-3">
                  Último en unirse: <span className="text-t font-semibold">{recentMembers[0].name}</span>
                </p>
              )}
              {athleteCount <= 1 && (
                <p className="text-mu text-xs mt-3">Comparte el código de invitación para sumar a tus atletas.</p>
              )}
            </Link>
              </>) },
              { id: 'tools', label: 'Herramientas', desc: 'Analytics, timer, calculadora', render: () => (<>
            <div className="grid grid-cols-3 gap-3">
              {TOOLS.map(t => {
                const Icon = t.icon
                return (
                  <Link key={t.href} href={t.href} className="tap-card rounded-[20px] bg-p p-4 flex flex-col items-center gap-2 text-center">
                    <span className="size-10 rounded-xl bg-p2 grid place-items-center text-t"><Icon size={18} aria-hidden /></span>
                    <span className="text-xs font-bold">{t.label}</span>
                  </Link>
                )
              })}
            </div>
              </>) },
              { id: 'train', label: 'Entrenar como atleta', desc: 'Cambiar a tu modo atleta', render: () => (<>
        <button type="button" onClick={() => setViewMode('athlete')}
          className="tap-card w-full flex items-center gap-4 p-4 rounded-[20px] bg-p hover:bg-p2 text-left">
          <span className="size-11 rounded-xl bg-bl/15 text-bl grid place-items-center flex-shrink-0">
            <ArrowLeftRight size={20} aria-hidden />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-semibold text-sm">Entrenar como atleta</span>
            <span className="block text-mu text-xs mt-0.5">Lleva tus propios RMs, WODs y timer</span>
          </span>
          <ChevronRight size={18} className="text-fa flex-shrink-0" aria-hidden />
        </button>
              </>) },
            ]} />
        )}
      </div>
    </>
  )
}

/* ── Coach widgets ───────────────────────────────────────────────────────── */

const WEEK_GOAL = 0.6   // target for weekly attendance: 60% of the box

function Ring({ value, label, sub, target, size, tone }: {
  value: number; label: string; sub: React.ReactNode; target: string; size: 'sm' | 'lg'; tone: string
}) {
  const R = 44, C = 2 * Math.PI * R
  return (
    <div className="flex flex-col items-center text-center min-w-0">
      <div className="relative w-full aspect-square">
        <svg viewBox="0 0 100 100" className={cn('absolute inset-0 w-full h-full -rotate-90', tone)} aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="7" className="stroke-t/10" />
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-current"
            strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, Math.max(0, value)))} style={{ transition: 'stroke-dashoffset .6s ease-out' }} />
        </svg>
        <span className={cn('absolute inset-0 grid place-items-center tabular-nums leading-none', size === 'lg' ? 'text-[34px]' : 'text-[24px]')}>
          {Math.round(Math.min(1, Math.max(0, value)) * 100)}<span className="text-[13px] text-mu ml-0.5">%</span>
        </span>
      </div>
      <div className="mt-2 text-[13px] text-mu leading-tight text-balance">{label}</div>
      <div className="text-[15px] mt-0.5 leading-tight tabular-nums">{sub}</div>
      <div className="text-[11px] text-mu mt-0.5 leading-tight">{target}</div>
    </div>
  )
}

function CoachRings({ activity, athleteCount, todayResults }: { activity: CoachActivity; athleteCount: number; todayResults: number }) {
  const [mode, setMode] = useState<'hoy' | 'semana'>('hoy')
  const c = activity.classes ?? { todayTotal: 0, todayDone: 0, weekTotal: 0, weekDone: 0, weekAttended: 0 }
  const week = mode === 'semana'
  const logged = week ? (activity.weekAthletes ?? 0) : todayResults
  const done = week ? c.weekDone : c.todayDone
  const total = week ? c.weekTotal : c.todayTotal
  const goal = Math.max(1, Math.ceil(athleteCount * WEEK_GOAL))
  const left = (n: number) => `${Math.max(0, n)} faltan`
  const ratio = (a: number, b: number) => (b > 0 ? a / b : 0)
  return (
    <section aria-label="Resumen" className="rounded-2xl bg-p px-4 pt-5 pb-4">
      <div className="grid grid-cols-[1fr_1.4fr_1fr] gap-3 items-end">
        <Ring size="sm" tone="text-ac" value={ratio(logged, athleteCount)} label={week ? 'Atletas que registraron' : 'Registraron hoy'}
          sub={<>{logged} · <span className="text-mu">{left(athleteCount - logged)}</span></>} target={`Meta: ${athleteCount}`} />
        <Ring size="lg" tone="text-bl" value={ratio(done, total)} label={week ? 'Clases de la semana' : 'Clases de hoy'}
          sub={<>{done} · <span className="text-mu">{left(total - done)}</span></>} target={`Meta: ${total}`} />
        <Ring size="sm" tone="text-gr" value={ratio(c.weekAttended, goal)} label="Asistencia semanal"
          sub={<>{c.weekAttended} · <span className="text-mu">{left(goal - c.weekAttended)}</span></>} target={`Meta: ${goal} (${Math.round(WEEK_GOAL * 100)}%)`} />
      </div>
      <Segmented id="coach-hero" value={mode} onChange={setMode} className="mt-5" options={[['hoy', 'Hoy'], ['semana', 'Semana']] as const} />
    </section>
  )
}

function StatsGrid({ activity }: { activity: CoachActivity }) {
  const days = activity.days
  const week = days.slice(-7).map(d => d.athletes)
  const avg14 = days.length ? Math.round(days.reduce((s, d) => s + d.athletes, 0) / days.length) : 0
  const names = activity.inactive.slice(0, 3).map(a => a.name.split(' ')[0]).join(', ')
  const rec = activity.records
  return (
    <section className="flex flex-col gap-3">
      <SectionHeader title="Estadísticas" href="/analytics" />
      <div className="grid grid-cols-2 gap-3">
        <InsightCard href="/analytics?m=activity" title="Asistencia" period="Últimos 14 días" value={avg14} unit="atletas/día"
          chart={<Sparkline bars values={days.map(d => d.athletes)} tone="text-ac" />} />
        <InsightCard href="/analytics?m=results" title="Resultados WOD" period="Últimos 7 días" value={week.reduce((s, v) => s + v, 0)} unit="resultados"
          chart={<Sparkline bars values={week} tone="text-bl" />} />
        <InsightCard href="/coach/athletes" title="Atletas inactivos" period="14+ días sin registrar" value={activity.inactive.length} unit={activity.inactive.length === 1 ? 'atleta' : 'atletas'}
          chart={<p className="text-[13px] text-mu leading-snug line-clamp-3">{names || 'Todos al día'}</p>} />
        <InsightCard href="/analytics?m=records" title="Récords del box" period="Últimos 30 días" value={rec?.last30 ?? 0} unit="récords"
          chart={<Sparkline values={rec && rec.weekly.length > 1 ? rec.weekly : [0, 0]} tone="text-gr" />} />
      </div>
    </section>
  )
}

function HabitsCard({ days }: { days: boolean[] }) {
  const week = days.slice(-7).filter(Boolean).length
  return (
    <section className="flex flex-col gap-3">
      <SectionHeader title="Hábitos" />
      <div className="rounded-2xl bg-p p-4">
        <div className="flex items-baseline justify-between gap-3 mb-3">
          <div>
            <div className="text-[17px] font-medium leading-tight">Días con WOD publicado</div>
            <div className="text-[13px] text-mu mt-0.5">Últimos 30 días</div>
          </div>
          <span className="text-[19px] tabular-nums flex-shrink-0">{week}<span className="text-[13px] text-mu">/7 esta semana</span></span>
        </div>
        <HabitDots days={days.length ? days : Array.from({ length: 30 }, () => false)} tone="bg-ac" />
        <Link href="/coach/publish-wod" className="mt-4 inline-flex items-center justify-center h-11 px-5 rounded-full bg-t text-bg text-sm font-semibold active:scale-95 transition">Publicar WOD</Link>
      </div>
    </section>
  )
}

function InactiveCard({ list }: { list: CoachActivity['inactive'] }) {
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold">Atletas por recuperar</h3>
        <Link href="/coach/athletes" className="text-ac text-sm font-semibold">Ver todos</Link>
      </div>
      {list.length === 0 ? (
        <p className="text-mu text-sm">Todos tus atletas registraron un WOD en las últimas dos semanas.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.slice(0, 5).map(a => (
            <li key={a.id} className="flex items-center gap-3">
              {a.avatar ? <img src={a.avatar} alt="" className="size-10 rounded-full object-cover" />
                : <span className="size-10 rounded-full bg-p2 grid place-items-center text-xs font-bold text-mu">{a.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}</span>}
              <span className="flex-1 min-w-0">
                <span className="block font-medium text-sm leading-tight break-words">{a.name}</span>
                <span className="block text-or text-xs">{a.days === null ? 'Sin WODs registrados' : `${a.days} días sin registrar`}</span>
              </span>
            </li>
          ))}
          {list.length > 5 && <li className="text-mu text-xs">y {list.length - 5} más</li>}
        </ul>
      )}
    </Card>
  )
}
