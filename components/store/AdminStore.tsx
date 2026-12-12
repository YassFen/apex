'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Field, labelCls } from '@/components/ui/Field'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { Bank, PencilSimple, Receipt } from '@/components/ui/icons'
import { createClient } from '@/lib/supabase/client'
import {
  PAYMENT_FIELDS, REQUEST_STATUS_META, cleanPaymentInfo, isMissingFunction, money, planSummary,
  type PaymentInfo, type PlanRequest,
} from '@/lib/utils/membership'
import { formatDateOnly } from '@/lib/utils/dates'
import { friendlyError } from '@/lib/utils/errors'
import type { Box, MembershipPlan } from '@/lib/types/database'

const when = (iso: string) => formatDateOnly(iso.slice(0, 10), { day: 'numeric', month: 'short' })

/** Box-level "Datos de transferencia" shown to athletes in the store. */
export function PaymentCard({ box, payment }: { box: Box; payment: PaymentInfo | null }) {
  const [open, setOpen] = useState(false)
  return (
    <Card className="flex flex-col gap-3 min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="size-10 rounded-xl bg-ac/15 text-ac grid place-items-center flex-shrink-0"><Bank size={20} weight="duotone" aria-hidden /></span>
          <div className="min-w-0">
            <h2 className="font-semibold">Datos de transferencia</h2>
            <p className="text-xs text-mu">Los atletas los ven en la Tienda al comprar un plan.</p>
          </div>
        </div>
        <button type="button" onClick={() => setOpen(true)} aria-label="Editar datos de transferencia" className="size-10 -mr-2 -mt-1 rounded-full grid place-items-center text-mu hover:bg-p2 hover:text-t flex-shrink-0">
          <PencilSimple size={18} />
        </button>
      </div>
      {payment ? (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
          {PAYMENT_FIELDS.filter(f => payment[f.key]).map(f => (
            <div key={f.key} className="min-w-0"><dt className="text-xs text-mu">{f.label}</dt><dd className="text-sm font-semibold break-words">{payment[f.key]}</dd></div>
          ))}
        </dl>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="self-start h-10 px-4 rounded-full bg-t text-bg text-sm font-bold">Agregar datos</button>
      )}
      {open && <PaymentSheet box={box} payment={payment} onClose={() => setOpen(false)} />}
    </Card>
  )
}

function PaymentSheet({ box, payment, onClose }: { box: Box; payment: PaymentInfo | null; onClose: () => void }) {
  const router = useRouter()
  const { fire } = useToast()
  const [form, setForm] = useState<PaymentInfo>(payment ?? {})
  const [busy, setBusy] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const info = cleanPaymentInfo(form)
    const supabase = createClient()
    let { error } = await supabase.rpc('set_box_payment_info', { p_box: box.id, p_info: info })
    // Fallback for the owner when the function isn't there.
    if (error && isMissingFunction(error)) ({ error } = await supabase.from('boxes').update({ payment_info: info }).eq('id', box.id))
    setBusy(false)
    if (error) { fire(friendlyError(error.message), 'error'); return }
    fire('Datos guardados', 'ok'); onClose(); router.refresh()
  }

  return (
    <Modal open onClose={onClose} title="Datos de transferencia" subtitle="Completa solo lo que uses. Deja todo vacío para no mostrar transferencia.">
      <form onSubmit={save} className="flex flex-col gap-4">
        {PAYMENT_FIELDS.map(f => f.key === 'notes' ? (
          <div key={f.key}>
            <label className={labelCls} htmlFor="pay-notes">{f.label} (opcional)</label>
            <textarea id="pay-notes" rows={2} maxLength={f.max} value={form.notes ?? ''} onChange={e => setForm({ ...form, notes: e.target.value })}
              placeholder="Ej: en el asunto pon tu nombre y el plan"
              className="w-full px-4 py-3 rounded-xl bg-p2 text-base sm:text-sm outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 resize-none" />
          </div>
        ) : (
          <Field key={f.key} label={f.label} maxLength={f.max} value={form[f.key] ?? ''} autoComplete="off"
            type={f.key === 'email' ? 'email' : 'text'} inputMode={f.key === 'email' ? 'email' : f.key === 'account_number' ? 'numeric' : undefined}
            placeholder={f.key === 'bank' ? 'Banco de Chile' : f.key === 'account_type' ? 'Cuenta corriente' : f.key === 'rut' ? '76.123.456-7' : undefined}
            onChange={e => setForm({ ...form, [f.key]: e.target.value })} />
        ))}
        <ModalActions secondary="Cancelar" primary="Guardar" onSecondary={onClose} primaryType="submit" busy={busy} />
      </form>
    </Modal>
  )
}

/** "Solicitudes de compra": athletes who say they paid a plan. Approving creates the membership. */
export function RequestsCard({ requests, plans, names }: { requests: PlanRequest[]; plans: MembershipPlan[]; names: Record<string, string> }) {
  const router = useRouter()
  const { fire } = useToast()
  const [approve, setApprove] = useState<PlanRequest | null>(null)
  const [reject, setReject] = useState<PlanRequest | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const planOf = (id: string) => plans.find(p => p.id === id)
  const pending = requests.filter(r => r.status === 'pending')
  const done = requests.filter(r => r.status !== 'pending')
  const [showDone, setShowDone] = useState(false)

  const REASONS: Record<string, string> = {
    not_pending: 'Esa solicitud ya fue revisada.', no_plan: 'Ese plan ya no existe.', not_member: 'Esa persona ya no está en el box.',
  }
  async function run(fn: 'approve_plan_request' | 'reject_plan_request', args: Record<string, unknown>, ok: string) {
    setBusy(true)
    const { data, error } = await createClient().rpc(fn, args)
    setBusy(false)
    if (error) { fire(isMissingFunction(error) ? 'Esto todavía no está disponible.' : friendlyError(error.message), 'error'); return }
    if (data && data.ok === false) fire(REASONS[data.reason] ?? 'No se pudo completar.', 'error')
    else fire(ok, 'ok')
    setApprove(null); setReject(null); setReason(''); router.refresh()
  }

  const name = (r: PlanRequest) => names[r.user_id] ?? 'Atleta'
  const plan = approve ? planOf(approve.plan_id) : undefined

  return (
    <Card className="flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-3">
        <span className="size-10 rounded-xl bg-or/15 text-or grid place-items-center flex-shrink-0"><Receipt size={20} weight="duotone" aria-hidden /></span>
        <div className="min-w-0">
          <h2 className="font-semibold">Solicitudes de compra</h2>
          <p className="text-xs text-mu">{pending.length ? `${pending.length} por revisar. Revisa el pago antes de aprobar.` : 'Cuando un atleta avise que pagó desde la Tienda, aparece aquí.'}</p>
        </div>
      </div>
      {pending.length > 0 && (
        <ul className="flex flex-col gap-2">
          {pending.map(r => {
            const p = planOf(r.plan_id)
            return (
              <li key={r.id} className="p-3.5 rounded-2xl bg-p2 flex flex-col gap-2.5 min-w-0">
                <div className="min-w-0">
                  <p className="font-semibold break-words">{name(r)}</p>
                  <p className="text-sm text-mu break-words">{p?.name ?? 'Plan'}{p ? ` · ${money(p.price, p.currency)}` : ''} · {r.method === 'link' ? 'pagó con link' : 'transferencia'} · {when(r.created_at)}</p>
                  {r.note && <p className="text-sm mt-1 break-words">“{r.note}”</p>}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setReject(r)} className="h-10 rounded-full ring-1 ring-inset ring-t/30 text-sm font-semibold">Rechazar</button>
                  <button type="button" onClick={() => setApprove(r)} className="h-10 rounded-full bg-ac text-onac text-sm font-bold">Aprobar</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {done.length > 0 && (
        <>
          <button type="button" onClick={() => setShowDone(v => !v)} className="self-start text-sm text-mu font-semibold">{showDone ? 'Ocultar revisadas' : `Ver revisadas (${done.length})`}</button>
          {showDone && (
            <ul className="flex flex-col">
              {done.map(r => (
                <li key={r.id} className="flex items-center gap-3 py-2 border-b border-[var(--ln)] last:border-0 min-w-0">
                  <span className="flex-1 min-w-0 text-sm"><span className="font-semibold">{name(r)}</span> <span className="text-mu">· {planOf(r.plan_id)?.name ?? 'Plan'} · {when(r.created_at)}</span></span>
                  <Badge color={REQUEST_STATUS_META[r.status].color} className="flex-shrink-0">{r.status === 'cancelled' ? 'Retirada' : REQUEST_STATUS_META[r.status].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <ConfirmDialog open={!!approve} onClose={() => setApprove(null)} busy={busy} confirmLabel="Aprobar"
        title={approve ? `¿Activar el plan de ${name(approve)}?` : ''}
        body={plan ? `${plan.name} (${planSummary(plan)}). Empieza hoy, o al terminar el plan que tiene vigente. Confirma primero que el pago llegó.` : 'Confirma primero que el pago llegó.'}
        onConfirm={() => approve && run('approve_plan_request', { p_id: approve.id }, 'Plan activado')} />

      <Modal open={!!reject} onClose={() => { setReject(null); setReason('') }} title="¿Rechazar la solicitud?"
        subtitle={reject ? `${name(reject)} verá que fue rechazada, con el motivo si lo escribes.` : undefined}>
        <Field label="Motivo (opcional)" maxLength={200} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ej: no llegó la transferencia" />
        <ModalActions secondary="Cancelar" primary="Rechazar" danger busy={busy} onSecondary={() => { setReject(null); setReason('') }}
          onPrimary={() => reject && run('reject_plan_request', { p_id: reject.id, p_reason: reason.trim() || null }, 'Solicitud rechazada')} />
      </Modal>
    </Card>
  )
}
