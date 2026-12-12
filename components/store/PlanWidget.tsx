'use client'
import Link from 'next/link'
import { Ticket, CaretRight, Storefront } from '@/components/ui/icons'
import { ClassesBar, fmtDay } from '@/components/store/shared'
import { PLAN_STATE_META } from '@/lib/utils/membership'
import { todayISO } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import type { HomePlan } from '@/components/store/data'

/** Home widget "Tu plan": the plan in force, what is left of it and a shortcut to the store. */
export function PlanWidget({ plan }: { plan: HomePlan | null | undefined }) {
  if (plan === undefined) return null
  const today = todayISO()

  if (!plan) {
    return (
      <Link href="/store" className="tap-card flex items-center gap-4 rounded-[24px] bg-p p-4">
        <span className="size-11 rounded-2xl bg-ac/15 text-ac grid place-items-center flex-shrink-0"><Ticket size={22} weight="duotone" aria-hidden /></span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold">No tienes un plan activo</span>
          <span className="block text-mu text-sm mt-0.5">Ver planes de tu box</span>
        </span>
        <CaretRight size={18} className="text-fa" aria-hidden />
      </Link>
    )
  }

  const notStarted = plan.startsOn > today
  const live = !notStarted && (plan.state === 'active' || plan.state === 'expiring')
  const storeHref = `/store?box=${plan.boxId}`
  const headline = notStarted ? `Empieza el ${fmtDay(plan.startsOn, today)}`
    : plan.state === 'frozen' ? 'Plan congelado'
    : plan.state === 'expired' ? `Venció el ${fmtDay(plan.endsOn, today)}`
    : plan.kind === 'classes' && plan.classesTotal !== null ? `Te quedan ${plan.classesLeft} de ${plan.classesTotal} clases`
    : plan.daysLeft === 0 ? 'Hoy es tu último día' : `Te ${plan.daysLeft === 1 ? 'queda 1 día' : `quedan ${plan.daysLeft} días`}`

  return (
    <section aria-label="Tu plan" className={cn('rounded-[24px] p-5 relative overflow-hidden', live ? 'bg-ac text-onac' : 'bg-p')}>
      <Ticket size={130} weight="fill" className="absolute -right-6 -bottom-9 opacity-15 pointer-events-none" aria-hidden />
      <Link href={`/plan?box=${plan.boxId}`} className="block relative">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={cn('text-[13px] font-semibold', live ? 'opacity-80' : 'text-mu')}>Tu plan{plan.boxName ? ` · ${plan.boxName}` : ''}</span>
          {!live && !notStarted && <span className={cn('text-[11px] font-bold px-2 py-0.5 rounded-full', plan.state === 'frozen' ? 'bg-bl/15 text-bl' : 'bg-rd/15 text-rd')}>{PLAN_STATE_META[plan.state].label}</span>}
          {plan.state === 'expiring' && !notStarted && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-onac text-ac">Por vencer</span>}
        </div>
        <div className="font-display text-[26px] font-bold leading-tight mt-1 tracking-tight break-words max-w-[22ch]">{plan.name}</div>
        <div className="font-semibold mt-2">{headline}</div>
        {!notStarted && plan.kind === 'classes' && plan.classesTotal !== null && (
          <div className="mt-2 max-w-sm"><ClassesBar used={plan.classesUsed} total={plan.classesTotal} onAccent={live} /></div>
        )}
        <p className={cn('text-sm mt-2', live ? 'opacity-80' : 'text-mu')}>
          {notStarted ? `Vence el ${fmtDay(plan.endsOn, today)}`
            : plan.state === 'expired' ? 'Renueva para seguir reservando clases'
            : `${plan.kind === 'classes' ? '' : 'Clases ilimitadas · '}Vence el ${fmtDay(plan.endsOn, today)}`}
          {plan.upcoming && !notStarted ? ` · renovación lista` : ''}
        </p>
      </Link>
      <Link href={storeHref} className={cn('relative mt-4 inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-sm font-bold', live ? 'bg-onac text-ac' : 'bg-ac text-onac')}>
        <Storefront size={16} aria-hidden /> Compra aquí
      </Link>
    </section>
  )
}
