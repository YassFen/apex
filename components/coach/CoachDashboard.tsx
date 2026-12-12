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
  ChevronRight, Radio, Copy, Check, Share2, Pencil, SlidersHorizontal, CalendarCheck, Megaphone,
} from '@/components/ui/icons'
import type { Profile, Box } from '@/lib/types/database'
import { NextEventCard, type NextEvent } from '@/components/calendar/NextEventCard'
import { WidgetBoard, EDIT_HOME_HREF } from '@/components/home/WidgetBoard'
import { HeaderButton, KpiStrip, type Kpi } from '@/components/ui/desk'
import type { WodMove } from '@/components/athlete/AthleteDashboard'
import { ChallengesWidget } from '@/components/challenges/ChallengesWidget'
import { WellnessCard } from '@/components/wellness/WellnessCard'
import type { Wellness } from '@/components/wellness/data'
import { motion } from 'motion/react'
import { formatDateOnly as fmtDay } from '@/lib/utils/dates'
import type { ChallengeSummary } from '@/lib/utils/challenges'

export interface CoachActivity {
  days: { date: string; athletes: number }[]
  inactive: { id: string; name: string; avatar: string | null; days: number | null }[]
}

export type CoachTodayWod = { id: string; title: string; type: string; movements?: WodMove[] }
/** Latest results of today's WOD (newest first). */
export type LiveResult = { id: string; name: string; avatar: string | null; result: string; rx: string; at: string }
/** Today's classes of the box, from buildSessions(). */
export type TodayClass = { key: string; time: string; name: string; booked: number; capacity: number; waitlist: number; cancelled: boolean; started: boolean; mine: boolean }

interface Props {
  profile: Profile
  box: Box | null
  athleteCount: number
  todayWod: CoachTodayWod | null
  todayResults: number
  liveResults?: LiveResult[]
  todayClasses?: TodayClass[]
  weekAttendance?: number | null
  recentMembers: { id: string; name: string; avatar: string | null; joinedAt: string }[]
  nextEvent?: NextEvent | null
  activity?: CoachActivity
  challenges?: ChallengeSummary[] | null
  banners?: React.ReactNode
  wellness?: Wellness | null
}

const TOOLS = [
  { href: '/analytics', icon: BarChart3,  label: 'Analytics' },
  { href: '/timer',     icon: Timer,      label: 'Timer' },
  { href: '/calc',      icon: Calculator, label: 'Calculadora' },
]

export function CoachDashboard({ profile, box, athleteCount, todayWod, todayResults, liveResults = [], todayClasses = [], weekAttendance = null, recentMembers, nextEvent = null, activity = { days: [], inactive: [] }, challenges = null, banners = null, wellness = null }: Props) {
  const { setViewMode } = useShell()
  const { fire } = useToast()
  const [copied, setCopied] = useState(false)

  const firstName = profile.full_name.split(' ')[0]
  const dateLabel = formatDateOnly(todayISO(), { weekday: 'long', day: 'numeric', month: 'long' })
  const participation = athleteCount > 0 ? Math.min(100, Math.round((todayResults / athleteCount) * 100)) : 0
  const meta = todayWod ? WOD_TYPE_META[todayWod.type] : null
  const painPeople = wellness ? new Set(wellness.pain.flatMap(p => p.people.filter(x => x.level === 'pain').map(x => x.id))).size : null
  const classesToday = todayClasses.filter(c => !c.cancelled)
  const kpis: Kpi[] = [
    { label: 'Atletas activos', value: Math.max(0, athleteCount - activity.inactive.length), hint: `de ${athleteCount} en el box`, href: '/coach/athletes' },
    { label: 'Registraron hoy', value: todayResults, hint: todayWod ? `${participation}% del box` : 'Sin WOD publicado', href: todayWod ? '/coach/wod-live' : '/coach/publish-wod' },
    { label: 'Clases de hoy', value: classesToday.length, hint: classesToday.length ? `${classesToday.reduce((n, c) => n + c.booked, 0)} reservas` : undefined, href: '/classes' },
    { label: 'Asistencia semana', value: weekAttendance ?? '—', href: '/analytics' },
    { label: 'Inactivos 14+ días', value: activity.inactive.length, tone: activity.inactive.length ? 'text-or' : undefined, href: '/coach/athletes' },
    { label: 'Avisos de dolor', value: painPeople ?? '—', hint: 'Últimos 7 días', tone: painPeople ? 'text-rd' : undefined, href: '/coach/athletes' },
  ]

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
        desktopTitle={`Hola, ${firstName}`}
        subtitle={box ? `${dateLabel} · ${box.name}` : dateLabel}
        desktopActions={box ? <>
          <HeaderButton href={EDIT_HOME_HREF} icon={<SlidersHorizontal size={16} aria-hidden />}>Personalizar</HeaderButton>
          <HeaderButton href="/announcements" icon={<Megaphone size={16} aria-hidden />}>Publicar aviso</HeaderButton>
          <HeaderButton href="/classes" icon={<CalendarCheck size={16} aria-hidden />}>Tomar asistencia</HeaderButton>
          <HeaderButton variant="primary" href="/coach/publish-wod" icon={<Plus size={16} weight="bold" aria-hidden />}>Nuevo WOD</HeaderButton>
        </> : undefined}
        actions={
          <Link href="/coach/publish-wod" aria-label="Nuevo WOD"
            className="inline-flex items-center gap-1.5 h-10 px-3 sm:px-4 rounded-full bg-ac text-onac text-sm font-bold hover:bg-ac/90 transition active:scale-95 lg:hidden">
            <Plus size={16} strokeWidth={2.5} aria-hidden />
            <span className="hidden sm:inline">Nuevo WOD</span>
          </Link>
        }
      />
      {banners}

      <div className="p-4 lg:px-8 xl:px-10 lg:pt-3 lg:pb-10 flex flex-col gap-4 lg:gap-5 max-w-3xl lg:max-w-none w-full mx-auto">
        {box && <KpiStrip items={kpis} desktopOnly />}
        {!box ? (
          <Card className="p-8 text-center">
            <div className="size-16 rounded-2xl bg-ac/15 text-ac grid place-items-center mx-auto mb-4 animate-pop">
              <Dumbbell size={30} strokeWidth={2} aria-hidden />
            </div>
            <div className="font-display text-3xl font-bold mb-2 tracking-tight">Crea tu box</div>
            <p className="text-mu text-sm mb-6 max-w-xs mx-auto text-pretty">Configura tu box para publicar WODs, invitar atletas y ver el leaderboard en vivo.</p>
            <Link href="/coach/create-box"
              className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-ac text-onac font-bold hover:bg-ac/90 transition active:scale-95">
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
              { id: 'today', label: 'WOD de hoy', desc: 'El WOD y cuántos registraron', span: 'L', render: () => (<>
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
                  {!!todayWod.movements?.length && (
                    <ol className="hidden lg:flex flex-col gap-1 mt-3">
                      {todayWod.movements.slice(0, 6).map((m, k) => (
                        <li key={k} className="flex items-baseline gap-2 min-w-0 text-sm">
                          <span className="text-fa tabular-nums w-4 flex-shrink-0">{k + 1}</span>
                          <span className="font-semibold truncate">{m.name}</span>
                          {(m.reps || m.weight) && <span className="text-mu truncate">{[m.reps, m.weight].filter(Boolean).join(' · ')}</span>}
                        </li>
                      ))}
                    </ol>
                  )}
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
              { id: 'live', label: 'Resultados en vivo', desc: 'Lo último que registraron hoy', span: 'M', render: () => <LiveCard list={liveResults} hasWod={!!todayWod} /> },
              { id: 'classes', label: 'Clases de hoy', desc: 'Horarios, reservas y asistencia', span: 'S', render: () => <ClassesCard list={todayClasses} /> },
              { id: 'activity', label: 'Actividad del box', desc: 'Atletas que entrenaron cada día', span: 'L', render: () => <ActivityCard days={activity.days} total={athleteCount} /> },
              ...(wellness ? [{ id: 'wellness', label: 'Cómo viene el box', desc: 'Dolores, energía y esfuerzo de la semana', span: 'L' as const, render: () => <WellnessCard data={wellness} /> }] : []),
              { id: 'inactive', label: 'Atletas por recuperar', desc: '14+ días sin registrar un WOD', span: 'M', render: () => <InactiveCard list={activity.inactive} /> },
              { id: 'nextEvent', label: 'Próximo evento', desc: 'Competencias del box', span: 'M', render: () => <NextEventCard event={nextEvent} /> },
              { id: 'challenges', label: 'Retos', desc: 'Retos activos en tu box', span: 'M', render: () => <ChallengesWidget challenges={challenges} /> },
              { id: 'box', label: 'Tu box e invitación', desc: 'Código para sumar atletas', span: 'M', render: () => (<>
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
              { id: 'athletes', label: 'Atletas', desc: 'Total y los últimos en unirse', span: 'M', render: () => (<>
            <Link href="/coach/athletes" className="tap-card block rounded-[20px] bg-p p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-mu font-semibold">Atletas</div>
                  <div className="font-display text-4xl font-bold tabular-nums leading-none mt-1 tracking-tight">{athleteCount}</div>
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
              { id: 'tools', label: 'Herramientas', desc: 'Analytics, timer, calculadora', span: 'M', render: () => (<>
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
              { id: 'train', label: 'Entrenar como atleta', desc: 'Cambiar a tu modo atleta', span: 'M', render: () => (<>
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

const initialsOf = (name: string) => name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()

function LiveCard({ list, hasWod }: { list: LiveResult[]; hasWod: boolean }) {
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold flex items-center gap-2">
          {hasWod && <span className="size-2 rounded-full bg-rd animate-pulse" aria-hidden />}Resultados en vivo
        </h3>
        <Link href="/coach/wod-live" className="text-ac text-sm font-semibold">Ver ranking</Link>
      </div>
      {!hasWod ? <p className="text-mu text-sm">Publica el WOD de hoy para ver los resultados aquí.</p>
        : list.length === 0 ? <p className="text-mu text-sm">Aún nadie registra su resultado. Aparecerán aquí al instante.</p>
        : (
          <ul className="flex flex-col gap-2">
            {list.slice(0, 6).map(r => (
              <li key={r.id} className="flex items-center gap-3">
                {r.avatar ? <img src={r.avatar} alt="" className="size-9 rounded-full object-cover" />
                  : <span className="size-9 rounded-full bg-p2 grid place-items-center text-xs font-bold text-mu">{initialsOf(r.name)}</span>}
                <span className="flex-1 min-w-0 text-sm font-medium truncate">{r.name}</span>
                {r.rx && <span className="text-[11px] font-semibold text-mu">{r.rx === 'scaled' ? 'Scaled' : r.rx === 'rx+' ? 'Rx+' : 'Rx'}</span>}
                <span className="font-display font-bold tabular-nums">{r.result}</span>
              </li>
            ))}
          </ul>
        )}
    </Card>
  )
}

function ClassesCard({ list }: { list: TodayClass[] }) {
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold">Clases de hoy</h3>
        <Link href="/classes" className="text-ac text-sm font-semibold">Ver</Link>
      </div>
      {list.length === 0 ? <p className="text-mu text-sm">No hay clases en el horario de hoy.</p> : (
        <ul className="flex flex-col gap-1.5">
          {list.map(c => (
            <li key={c.key}>
              <Link href="/classes" className={cn('flex items-center gap-3 p-2.5 rounded-2xl bg-p2 hover:bg-p3 transition-colors', (c.cancelled || c.started) && 'opacity-60')}>
                <span className="font-display font-bold tabular-nums w-12">{c.time}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">{c.name}{c.mine && <span className="text-ac"> · tú</span>}</span>
                  <span className="block text-xs text-mu">{c.cancelled ? 'Cancelada' : `${c.booked}/${c.capacity} reservas${c.waitlist ? ` · ${c.waitlist} en espera` : ''}`}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function ActivityCard({ days, total }: { days: CoachActivity['days']; total: number }) {
  if (days.length === 0) return null
  const max = Math.max(1, ...days.map(d => d.athletes))
  const week = days.slice(-7).reduce((s, d) => s + d.athletes, 0)
  const prev = days.slice(0, 7).reduce((s, d) => s + d.athletes, 0)
  const diff = prev ? Math.round(((week - prev) / prev) * 100) : null
  return (
    <Card>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="font-semibold">Actividad del box</h3>
          <p className="text-mu text-sm">Atletas que registraron cada día · {total} en el box</p>
        </div>
        {diff !== null && (
          <span className={cn('px-2.5 py-1 rounded-full text-xs font-bold', diff >= 0 ? 'bg-gr/15 text-gr' : 'bg-rd/15 text-rd')}>
            {diff >= 0 ? '+' : ''}{diff}% vs semana anterior
          </span>
        )}
      </div>
      <div className="flex items-end gap-1.5 h-32">
        {days.map((d, i) => (
          <div key={d.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
            <span className="text-[10px] text-mu tabular-nums">{d.athletes || ''}</span>
            <motion.div className={cn('w-full rounded-md', i >= 7 ? 'bg-ac' : 'bg-ac/35')}
              initial={{ height: 0 }} whileInView={{ height: `${Math.max(4, (d.athletes / max) * 100)}%` }} viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.03, ease: [0.22, 1, 0.36, 1] }} />
            <span className="text-[9px] text-fa uppercase">{fmtDay(d.date, { weekday: 'narrow' })}</span>
          </div>
        ))}
      </div>
    </Card>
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
