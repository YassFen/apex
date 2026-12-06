'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Topbar } from '@/components/layout/Topbar'
import { DayStrip, SectionHeader, type StripDay } from '@/components/ui/kit'
import { Button } from '@/components/ui/Button'
import { Field, labelCls } from '@/components/ui/Field'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Avatar, BoxTabs, Empty, MigrationNotice, selectCls } from '@/components/manage/ui'
import { CalendarCheck, Check, Plus, Users, X, Warning, UserPlus } from '@/components/ui/icons'
import { createClient } from '@/lib/supabase/client'
import { useShell } from '@/lib/hooks/useShell'
import { addDaysISO, daysBetween, formatDateOnly } from '@/lib/utils/dates'
import { PLAN_STATE_META, classesLeft, planState } from '@/lib/utils/membership'
import { WEEKDAYS, WEEKDAYS_SHORT, buildSessions, hasStarted, nowHM, weekdayOf, type Session } from '@/lib/utils/schedule'
import { Segmented } from '@/components/ui/motion'
import { friendlyError } from '@/lib/utils/errors'
import { CheckinCard } from '@/components/wellness/CheckinCard'
import { playSound } from '@/lib/utils/sound'
import { cn } from '@/lib/utils/cn'
import type { PersonLite } from '@/components/manage/ScheduleView'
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
  const [cancelling, setCancelling] = useState<Session | null>(null)
  // Classes that already started can't be booked or cancelled by the athlete.
  const now = nowHM()
  const started = (s: Session) => hasStarted(s, today, now)
  const sessions = useMemo(() => buildSessions(slots, overrides, bookings, first, addDaysISO(today, 6), today, now), [slots, overrides, bookings, first, today, now])
  const iTeach = sessions.some(s => s.coachId === me)
  // "Mis clases": mine plus the ones nobody is assigned to. "Todas": every class of the box.
  const [scope, setScope] = useState<'mine' | 'all'>(iTeach ? 'mine' : 'all')
  const nameOf = (id: string | null) => people.find(p => p.id === id)?.name ?? null
  const myStatus = (s: Session) => bookings.find(b => b.slot_id === s.slotId && b.class_date === s.date && b.user_id === me && b.status !== 'cancelled')?.status ?? null
  const state = planState(membership, today)
  const left = classesLeft(membership)

  async function book(s: Session) {
    setBusy(s.key)
    const { data, error } = await supabase.rpc('book_class', { p_slot: s.slotId, p_date: s.date })
    setBusy(null)
    if (error) { fire(friendlyError(error.message), 'error'); return }
    if (data?.ok === false) { fire(REASONS[data.reason] ?? 'No se pudo reservar.', 'error'); return }
    playSound('success')
    fire(data?.status === 'waitlist' ? 'Clase llena: quedaste en lista de espera' : 'Reserva lista', data?.status === 'waitlist' ? 'info' : 'ok')
    router.refresh()
  }
  async function cancel(s: Session) {
    setBusy(s.key)
    const { data, error } = await supabase.rpc('cancel_booking', { p_slot: s.slotId, p_date: s.date })
    setBusy(null)
    if (error) { fire(friendlyError(error.message), 'error'); return }
    if (data?.ok === false) { fire(REASONS[data.reason] ?? 'No se pudo cancelar la reserva.', 'error'); router.refresh(); return }
    fire('Reserva cancelada', 'info'); router.refresh()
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

  return (
    <>
      <Topbar title={coachView ? 'Mis clases' : 'Clases'} profile={profile} />
      <div className="p-4 lg:p-6 grid grid-cols-1 gap-5 max-w-2xl w-full">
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

            <DayStrip days={strip} selected={day} onSelect={d => { playSound('tick'); setDay(d) }} />

            <SectionHeader title={day === today ? 'Hoy' : (() => { const t = formatDateOnly(day, { weekday: 'long', day: 'numeric', month: 'short' }); return t.charAt(0).toUpperCase() + t.slice(1) })()} />

            <ul className="flex flex-col gap-3">
              {list.length === 0 && <li className="text-center text-mu text-sm py-10">{coachView && scope === 'mine' ? 'No tienes clases asignadas este día. Mira "Todas las clases".' : 'Sin clases este día.'}</li>}
              {list.map(s => {
                const mine = myStatus(s)
                const full = s.booked >= s.capacity
                const issue = issues.find(i => i.slot_id === s.slotId && i.class_date === s.date)
                const [hh, mm] = s.time.split(':')
                const coachName = nameOf(s.coachId)?.split(' ')[0] ?? 'Coach por confirmar'
                const chip = s.cancelled ? 'Cancelada' : mine === 'attended' ? 'Asististe' : mine === 'waitlist' ? 'En espera' : mine ? 'Reservada' : full ? 'Llena' : started(s) ? 'Ya empezó' : null
                return (
                  <li key={s.key} className={cn('grid grid-cols-[48px_minmax(0,1fr)] gap-3 items-start', s.cancelled && 'opacity-60')}>
                    <span className="mt-3 h-7 rounded-full bg-p2 grid place-items-center text-xs tabular-nums">{Number(hh)}:{mm}</span>
                    <div className="rounded-2xl bg-p p-4 flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[17px] font-medium truncate">{s.name}</div>
                        <div className="text-sm text-mu truncate">{coachName} · {s.durationMin} min</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span className="px-2 py-1 rounded-md bg-p2 text-xs tabular-nums">{s.booked}/{s.capacity}<span className="text-mu"> cupos</span></span>
                          {chip && <span className={cn('px-2 py-1 rounded-md bg-p2 text-xs', mine && !s.cancelled && 'text-gr', mine === 'waitlist' && 'text-or')}>{chip}</span>}
                          {coachView && s.waitlist > 0 && <span className="px-2 py-1 rounded-md bg-p2 text-xs">{s.waitlist} en espera</span>}
                          {s.cancelled && s.cancelReason && <span className="text-xs text-mu truncate">{s.cancelReason}</span>}
                        </div>
                        {issue && <div className="text-xs text-or mt-1.5">{issue.status === 'open' ? 'Avisaste que no puedes. Esperando reemplazo.' : 'Ya tiene reemplazo.'}</div>}
                      </div>
                      {s.cancelled ? null : coachView ? (
                        <button type="button" onClick={() => setOpen(s.key)} aria-label={`Lista de ${s.name} ${s.time}`}
                          className="size-11 rounded-full bg-p2 grid place-items-center flex-shrink-0 active:scale-90 transition-transform"><Users size={18} aria-hidden /></button>
                      ) : mine ? (
                        <button type="button" disabled={busy === s.key || started(s)} onClick={() => setCancelling(s)} aria-label="Cancelar reserva"
                          className="size-11 rounded-full bg-p2 grid place-items-center flex-shrink-0 active:scale-90 transition-transform disabled:opacity-40"><X size={18} aria-hidden /></button>
                      ) : started(s) ? null : (
                        <button type="button" disabled={busy === s.key} onClick={() => book(s)} aria-label={full ? 'Anotarme en la lista de espera' : 'Reservar'}
                          className="size-11 rounded-full bg-t text-bg grid place-items-center flex-shrink-0 active:scale-90 transition-transform disabled:opacity-40"><Plus size={18} weight="bold" aria-hidden /></button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {!coachView && <p className="text-xs text-mu text-center text-pretty">Toca la X de una reserva para cancelarla antes de que empiece la clase.</p>}
          </>
        )}
      </div>

      <ConfirmDialog open={!!cancelling} onClose={() => setCancelling(null)} busy={!!busy} confirmLabel="Cancelar reserva"
        title="¿Cancelar tu reserva?" body={cancelling ? `${WEEKDAYS[weekdayOf(cancelling.date)]} ${cancelling.time} · ${cancelling.name}. Si tu plan es por clases, la clase vuelve a tu plan.` : undefined}
        onConfirm={async () => { if (cancelling) await cancel(cancelling); setCancelling(null) }} />

      {openSession && box && (
        <RosterSheet key={openSession.key} box={box} me={me} s={openSession} people={people} started={started(openSession)}
          bookings={bookings.filter(b => b.slot_id === openSession.slotId && b.class_date === openSession.date && b.status !== 'cancelled')}
          issue={issues.find(i => i.slot_id === openSession.slotId && i.class_date === openSession.date) ?? null}
          onClose={() => setOpen(null)} />
      )}
    </>
  )
}

/** Coach: who is coming, take attendance, add a walk-in, or report that you can't teach it. */
function RosterSheet({ box, me, s, people, bookings, issue, started, onClose }: {
  box: Box; me: string; s: Session; people: PersonLite[]; bookings: ClassBooking[]; issue: CoachIssue | null; started: boolean; onClose: () => void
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
      <Modal open onClose={onClose} eyebrow={`${WEEKDAYS[weekdayOf(s.date)]} ${formatDateOnly(s.date, { day: 'numeric', month: 'long' })}`} title={`${s.time} · ${s.name}`}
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
      </Modal>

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
