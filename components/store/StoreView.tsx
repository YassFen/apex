'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { labelCls } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { Empty, MigrationNotice } from '@/components/manage/ui'
import { Storefront, Ticket, Users, CaretRight, ArrowSquareOut, Bank, Copy, Check, PaperPlaneTilt, Info } from '@/components/ui/icons'
import { BoxSwitch, fmtDay } from '@/components/store/shared'
import { createClient } from '@/lib/supabase/client'
import {
  currentMembership, planSnapshot, planSummary, money, safePaymentUrl, renewalStart, PAYMENT_FIELDS,
  type StorePlan, type PaymentInfo, type PlanRequest,
} from '@/lib/utils/membership'
import { friendlyError } from '@/lib/utils/errors'
import { cn } from '@/lib/utils/cn'
import type { BoxLite } from '@/components/store/data'
import type { Profile, Membership } from '@/lib/types/database'

export function StoreView({ profile, box, boxes, today, plans, payment, memberships, requests, requestsMissing, missing }: {
  profile: Profile; box: BoxLite | null; boxes: BoxLite[]; today: string
  plans: StorePlan[]; payment: PaymentInfo | null; memberships: Membership[]; requests: PlanRequest[]
  requestsMissing: boolean; missing: boolean
}) {
  const [buying, setBuying] = useState<StorePlan | null>(null)
  const current = useMemo(() => currentMembership(memberships, today), [memberships, today])
  const snap = current ? planSnapshot(current, today) : null
  const pending = requests.filter(r => r.status === 'pending')
  const pendingPlans = new Set(pending.map(r => r.plan_id))

  return (
    <>
      <Topbar title="Tienda" profile={profile} />
      <div className="p-4 lg:p-6 lg:px-8 xl:px-10 grid grid-cols-1 gap-4 max-w-3xl lg:max-w-none 2xl:max-w-[1600px] w-full min-w-0">
        {box && <BoxSwitch boxes={boxes} current={box.id} base="/store" />}
        {!box ? (
          <Empty icon={<Users size={26} />} title="Aún no estás en un box" body="Únete con el código que te da tu coach y aquí verás sus planes."
            action={<Link href="/settings/boxes" className="h-12 px-6 rounded-full bg-t text-bg font-bold grid place-items-center">Unirme a un box</Link>} />
        ) : missing ? <MigrationNotice /> : (
          <>
            <Link href={`/plan?box=${box.id}`} className="tap-card flex items-center gap-3 p-4 rounded-[20px] bg-p min-w-0">
              <span className="size-10 rounded-xl bg-ac/15 text-ac grid place-items-center flex-shrink-0"><Ticket size={20} weight="duotone" aria-hidden /></span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold truncate">{snap ? `Tu plan: ${snap.name}` : 'No tienes un plan activo'}</span>
                <span className="block text-xs text-mu truncate">
                  {snap ? (snap.kind === 'classes' ? `Te quedan ${snap.classesLeft} de ${snap.classesTotal} clases · ` : '') + (snap.state === 'expired' ? `venció el ${fmtDay(snap.endsOn, today)}` : `vence el ${fmtDay(snap.endsOn, today)}`) : 'Elige uno abajo'}
                </span>
              </span>
              <CaretRight size={18} className="text-fa flex-shrink-0" aria-hidden />
            </Link>

            {!requestsMissing && pending.length > 0 && (
              <div className="flex gap-2.5 p-3.5 rounded-2xl bg-or/10 text-or text-sm">
                <Info size={18} className="flex-shrink-0 mt-px" aria-hidden />
                <span className="text-pretty">{pending.length === 1 ? 'Tienes 1 compra esperando' : `Tienes ${pending.length} compras esperando`} que {box.name} confirme el pago. Lo ves en <Link href={`/plan?box=${box.id}`} className="underline font-semibold">Mi plan</Link>.</span>
              </div>
            )}

            <h2 className="text-xs font-semibold text-mu px-1">Planes de {box.name}</h2>
            {plans.length === 0 ? (
              <Empty icon={<Storefront size={26} />} title="Tu box aún no publica planes" body="Pregunta en recepción cómo contratar o renovar tu plan." />
            ) : (
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-4 stagger">
                {plans.map(p => {
                  const waiting = pendingPlans.has(p.id)
                  return (
                    <li key={p.id} className="p-5 rounded-[20px] bg-p flex flex-col gap-3 min-w-0">
                      <div className="min-w-0">
                        <h3 className="font-display text-xl font-bold tracking-tight break-words">{p.name}</h3>
                        <p className="text-sm text-mu">{planSummary(p)}</p>
                        {p.description && <p className="text-sm mt-2 text-pretty break-words">{p.description}</p>}
                      </div>
                      <div className="mt-auto flex items-end justify-between gap-3">
                        <span className="font-display text-2xl font-bold tracking-tight tabular-nums min-w-0 break-words">{money(p.price, p.currency)}</span>
                        <button type="button" onClick={() => setBuying(p)}
                          className={cn('h-11 px-5 rounded-full text-sm font-bold flex-shrink-0', waiting ? 'bg-p2 text-mu' : 'bg-ac text-onac')}>
                          {waiting ? 'Solicitud enviada' : 'Comprar'}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>
      {buying && box && (
        <BuySheet key={buying.id} plan={buying} box={box} payment={payment} today={today} memberships={memberships}
          requestsMissing={requestsMissing} waiting={pendingPlans.has(buying.id)} onClose={() => setBuying(null)} />
      )}
    </>
  )
}

function BuySheet({ plan, box, payment, today, memberships, requestsMissing, waiting, onClose }: {
  plan: StorePlan; box: BoxLite; payment: PaymentInfo | null; today: string; memberships: Membership[]
  requestsMissing: boolean; waiting: boolean; onClose: () => void
}) {
  const router = useRouter()
  const { fire } = useToast()
  const link = safePaymentUrl(plan.payment_url)
  const [method, setMethod] = useState<'transfer' | 'link'>(payment ? 'transfer' : link ? 'link' : 'transfer')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const start = renewalStart(memberships, today)

  async function copy(key: string, text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); fire('Copiado', 'ok'); setTimeout(() => setCopied(c => (c === key ? null : c)), 1500) }
    catch { fire('No se pudo copiar. Mantén presionado el dato para copiarlo.', 'error') }
  }
  const allText = payment ? PAYMENT_FIELDS.filter(f => payment[f.key]).map(f => `${f.label}: ${payment[f.key]}`).join('\n') : ''

  async function notify() {
    setBusy(true)
    const { error } = await createClient().from('plan_requests').insert({ box_id: box.id, plan_id: plan.id, status: 'pending', method, note: note.trim().slice(0, 200) || null })
    setBusy(false)
    if (error) { fire(friendlyError(error.message), 'error'); return }
    fire(`Listo. Avisamos a ${box.name}; activarán tu plan al confirmar el pago.`, 'ok')
    onClose(); router.refresh()
  }

  return (
    <Modal open onClose={onClose} title={plan.name} subtitle={`${money(plan.price, plan.currency)} · ${planSummary(plan)}`}>
      <div className="flex flex-col gap-4 min-w-0">
        <p className="text-sm text-mu text-pretty">
          {start > today ? `Empieza el ${fmtDay(start, today)}, cuando termina tu plan actual.` : 'Empieza el día que tu box confirme el pago.'}
        </p>

        {link && (
          <section className="p-4 rounded-2xl bg-p2 flex flex-col gap-3">
            <div className="flex items-center gap-2 font-semibold"><ArrowSquareOut size={18} className="text-ac" aria-hidden /> Pagar en línea</div>
            <p className="text-sm text-mu">Se abre la página de pago de tu box en otra pestaña.</p>
            <a href={link} target="_blank" rel="noopener noreferrer" onClick={() => setMethod('link')}
              className="h-12 rounded-full bg-ac text-onac font-bold grid place-items-center">Ir a pagar</a>
          </section>
        )}

        {payment && (
          <section className="p-4 rounded-2xl bg-p2 flex flex-col gap-2 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold"><Bank size={18} className="text-ac" aria-hidden /> Transferencia</span>
              <button type="button" onClick={() => { setMethod('transfer'); copy('all', allText) }} className="h-9 px-3 rounded-full bg-p3 text-xs font-semibold flex items-center gap-1.5">
                {copied === 'all' ? <Check size={14} weight="bold" aria-hidden /> : <Copy size={14} aria-hidden />} Copiar todo
              </button>
            </div>
            <dl className="flex flex-col">
              {PAYMENT_FIELDS.filter(f => payment[f.key]).map(f => (
                <div key={f.key} className="flex items-center gap-2 py-2 border-b border-[var(--ln)] last:border-0 min-w-0">
                  <div className="flex-1 min-w-0">
                    <dt className="text-xs text-mu">{f.label}</dt>
                    <dd className="text-sm font-semibold break-words select-all">{payment[f.key]}</dd>
                  </div>
                  {f.copy && (
                    <button type="button" onClick={() => { setMethod('transfer'); copy(f.key, String(payment[f.key])) }} aria-label={`Copiar ${f.label.toLowerCase()}`}
                      className="size-10 rounded-full grid place-items-center text-mu hover:bg-p3 hover:text-t flex-shrink-0">
                      {copied === f.key ? <Check size={16} weight="bold" className="text-gr" aria-hidden /> : <Copy size={16} aria-hidden />}
                    </button>
                  )}
                </div>
              ))}
            </dl>
            {plan.price != null && <p className="text-xs text-mu">Monto a transferir: <span className="font-semibold text-t tabular-nums">{money(plan.price, plan.currency)}</span></p>}
          </section>
        )}

        {!link && !payment && (
          <div className="flex gap-2.5 p-3.5 rounded-2xl bg-p2 text-sm text-mu">
            <Info size={18} className="flex-shrink-0 mt-px" aria-hidden />
            <span className="text-pretty">{box.name} todavía no cargó sus datos de pago en la app. Pregunta en recepción cómo pagar{requestsMissing ? '.' : '; igual puedes avisarles que quieres este plan.'}</span>
          </div>
        )}

        {requestsMissing ? (
          <p className="text-sm text-mu text-pretty">Cuando pagues, avisa a tu box para que active tu plan.</p>
        ) : waiting ? (
          <p className="text-sm text-mu text-pretty">Ya avisaste que pagaste este plan. Tu box lo revisará pronto; lo ves en Mi plan.</p>
        ) : (
          <div className="flex flex-col gap-3">
            <div>
              <label className={labelCls} htmlFor="req-note">Mensaje para tu box (opcional)</label>
              <textarea id="req-note" rows={2} maxLength={200} value={note} onChange={e => setNote(e.target.value)}
                placeholder="Ej: transferí desde la cuenta de mi pareja"
                className="w-full px-4 py-3 rounded-xl bg-p2 text-base sm:text-sm outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 resize-none" />
            </div>
            <button type="button" onClick={notify} disabled={busy}
              className="h-[52px] rounded-full bg-t text-bg font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
              <PaperPlaneTilt size={18} aria-hidden /> {busy ? 'Un momento…' : link || payment ? 'Ya pagué · Avisar al box' : 'Avisar al box'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
