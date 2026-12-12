'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { Empty, MigrationNotice } from '@/components/manage/ui'
import { Ticket, Storefront, CaretRight, Snowflake, ClockCounterClockwise, Users } from '@/components/ui/icons'
import { BoxSwitch, ClassesBar, fmtDay } from '@/components/store/shared'
import { createClient } from '@/lib/supabase/client'
import {
  currentMembership, upcomingMembership, planSnapshot, PLAN_STATE_META, MEMBERSHIP_EVENT_LABEL, REQUEST_STATUS_META, money, isMissingFunction,
  type PlanRequest,
} from '@/lib/utils/membership'
import { friendlyError } from '@/lib/utils/errors'
import { cn } from '@/lib/utils/cn'
import type { BoxLite } from '@/components/store/data'
import type { Profile, Membership, MembershipEvent, MembershipPlan } from '@/lib/types/database'

type Tone = 'green' | 'orange' | 'red' | 'blue' | 'neutral'

function historyStatus(m: Membership, current: Membership | null, today: string): { label: string; color: Tone } {
  if (m.status === 'cancelled') return { label: 'Cancelado', color: 'neutral' }
  if (m.status === 'frozen') return { label: 'Congelado', color: 'blue' }
  if (m.starts_on > today) return { label: 'Próximo', color: 'blue' }
  if (m.ends_on < today) return { label: 'Terminado', color: 'neutral' }
  if (current && m.id === current.id) return PLAN_STATE_META[planSnapshot(m, today).state]
  return { label: 'Vigente', color: 'green' }
}

function eventDetail(e: MembershipEvent): string | null {
  if (e.type === 'reactivated' && e.days) return `Se sumaron ${e.days} ${e.days === 1 ? 'día' : 'días'} al vencimiento`
  return e.reason
}

export function MyPlanView({ profile, box, boxes, today, memberships, events, plans, requests, missing, requestsMissing }: {
  profile: Profile; box: BoxLite | null; boxes: BoxLite[]; today: string
  memberships: Membership[]; events: MembershipEvent[]; plans: MembershipPlan[]; requests: PlanRequest[]
  missing: boolean; requestsMissing: boolean
}) {
  const router = useRouter()
  const { fire } = useToast()
  const [withdraw, setWithdraw] = useState<PlanRequest | null>(null)
  const [busy, setBusy] = useState(false)

  const current = useMemo(() => currentMembership(memberships, today), [memberships, today])
  const next = useMemo(() => upcomingMembership(memberships, today), [memberships, today])
  const snap = current ? planSnapshot(current, today) : null
  const planById = useMemo(() => new Map(plans.map(p => [p.id, p])), [plans])
  const msById = useMemo(() => new Map(memberships.map(m => [m.id, m])), [memberships])
  const history = useMemo(() => [...memberships].sort((a, b) => (a.starts_on < b.starts_on ? 1 : a.starts_on > b.starts_on ? -1 : a.created_at < b.created_at ? 1 : -1)), [memberships])
  const open = requests.filter(r => r.status === 'pending')
  const storeHref = box ? `/store?box=${box.id}` : '/store'

  async function doWithdraw() {
    if (!withdraw) return
    setBusy(true)
    const { data, error } = await createClient().rpc('cancel_plan_request', { p_id: withdraw.id })
    setBusy(false)
    if (error) { fire(isMissingFunction(error) ? 'Esto todavía no está disponible.' : friendlyError(error.message), 'error'); return }
    if (data && data.ok === false) fire('Tu box ya revisó esa solicitud.', 'info')
    else fire('Solicitud retirada', 'ok')
    setWithdraw(null); router.refresh()
  }

  return (
    <>
      <Topbar title="Mi plan" profile={profile} />
      <div className="p-4 lg:p-6 lg:px-8 xl:px-10 grid grid-cols-1 gap-4 max-w-2xl lg:max-w-none 2xl:max-w-[1600px] w-full min-w-0">
        {box && <BoxSwitch boxes={boxes} current={box.id} base="/plan" />}
        {!box ? (
          <Empty icon={<Users size={26} />} title="Aún no estás en un box" body="Únete con el código que te da tu coach y aquí verás tu plan."
            action={<Link href="/settings/boxes" className="h-12 px-6 rounded-full bg-t text-bg font-bold grid place-items-center">Unirme a un box</Link>} />
        ) : missing ? <MigrationNotice /> : (
          <div className="contents lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
          <div className="contents lg:flex lg:flex-col lg:gap-4 lg:min-w-0">
            {/* Current plan */}
            {snap && current ? (
              <section aria-label="Plan actual"
                className={cn('rounded-[24px] p-5 relative overflow-hidden', snap.state === 'active' || snap.state === 'expiring' ? 'bg-ac text-onac' : 'bg-p')}>
                <Ticket size={140} weight="fill" className="absolute -right-8 -bottom-10 opacity-10 pointer-events-none" aria-hidden />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold opacity-80">Tu plan en {box.name}</p>
                    <h2 className="font-display text-3xl font-bold tracking-tight leading-tight break-words">{snap.name}</h2>
                  </div>
                  {snap.state === 'active' || snap.state === 'expiring'
                    ? <span className="flex-shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-onac text-ac">{PLAN_STATE_META[snap.state].label}</span>
                    : <Badge color={PLAN_STATE_META[snap.state].color} className="flex-shrink-0">{PLAN_STATE_META[snap.state].label}</Badge>}
                </div>

                {snap.kind === 'classes' && snap.classesTotal !== null ? (
                  <div className="mt-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-5xl font-bold tracking-tight tabular-nums leading-none">{snap.classesLeft}</span>
                      <span className="text-sm font-semibold opacity-80">de {snap.classesTotal} clases disponibles</span>
                    </div>
                    <div className="mt-3"><ClassesBar used={snap.classesUsed} total={snap.classesTotal} onAccent={snap.state === 'active' || snap.state === 'expiring'} /></div>
                    <p className="text-sm mt-2 opacity-80 tabular-nums">{snap.classesUsed} {snap.classesUsed === 1 ? 'usada' : 'usadas'} · {snap.classesLeft} {snap.classesLeft === 1 ? 'disponible' : 'disponibles'}</p>
                  </div>
                ) : (
                  <p className="mt-4 font-display text-2xl font-bold tracking-tight">Clases ilimitadas</p>
                )}

                <p className="text-sm mt-3 opacity-90">
                  {snap.state === 'frozen' && current.frozen_on ? <><Snowflake size={14} className="inline -mt-0.5 mr-1" aria-hidden />Congelado desde el {fmtDay(current.frozen_on, today)}. Los días congelados se suman al vencimiento.</>
                    : snap.state === 'expired' ? <>Venció el {fmtDay(snap.endsOn, today)}.</>
                    : <>Vence el {fmtDay(snap.endsOn, today)} · {snap.daysLeft === 0 ? 'último día' : `${snap.daysLeft === 1 ? 'queda 1 día' : `quedan ${snap.daysLeft} días`}`}</>}
                </p>

                <Link href={storeHref}
                  className={cn('mt-4 inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-sm font-bold', snap.state === 'active' || snap.state === 'expiring' ? 'bg-onac text-ac' : 'bg-ac text-onac')}>
                  Comprar o renovar <CaretRight size={16} weight="bold" aria-hidden />
                </Link>
              </section>
            ) : (
              <Card className="flex flex-col gap-3">
                <span className="size-12 rounded-2xl bg-ac/15 text-ac grid place-items-center"><Ticket size={24} weight="duotone" aria-hidden /></span>
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight">{next ? `Tu plan empieza el ${fmtDay(next.starts_on, today)}` : 'No tienes un plan activo'}</h2>
                  <p className="text-mu text-sm mt-1">{next ? `${next.plan_name} · vence el ${fmtDay(next.ends_on, today)}.` : `Mira los planes de ${box.name} y compra el tuyo desde la app.`}</p>
                </div>
                <Link href={storeHref} className="self-start inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-ac text-onac text-sm font-bold">
                  <Storefront size={18} aria-hidden /> Comprar o renovar
                </Link>
              </Card>
            )}

            {current && next && (
              <Card padding={false} className="p-4 flex items-center gap-3">
                <span className="size-10 rounded-xl bg-gr/15 text-gr grid place-items-center flex-shrink-0"><ClockCounterClockwise size={20} aria-hidden /></span>
                <p className="text-sm min-w-0"><span className="font-semibold">Renovación lista:</span> <span className="text-mu">{next.plan_name} desde el {fmtDay(next.starts_on, today)} hasta el {fmtDay(next.ends_on, today)}.</span></p>
              </Card>
            )}

            {/* Purchase requests */}
            {!requestsMissing && open.length > 0 && (
              <section className="grid grid-cols-1 gap-2">
                <h3 className="text-xs font-semibold text-mu px-1">Solicitudes de compra</h3>
                {open.map(r => (
                  <Card key={r.id} padding={false} className="p-4 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold truncate">{planById.get(r.plan_id)?.name ?? 'Plan'}</p>
                      <p className="text-xs text-mu">Enviada el {fmtDay(r.created_at.slice(0, 10), today)} · {REQUEST_STATUS_META[r.status].label}</p>
                    </div>
                    <button type="button" onClick={() => setWithdraw(r)} className="h-9 px-3.5 rounded-full bg-p2 text-sm font-semibold flex-shrink-0">Retirar</button>
                  </Card>
                ))}
              </section>
            )}

          </div>
          <div className="contents lg:flex lg:flex-col lg:gap-4 lg:min-w-0">
            {/* History */}
            <section className="grid grid-cols-1 gap-2">
              <h3 className="text-xs font-semibold text-mu px-1">Historial de planes</h3>
              {history.length === 0 ? (
                <Card><p className="text-sm text-mu">Todavía no tienes planes en este box.</p></Card>
              ) : (
                <ul className="grid grid-cols-1 gap-2">
                  {history.map(m => {
                    const st = historyStatus(m, current, today)
                    const plan = m.plan_id ? planById.get(m.plan_id) : undefined
                    return (
                      <li key={m.id} className="p-4 rounded-[20px] bg-p flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold break-words">{m.plan_name}</p>
                          <p className="text-xs text-mu mt-0.5">{fmtDay(m.starts_on, today)} → {fmtDay(m.ends_on, today)}{m.kind === 'classes' ? ` · ${m.classes_used}/${m.classes_total ?? 0} clases` : ' · ilimitado'}</p>
                          {plan?.price != null && <p className="text-xs text-mu mt-0.5 tabular-nums">{money(plan.price, plan.currency)}</p>}
                        </div>
                        <Badge color={st.color} className="flex-shrink-0">{st.label}</Badge>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            {/* Requests already decided */}
            {!requestsMissing && requests.some(r => r.status !== 'pending') && (
              <section className="grid grid-cols-1 gap-2">
                <h3 className="text-xs font-semibold text-mu px-1">Compras pedidas desde la app</h3>
                <ul className="grid grid-cols-1 gap-2">
                  {requests.filter(r => r.status !== 'pending').map(r => (
                    <li key={r.id} className="p-4 rounded-[20px] bg-p flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold break-words">{planById.get(r.plan_id)?.name ?? 'Plan'}</p>
                        <p className="text-xs text-mu mt-0.5">Pedida el {fmtDay(r.created_at.slice(0, 10), today)}{r.status === 'rejected' && r.reason ? ` · ${r.reason}` : ''}</p>
                      </div>
                      <Badge color={REQUEST_STATUS_META[r.status].color} className="flex-shrink-0">{REQUEST_STATUS_META[r.status].label}</Badge>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Plan movements */}
            {events.length > 0 && (
              <section className="grid grid-cols-1 gap-2">
                <h3 className="text-xs font-semibold text-mu px-1">Movimientos del plan</h3>
                <Card padding={false} className="p-2">
                  <ul>
                    {events.map(e => {
                      const detail = eventDetail(e)
                      return (
                        <li key={e.id} className="flex items-start gap-3 p-3">
                          <span className="text-xs text-mu w-16 flex-shrink-0 pt-0.5 tabular-nums">{fmtDay(e.happened_on, today)}</span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">{MEMBERSHIP_EVENT_LABEL[e.type] ?? 'Cambio'}{msById.get(e.membership_id) && e.type !== 'assigned' && e.type !== 'renewed' ? ` · ${msById.get(e.membership_id)?.plan_name}` : ''}</span>
                            {detail && <span className="block text-xs text-mu break-words">{detail}</span>}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </Card>
              </section>
            )}
          </div>
          </div>
        )}
      </div>

      <ConfirmDialog open={!!withdraw} onClose={() => setWithdraw(null)} busy={busy} onConfirm={doWithdraw} confirmLabel="Retirar"
        title="¿Retirar la solicitud?" body="Tu box ya no la verá. Si ya pagaste, avísales por otro medio." />
    </>
  )
}
