'use client'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Topbar } from '@/components/layout/Topbar'
import { DayStrip, SectionHeader, type StripDay } from '@/components/ui/kit'
import { Button } from '@/components/ui/Button'
import { Field, labelCls } from '@/components/ui/Field'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Avatar, BoxTabs, Empty, MigrationNotice, selectCls } from '@/components/manage/ui'
import { CalendarCheck, CalendarPlus, Check, DownloadSimple, Plus, Users, X, Warning, UserPlus } from '@/components/ui/icons'
import { createClient } from '@/lib/supabase/client'
import { useShell } from '@/lib/hooks/useShell'
import { addDaysISO, daysBetween, formatDateOnly, todayISO } from '@/lib/utils/dates'
import { classNoticeId, classNoticeTitle } from '@/lib/utils/notifications'
import { systemNotice } from '@/components/classes/system-notice'
import { downloadIcs, googleCalendarUrl } from '@/components/classes/calendar-links'
import { PLAN_STATE_META, classesLeft, planState } from '@/lib/utils/membership'
import { WEEKDAYS, WEEKDAYS_SHORT, buildSessions, hasStarted, nowHM, weekdayOf, type Session } from '@/lib/utils/schedule'
import { Segmented } from '@/components/ui/motion'
import { friendlyError } from '@/lib/utils/errors'
import { CheckinCard } from '@/components/wellness/CheckinCard'
import { playSound } from '@/lib/utils/sound'
import { cn } from '@/lib/utils/cn'
import type { PersonLite } from '@/components/manage/ScheduleView'
import { DESK_BODY, SidePanel, useIsDesktop } from '@/components/coach/desk-local'
import type { Profile, Box, ClassSlot, ClassOverride, ClassBooking, CoachIssue, Membership } from '@/lib/types/database'

const REASONS: Record<string, string> = {
  no_class: 'Esa clase ya no existe.', not_member: 'No eres parte de este box.', cancelled: 'Esa clase fue cancelada.',
  frozen: 'Tu plan está congelado. Habla con tu box para reactivarlo.', too_late: 'Esa clase ya empezó.', no_plan: 'No tienes un plan vigente en este box.', removed: 'Ya no eres parte de este box.', expired: 'Tu plan venció. Renuévalo en tu box para reservar.',
  no_classes: 'Ya usaste todas las clases de tu plan.', out_of_range: 'Solo puedes reservar hasta 30 días adelante.',
  no_booking: 'Esa reserva ya no existe.',
}
// The same reasons, worded for a coach adding someone else.
const STAFF_REASONS: Record<string, string> = {
  ...REASONS,
  not_member: 'Esa persona ya no es parte del box.', removed: 'Esa persona ya no es parte del box.',
  frozen: 'Su plan está congelado.', no_plan: 'No tiene un plan vigente en este box.', expired: 'Su plan venció.',
  no_classes: 'Ya usó todas las clases de su plan.', out_of_range: 'Solo puedes agregar a alguien hasta 7 días después de la clase.',
  too_late: 'Esa clase ya empezó.',
}

// One visual state per class, with one clear action each.
type ClassState = 'available' | 'booked' | 'attended' | 'waitlist' | 'full' | 'started' | 'cancelled'
const STATE_META: Record<ClassState, { label: string; tone: string }> = {
  available: { label: 'Disponible',      tone: 'text-t' },
  booked:    { label: 'Reservada',       tone: 'text-gr' },
  attended:  { label: 'Asististe',       tone: 'text-gr' },
  waitlist:  { label: 'Lista de espera', tone: 'text-or' },
  full:      { label: 'Llena',           tone: 'text-rd' },
  started:   { label: 'Ya empezó',       tone: 'text-mu' },
  cancelled: { label: 'Cancelada',       tone: 'text-rd' },
}

function classState(s: Session, mine: string | null, started: boolean): ClassState {
  if (s.cancelled) return 'cancelled'
  if (mine === 'attended') return 'attended'
  if (mine === 'booked') return 'booked'
  if (mine === 'waitlist') return 'waitlist'
  if (started) return 'started'
  if (s.booked >= s.capacity) return 'full'
  return 'available'
}

const timeLabel = (t: string) => `${Number(t.slice(0, 2))}:${t.slice(3, 5)}`
const dayLong = (d: string) => `${WEEKDAYS[weekdayOf(d)]} ${formatDateOnly(d, { day: 'numeric', month: 'long' })}`

export function ClassesView({ profile, me, boxes, box, staff, today, slots, overrides, bookings, people, membership, upcoming, issues, missing, askCheckin = false }: {
  profile: Profile; me: string; boxes: Box[]; box: Box | null; staff: boolean; today: string
  slots: ClassSlot[]; overrides: ClassOverride[]; bookings: ClassBooking[]; people: PersonLite[]; membership: Membership | null; upcoming: Membership | null; issues: CoachIssue[]; missing: boolean; askCheckin?: boolean
}) {
  const { viewMode } = useShell()
  const router = useRouter()
  const { fire } = useToast()
  const supabase = createClient()
  const coachView = staff && viewMode !== 'athlete'
  // Coaches also get yesterday, to mark attendance left pending.
  const first = coachView ? addDaysISO(today, -1) : today
  const dates = Array.from({ length: coachView ? 8 : 7 }, (_, i) => addDaysISO(first, i))
  const [day, setDay] = useState(today)
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [detail, setDetail] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<Session | null>(null)
  const [cancelling, setCancelling] = useState<Session | null>(null)

  // The clock moves on its own: a class that starts while the screen is open switches to
  // "Ya empezó" instead of offering a booking the server would refuse (paused while a sheet is open).
  const [clock, setClock] = useState(() => ({ today: todayISO(), now: nowHM() }))
  const sheetOpen = !!(open || detail || confirming || cancelling)
  useEffect(() => {
    if (sheetOpen) return
    const tick = () => setClock(c => {
      const next = { today: todayISO(), now: nowHM() }
      return next.today === c.today && next.now === c.now ? c : next
    })
    tick()
    const id = window.setInterval(tick, 30_000)
    return () => window.clearInterval(id)
  }, [sheetOpen])
  const now = clock.now
  // Classes that already started can't be booked or cancelled by the athlete (same rule as book_class).
  const started = (s: Session) => hasStarted(s, clock.today, now)
  const sessions = useMemo(() => buildSessions(slots, overrides, bookings, first, addDaysISO(today, 6), today, now), [slots, overrides, bookings, first, today, now])
  const iTeach = sessions.some(s => s.coachId === me)
  // "Mis clases": mine plus the ones nobody is assigned to. "Todas": every class of the box.
  const [scope, setScope] = useState<'mine' | 'all'>(iTeach ? 'mine' : 'all')
  const nameOf = (id: string | null) => people.find(p => p.id === id)?.name ?? null
  const myStatus = (s: Session) => bookings.find(b => b.slot_id === s.slotId && b.class_date === s.date && b.user_id === me && b.status !== 'cancelled')?.status ?? null
  const state = planState(membership, today)
  const left = classesLeft(membership)

  // Who is in each class: active members of the box only (bookings and names are readable by members).
  const byId = useMemo(() => new Map(people.map(p => [p.id, p])), [people])
  const attendeesOf = (s: Session) => {
    const list = bookings.filter(b => b.slot_id === s.slotId && b.class_date === s.date && b.status !== 'cancelled' && byId.has(b.user_id))
      .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
    const toPerson = (b: ClassBooking) => byId.get(b.user_id) as PersonLite
    return {
      going: list.filter(b => b.status !== 'waitlist').map(toPerson),
      waiting: list.filter(b => b.status === 'waitlist').map(toPerson),
    }
  }

  /** Place in the waiting list (1 = next to get a spot). */
  const waitPos = (s: Session) => Math.max(1, attendeesOf(s).waiting.findIndex(p => p.id === me) + 1)

  // Live spots: any booking change in this box (someone frees a spot, the list moves) refreshes the classes.
  const boxId = box?.id
  useEffect(() => {
    if (!boxId) return
    let t: number | undefined
    const ch = supabase.channel(`classes-${boxId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'class_bookings', filter: `box_id=eq.${boxId}` }, () => {
        window.clearTimeout(t); t = window.setTimeout(() => router.refresh(), 600)
      })
      .subscribe()
    return () => { window.clearTimeout(t); supabase.removeChannel(ch) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxId])

  async function book(s: Session) {
    // Re-check with a fresh clock: the screen may have been open a while.
    if (hasStarted(s, todayISO(), nowHM())) {
      fire(REASONS.too_late, 'error'); setClock({ today: todayISO(), now: nowHM() }); router.refresh(); return
    }
    setBusy(s.key)
    try {
      const { data, error } = await supabase.rpc('book_class', { p_slot: s.slotId, p_date: s.date })
      if (error) { fire(friendlyError(error.message), 'error'); return }
      if (data?.ok === false) { fire(REASONS[data.reason] ?? 'No se pudo reservar.', 'error'); router.refresh(); return }
      playSound('success')
      if (data?.status === 'waitlist') {
        fire('La clase está llena: quedaste en lista de espera. Te avisamos si se libera un cupo.', 'info')
      } else {
        const title = classNoticeTitle(s, today)
        fire(title, 'ok')
        systemNotice(classNoticeId(s.slotId, s.date), title, `${box?.name ?? 'Tu box'}. Si no puedes ir, cancela antes de que empiece.`)
      }
      router.refresh()
    } catch (err) {
      fire(friendlyError((err as Error)?.message), 'error')
    } finally {
      setBusy(null)
    }
  }
  async function cancel(s: Session) {
    setBusy(s.key)
    try {
      const { data, error } = await supabase.rpc('cancel_booking', { p_slot: s.slotId, p_date: s.date })
      if (error) { fire(friendlyError(error.message), 'error'); return }
      if (data?.ok === false) { fire(REASONS[data.reason] ?? 'No se pudo cancelar la reserva.', 'error'); router.refresh(); return }
      fire(myStatus(s) === 'waitlist' ? 'Saliste de la lista de espera' : 'Cupo liberado. Si hay lista de espera, entra la siguiente persona.', 'info'); router.refresh()
    } catch (err) {
      fire(friendlyError((err as Error)?.message), 'error')
    } finally {
      setBusy(null)
    }
  }

  /** The single action of a class for the athlete, or null when there is nothing to do. */
  function actionOf(s: Session, st: ClassState, isStarted: boolean): { label: string; run: () => void; primary: boolean } | null {
    if (st === 'available') return { label: 'Reservar', run: () => setConfirming(s), primary: true }
    if (st === 'full') return { label: 'Unirme a la lista de espera', run: () => setConfirming(s), primary: true }
    if ((st === 'booked' || st === 'waitlist') && !isStarted) return { label: st === 'waitlist' ? 'Salir de la lista de espera' : 'Liberar mi cupo', run: () => setCancelling(s), primary: false }
    return null
  }

  const shownToCoach = (s: Session) => scope === 'all' || s.coachId === me || !s.coachId
  // Ring per day: attended = full, booked (or classes to teach) = half.
  const strip: StripDay[] = dates.map(d => {
    const day = sessions.filter(x => x.date === d && !x.cancelled)
    const mineSt = coachView ? [] : day.map(myStatus).filter(Boolean)
    const teach = coachView ? day.filter(x => x.coachId === me) : []
    const progress = coachView
      ? (teach.length === 0 ? 0 : teach.every(x => started(x) && !bookings.some(b => b.slot_id === x.slotId && b.class_date === x.date && b.status === 'booked')) ? 1 : 0.5)
      : (mineSt.length === 0 ? 0 : mineSt.every(x => x === 'attended') ? 1 : 0.5)
    return { date: d, num: Number(d.slice(8)), label: d === today ? 'Hoy' : WEEKDAYS_SHORT[weekdayOf(d)], progress, dot: d === today }
  })
  const list = sessions.filter(s => s.date === day && (!coachView || shownToCoach(s)))
  const activeSlots = slots.filter(s => s.is_active)
  const openSession = sessions.find(s => s.key === open) ?? null
  const detailSession = sessions.find(s => s.key === detail) ?? null
  // On PC the class sheet and the roster open in a side panel next to the week grid.
  const isDesk = useIsDesktop()

  const sheets = (
    <>
      {detailSession && box && !coachView && (() => {
        const mine = myStatus(detailSession)
        const isStarted = started(detailSession)
        const st = classState(detailSession, mine, isStarted)
        return (
          <ClassSheet key={detailSession.key} s={detailSession} box={box} state={st} busy={busy === detailSession.key} inline={isDesk}
            coachName={nameOf(detailSession.coachId)} attendees={attendeesOf(detailSession)} me={me}
            action={actionOf(detailSession, st, isStarted)} onClose={() => setDetail(null)} />
        )
      })()}

      {openSession && box && (
        <RosterSheet key={openSession.key} box={box} me={me} s={openSession} people={people} started={started(openSession)} inline={isDesk}
          bookings={bookings.filter(b => b.slot_id === openSession.slotId && b.class_date === openSession.date && b.status !== 'cancelled')}
          issue={issues.find(i => i.slot_id === openSession.slotId && i.class_date === openSession.date) ?? null}
          onClose={() => setOpen(null)} />
      )}
    </>
  )
  const panelOpen = !!((detailSession && !coachView) || openSession)

  return (
    <>
      <Topbar title={coachView ? 'Mis clases' : 'Clases'} profile={profile} />
      <div className={cn('p-4 lg:p-6 grid grid-cols-1 gap-5 max-w-2xl w-full', DESK_BODY)}>
        <BoxTabs boxes={boxes} current={box?.id ?? ''} base="/classes" />
        {missing && <MigrationNotice />}
        {askCheckin && !coachView && <CheckinCard userId={me} today={today} />}

        {!box ? (
          <Empty icon={<CalendarCheck size={26} />} title="Únete a un box para reservar" body="Con el código de invitación de tu box verás aquí sus clases y tu plan." />
        ) : activeSlots.length === 0 && sessions.length === 0 ? (
          <Empty icon={<CalendarCheck size={26} />} title="Tu box aún no publica horarios" body="Cuando la administración arme la grilla de clases, aquí podrás reservar tu cupo." />
        ) : (
          <>
            {!coachView && !membership && upcoming && (
              <div className="rounded-2xl bg-p p-4 flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-mu">Tu plan</div>
                  <div className="text-[19px] font-medium truncate">{upcoming.plan_name}</div>
                  <div className="text-sm mt-0.5 text-mu">Empieza el {formatDateOnly(upcoming.starts_on, { day: 'numeric', month: 'long' })}</div>
                </div>
                <span className="px-2 py-1 rounded-md bg-p2 text-xs flex-shrink-0">Por empezar</span>
              </div>
            )}
            {!coachView && membership && (
              <div className="rounded-2xl bg-p p-4 flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-mu">Tu plan</div>
                  <div className="text-[19px] font-medium truncate">{membership.plan_name}</div>
                  <div className={cn('text-sm mt-0.5', state === 'expired' || state === 'no_classes' ? 'text-rd' : state === 'expiring' ? 'text-or' : 'text-mu')}>
                    {state === 'frozen' ? 'Congelado' : membership.ends_on < today ? `Venció el ${formatDateOnly(membership.ends_on, { day: 'numeric', month: 'short' })}`
                      : `Vence en ${daysBetween(today, membership.ends_on)} días`}
                    {left !== null ? ` · ${left} ${left === 1 ? 'clase' : 'clases'} por usar` : ''}
                  </div>
                </div>
                <span className="px-2 py-1 rounded-md bg-p2 text-xs flex-shrink-0">{PLAN_STATE_META[state].label}</span>
              </div>
            )}

            {coachView && (
              <Segmented id="classes-scope" value={scope} onChange={setScope} options={[['mine', 'Mis clases'], ['all', 'Todas las clases']]} />
            )}

            <div className="contents lg:hidden">
            <DayStrip days={strip} selected={day} onSelect={d => { playSound('tick'); setDay(d) }} />

            <SectionHeader title={day === today ? 'Hoy' : (() => { const t = formatDateOnly(day, { weekday: 'long', day: 'numeric', month: 'short' }); return t.charAt(0).toUpperCase() + t.slice(1) })()} />

            <ul className="flex flex-col gap-3">
              {list.length === 0 && <li className="text-center text-mu text-sm py-10">{coachView && scope === 'mine' ? 'No tienes clases asignadas este día. Mira "Todas las clases".' : 'Sin clases este día.'}</li>}
              {list.map(s => {
                const mine = myStatus(s)
                const isStarted = started(s)
                const st = classState(s, mine, isStarted)
                const meta = STATE_META[st]
                const issue = issues.find(i => i.slot_id === s.slotId && i.class_date === s.date)
                const coachName = nameOf(s.coachId)?.split(' ')[0] ?? 'Coach por confirmar'
                const { going } = attendeesOf(s)
                const action = coachView ? null : actionOf(s, st, isStarted)
                // The whole card opens the class: who is going, the action and "Añadir al calendario".
                const openCard = () => coachView ? setOpen(s.key) : setDetail(s.key)
                return (
                  <li key={s.key} className={cn('grid grid-cols-[48px_minmax(0,1fr)] gap-3 items-start', s.cancelled && 'opacity-60')}>
                    <span className="mt-3 h-7 rounded-full bg-p2 grid place-items-center text-xs tabular-nums">{timeLabel(s.time)}</span>
                    <div role="button" tabIndex={0} onClick={openCard} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCard() } }}
                      aria-label={`${s.name} ${timeLabel(s.time)}, ${meta.label}`} data-track="class-card"
                      className="tap-card rounded-2xl bg-p p-4 flex items-center gap-3 cursor-pointer text-left">
                      <div className="min-w-0 flex-1">
                        <div className="text-[17px] font-medium truncate">{s.name}</div>
                        <div className="text-sm text-mu truncate">{coachName} · {s.durationMin} min</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span className="px-2 py-1 rounded-md bg-p2 text-xs tabular-nums">{s.booked}/{s.capacity}<span className="text-mu"> cupos</span></span>
                          <span className={cn('px-2 py-1 rounded-md bg-p2 text-xs font-semibold', meta.tone)}>{meta.label}</span>
                          {st === 'waitlist' ? <span className="px-2 py-1 rounded-md bg-or/15 text-or text-xs font-semibold">Eres el {waitPos(s)}° de {s.waitlist}</span>
                            : s.waitlist > 0 && (coachView || st === 'full') && <span className="px-2 py-1 rounded-md bg-p2 text-xs">{s.waitlist} en espera</span>}
                          {s.cancelled && s.cancelReason && <span className="text-xs text-mu truncate">{s.cancelReason}</span>}
                        </div>
                        {!s.cancelled && going.length > 0 && <AttendeeFaces people={going} />}
                        {issue && <div className="text-xs text-or mt-1.5">{issue.status === 'open' ? 'Avisaste que no puedes. Esperando reemplazo.' : 'Ya tiene reemplazo.'}</div>}
                      </div>
                      {s.cancelled ? null : coachView ? (
                        <span aria-hidden className="size-11 rounded-full bg-p2 grid place-items-center flex-shrink-0"><Users size={18} /></span>
                      ) : action && (
                        <button type="button" disabled={busy === s.key}
                          onClick={e => { e.stopPropagation(); action.run() }} aria-label={action.label}
                          className={cn('size-11 rounded-full grid place-items-center flex-shrink-0 active:scale-90 transition-transform disabled:opacity-40',
                            action.primary ? 'bg-t text-bg' : 'bg-p2')}>
                          {action.primary ? <Plus size={18} weight="bold" aria-hidden /> : <X size={18} aria-hidden />}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {!coachView && <p className="text-xs text-mu text-center text-pretty">Toca una clase para ver quiénes van y añadirla a tu calendario. Si no puedes ir, libera tu cupo antes de que empiece: se lo damos a quien está en lista de espera y le avisamos.</p>}
            </div>

            {/* ── PC: the whole week in columns; a class opens in the side panel ── */}
            <div className={cn('hidden lg:grid gap-4 items-start grid-cols-1', panelOpen && 'xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_400px]')}>
              <div className={cn('grid gap-2 min-w-0', dates.length > 7 ? 'grid-cols-8' : 'grid-cols-7')}>
                {dates.map(d => {
                  const dayList = sessions.filter(s => s.date === d && (!coachView || shownToCoach(s)))
                  const isToday = d === today
                  return (
                    <section key={d} className="flex flex-col gap-2 min-w-0" aria-label={dayLong(d)}>
                      <div className={cn('rounded-xl px-2.5 py-2 text-center', isToday ? 'bg-t text-bg' : 'bg-p')}>
                        <div className={cn('text-xs font-semibold', isToday ? 'opacity-70' : 'text-mu')}>{isToday ? 'Hoy' : WEEKDAYS_SHORT[weekdayOf(d)]}</div>
                        <div className="text-[22px] leading-none tabular-nums mt-0.5">{Number(d.slice(8))}</div>
                      </div>
                      {dayList.length === 0 && <div className="text-xs text-fa text-center py-4">Sin clases</div>}
                      {dayList.map(s => {
                        const mine = myStatus(s)
                        const isStarted = started(s)
                        const st = classState(s, mine, isStarted)
                        const meta = STATE_META[st]
                        const action = coachView ? null : actionOf(s, st, isStarted)
                        const issue = issues.find(i => i.slot_id === s.slotId && i.class_date === s.date)
                        const selected = coachView ? open === s.key : detail === s.key
                        const openCard = () => coachView ? setOpen(selected ? null : s.key) : setDetail(selected ? null : s.key)
                        return (
                          <div key={s.key} role="button" tabIndex={0} onClick={openCard} aria-pressed={selected}
                            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCard() } }}
                            aria-label={`${s.name} ${timeLabel(s.time)}, ${meta.label}`} data-track="class-card"
                            className={cn('rounded-xl bg-p p-2.5 cursor-pointer text-left transition-colors hover:bg-p2 flex flex-col gap-1 min-w-0',
                              selected && 'ring-2 ring-inset ring-ac/70', s.cancelled && 'opacity-60')}>
                            <div className="text-xs tabular-nums text-mu">{timeLabel(s.time)} · {s.durationMin} min</div>
                            <div className="text-sm font-medium leading-tight break-words">{s.name}</div>
                            <div className="text-xs text-mu truncate">{nameOf(s.coachId)?.split(' ')[0] ?? 'Coach por confirmar'}</div>
                            <div className="flex items-center justify-between gap-1 mt-0.5">
                              <span className="text-xs tabular-nums">{s.booked}/{s.capacity}</span>
                              <span className={cn('text-[11px] font-semibold truncate', meta.tone)}>{meta.label}</span>
                            </div>
                            {coachView && s.waitlist > 0 && <div className="text-[11px] text-or">{s.waitlist} en espera</div>}
                            {issue && <div className="text-[11px] text-or leading-snug">{issue.status === 'open' ? 'Esperando reemplazo' : 'Con reemplazo'}</div>}
                            {action && (
                              <button type="button" disabled={busy === s.key} onClick={e => { e.stopPropagation(); action.run() }}
                                className={cn('mt-1 h-8 rounded-full text-xs font-semibold transition-transform active:scale-95 disabled:opacity-40',
                                  action.primary ? 'bg-t text-bg' : 'bg-p2 text-t')}>
                                {action.primary ? (st === 'full' ? 'Lista de espera' : 'Reservar') : st === 'waitlist' ? 'Salir' : 'Liberar cupo'}
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </section>
                  )
                })}
              </div>
              {isDesk && panelOpen && sheets}
            </div>
          </>
        )}
      </div>

      {!isDesk && sheets}
      <ConfirmDialog open={!!confirming} onClose={() => setConfirming(null)} busy={!!busy} confirmLabel="Aceptar"
        title="¿Estás seguro que deseas reservar esta clase?"
        body={confirming ? `${confirming.name} · ${dayLong(confirming.date)} · ${timeLabel(confirming.time)}.${confirming.booked >= confirming.capacity ? ' La clase está llena: quedarás en lista de espera.' : ''}` : undefined}
        onConfirm={async () => { const s = confirming; setConfirming(null); if (s) await book(s) }} />

      <ConfirmDialog open={!!cancelling} onClose={() => setCancelling(null)} busy={!!busy} confirmLabel={cancelling && myStatus(cancelling) === 'waitlist' ? 'Salir de la lista' : 'Liberar cupo'}
        title={cancelling && myStatus(cancelling) === 'waitlist' ? '¿Salir de la lista de espera?' : '¿Liberar tu cupo?'}
        body={cancelling ? `${dayLong(cancelling.date)} ${timeLabel(cancelling.time)} · ${cancelling.name}. ${myStatus(cancelling) === 'waitlist' ? 'Pierdes tu lugar en la fila.' : 'Tu cupo pasa a la primera persona de la lista de espera y, si tu plan es por clases, la clase vuelve a tu plan.'}` : undefined}
        onConfirm={async () => { const s = cancelling; setCancelling(null); if (s) await cancel(s) }} />
    </>
  )
}

/** Bottom sheet on phones, side panel next to the week grid on PC. */
function Sheet({ inline, onClose, eyebrow, title, subtitle, children }: {
  inline?: boolean; onClose: () => void; eyebrow: string; title: string; subtitle: string; children: React.ReactNode
}) {
  return inline
    ? <SidePanel eyebrow={eyebrow} title={title} sub={subtitle} onClose={onClose}>{children}</SidePanel>
    : <Modal open onClose={onClose} eyebrow={eyebrow} title={title} subtitle={subtitle}>{children}</Modal>
}

/** Up to four faces and "y N más". */
function AttendeeFaces({ people }: { people: PersonLite[] }) {
  const shown = people.slice(0, 4)
  const first = shown.map(p => p.name.split(' ')[0]).slice(0, 2).join(', ')
  return (
    <div className="flex items-center gap-2 mt-2.5 min-w-0">
      <div className="flex -space-x-2 flex-shrink-0">
        {shown.map(p => <span key={p.id} className="rounded-full ring-2 ring-p"><Avatar name={p.name} src={p.avatar} size={24} /></span>)}
      </div>
      <span className="text-xs text-mu truncate">{first}{people.length > 2 ? ` y ${people.length - 2} más` : ''}</span>
    </div>
  )
}

/** Athlete: one class in detail. Who is going, the one action, and "Añadir al calendario" once booked. */
function ClassSheet({ s, box, state, busy, coachName, attendees, me, action, onClose, inline }: {
  s: Session; box: Box; state: ClassState; busy: boolean; coachName: string | null; me: string; inline?: boolean
  attendees: { going: PersonLite[]; waiting: PersonLite[] }
  action: { label: string; run: () => void; primary: boolean } | null
  onClose: () => void
}) {
  const meta = STATE_META[state]
  const cal = { name: s.name, date: s.date, time: s.time, durationMin: s.durationMin, boxName: box.name, coachName }
  const row = (p: PersonLite) => (
    <li key={p.id} className="flex items-center gap-3 px-3 min-h-[52px]">
      <Avatar name={p.name} src={p.avatar} size={32} />
      <span className="text-[15px] flex-1 truncate">{p.name}{p.id === me ? ' (tú)' : ''}</span>
    </li>
  )
  return (
    <Sheet inline={inline} onClose={onClose} eyebrow={dayLong(s.date)} title={`${timeLabel(s.time)} · ${s.name}`}
      subtitle={`${coachName ?? 'Coach por confirmar'} · ${s.durationMin} min · ${s.booked} de ${s.capacity} cupos`}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <span className={cn('px-2.5 py-1 rounded-md bg-p2 text-sm font-semibold', meta.tone)}>{meta.label}</span>
          {s.cancelled && s.cancelReason && <span className="text-sm text-mu truncate">{s.cancelReason}</span>}
        </div>

        {action && (
          <button type="button" disabled={busy} onClick={action.run}
            className={cn('h-12 rounded-full font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] transition-transform disabled:opacity-50',
              action.primary ? 'bg-t text-bg' : 'bg-rd/15 text-rd')}>
            {action.primary ? <Plus size={16} weight="bold" /> : <X size={16} weight="bold" />}{busy ? 'Un momento…' : action.label}
          </button>
        )}

        {state === 'booked' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <a href={googleCalendarUrl(cal)} target="_blank" rel="noopener noreferrer" data-track="class-gcal"
              className="h-11 rounded-full bg-p2 text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform">
              <CalendarPlus size={18} aria-hidden /> Añadir a Google Calendar
            </a>
            <button type="button" onClick={() => downloadIcs(cal)} data-track="class-ics"
              className="h-11 rounded-full bg-p2 text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform">
              <DownloadSimple size={18} aria-hidden /> Calendario del iPhone (.ics)
            </button>
          </div>
        )}

        <div>
          <div className="text-xs font-semibold text-mu mb-2">{attendees.going.length ? `Van ${attendees.going.length}` : 'Quiénes van'}</div>
          {attendees.going.length === 0
            ? <p className="text-sm text-mu">Nadie se ha inscrito todavía.</p>
            : <ul className="rounded-2xl bg-p2 overflow-hidden divide-y divide-[var(--ln)]">{attendees.going.map(row)}</ul>}
        </div>
        {attendees.waiting.length > 0 && (
          <div>
            <div className="text-xs font-semibold text-mu mb-2">En lista de espera ({attendees.waiting.length})</div>
            <ul className="rounded-2xl bg-p2 overflow-hidden divide-y divide-[var(--ln)]">{attendees.waiting.map(row)}</ul>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/** Coach: who is coming, take attendance, add a walk-in, or report that you can't teach it. */
function RosterSheet({ box, me, s, people, bookings, issue, started, onClose, inline }: {
  box: Box; me: string; s: Session; people: PersonLite[]; bookings: ClassBooking[]; issue: CoachIssue | null; started: boolean; onClose: () => void; inline?: boolean
}) {
  const router = useRouter()
  const { fire } = useToast()
  const supabase = createClient()
  const [busy, setBusy] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [reason, setReason] = useState('')
  const [walkIn, setWalkIn] = useState('')
  const who = (id: string) => people.find(p => p.id === id)
  const inClass = new Set(bookings.map(b => b.user_id))
  const others = people.filter(p => !inClass.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  const sorted = [...bookings].sort((a, b) => (a.status === 'waitlist' ? 1 : 0) - (b.status === 'waitlist' ? 1 : 0) || (a.created_at < b.created_at ? -1 : 1))
  // Attendance is taken once the class has started.
  const canMark = started
  const pending = sorted.filter(b => b.status === 'booked')

  async function call(p: PromiseLike<{ data?: any; error: any }>, ok?: string) {
    setBusy(true)
    const { error, data } = await p
    setBusy(false)
    if (error || data?.ok === false) { fire(error ? friendlyError(error.message) : STAFF_REASONS[data.reason] ?? 'No se pudo. Inténtalo de nuevo.', 'error'); return false }
    if (data?.status === 'waitlist') fire('La clase está llena: quedó en lista de espera. Sube el cupo en Horarios para que cuente.', 'info')
    else if (ok) fire(ok, 'ok')
    router.refresh()
    return true
  }

  async function markAll() {
    setBusy(true)
    let failed = 0
    for (const b of pending) {
      const { data, error } = await supabase.rpc('mark_attendance', { p_booking: b.id, p_status: 'attended' })
      if (error || data?.ok === false) failed++
    }
    setBusy(false)
    if (failed) fire(failed === pending.length ? 'No se pudo marcar la asistencia. Inténtalo de nuevo.' : `Faltaron ${failed} por marcar. Inténtalo de nuevo.`, 'error')
    else fire(pending.length === 1 ? 'Marcado como presente' : `${pending.length} marcados como presentes`, 'ok')
    router.refresh()
  }

  return (
    <>
      <Sheet inline={inline} onClose={onClose} eyebrow={`${WEEKDAYS[weekdayOf(s.date)]} ${formatDateOnly(s.date, { day: 'numeric', month: 'long' })}`} title={`${s.time} · ${s.name}`}
        subtitle={`${s.booked} de ${s.capacity} inscritos${canMark ? '. Marca quién vino.' : ''}`}>
        <div className="flex flex-col gap-4">
          {canMark && pending.length > 0 && (
            <button type="button" disabled={busy} onClick={markAll} className="h-12 rounded-full bg-t text-bg font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] transition-transform disabled:opacity-50"><Check size={16} weight="bold" /> Marcar todos presentes</button>
          )}
          {sorted.length === 0 ? <p className="text-sm text-mu">Nadie se ha inscrito todavía.</p> : (
            <ul className="rounded-2xl bg-p2 overflow-hidden divide-y divide-[var(--ln)]">
              {sorted.map(b => {
                const p = who(b.user_id)
                return (
                  <li key={b.id} className="flex items-center gap-3 px-3 min-h-[60px]">
                    <Avatar name={p?.name ?? '?'} src={p?.avatar} size={36} />
                    <span className="text-[16px] flex-1 truncate">{p?.name ?? 'Persona'}</span>
                    {b.status === 'waitlist' ? <span className="text-xs font-semibold text-or pr-2">En espera</span> : canMark ? (
                      <div className="flex gap-1">
                        <button type="button" disabled={busy} aria-label="Asistió" aria-pressed={b.status === 'attended'}
                          onClick={() => call(supabase.rpc('mark_attendance', { p_booking: b.id, p_status: b.status === 'attended' ? 'booked' : 'attended' }))}
                          className={cn('size-10 rounded-full grid place-items-center', b.status === 'attended' ? 'bg-t text-bg' : 'bg-p text-mu')}><Check size={18} weight="bold" /></button>
                        <button type="button" disabled={busy} aria-label="No vino" aria-pressed={b.status === 'no_show'}
                          onClick={() => call(supabase.rpc('mark_attendance', { p_booking: b.id, p_status: b.status === 'no_show' ? 'booked' : 'no_show' }))}
                          className={cn('size-10 rounded-full grid place-items-center', b.status === 'no_show' ? 'bg-rd text-white' : 'bg-p text-mu')}><X size={18} weight="bold" /></button>
                      </div>
                    ) : <span className="text-xs text-mu pr-2">Inscrito</span>}
                  </li>
                )
              })}
            </ul>
          )}

          <div>
            <label className={labelCls} htmlFor="walkin">Agregar a alguien que llegó sin reservar</label>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <select id="walkin" className={selectCls} value={walkIn} onChange={e => setWalkIn(e.target.value)}>
                <option value="">Elegir persona</option>
                {others.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <Button disabled={!walkIn || busy} aria-label="Agregar"
                onClick={async () => { if (await call(supabase.rpc('book_class', { p_slot: s.slotId, p_date: s.date, p_user: walkIn }), 'Agregado a la clase')) setWalkIn('') }}><UserPlus size={18} /></Button>
            </div>
          </div>

          {s.coachId === me && !started && (
            issue?.status === 'open' ? (
              <div className="p-3.5 rounded-2xl bg-or/10 text-sm flex items-center gap-3">
                <span className="flex-1 text-or">Avisaste que no puedes dar esta clase.</span>
                <button type="button" disabled={busy} className="text-sm font-semibold underline"
                  onClick={() => setWithdrawing(true)}>Retirar aviso</button>
              </div>
            ) : !issue && (
              <button type="button" onClick={() => setReporting(true)} className="h-11 rounded-full bg-rd/15 text-rd text-sm font-bold flex items-center justify-center gap-2">
                <Warning size={16} /> No puedo dar esta clase
              </button>
            )
          )}
        </div>
      </Sheet>

      <ConfirmDialog open={withdrawing} onClose={() => setWithdrawing(false)} busy={busy} confirmLabel="Retirar aviso" title="¿Sí puedes dar la clase?"
        body="Se retira tu aviso y la administración deja de buscar reemplazo."
        onConfirm={async () => { if (issue && await call(supabase.from('coach_issues').delete().eq('id', issue.id), 'Aviso retirado')) setWithdrawing(false) }} />
      <Modal open={reporting} onClose={() => setReporting(false)} title="Avisar a la administración" subtitle="Le llega una alerta para asignar a otro coach en esta clase.">
        <form onSubmit={async e => {
          e.preventDefault()
          if (await call(supabase.from('coach_issues').insert({ box_id: box.id, coach_id: me, slot_id: s.slotId, class_date: s.date, reason: reason.trim() || null, status: 'open' }), 'Aviso enviado')) { setReporting(false); onClose() }
        }}>
          <Field label="Motivo (opcional)" maxLength={300} value={reason} onChange={e => setReason(e.target.value)} placeholder="Enfermedad, viaje, tope de horario…" />
          <ModalActions secondary="Volver" primary="Enviar aviso" onSecondary={() => setReporting(false)} primaryType="submit" busy={busy} />
        </form>
      </Modal>
    </>
  )
}
