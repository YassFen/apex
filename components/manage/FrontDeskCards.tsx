'use client'
import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { WhatsappLogo, FirstAidKit } from '@/components/ui/icons'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/utils/errors'
import { addDaysISO, daysBetween } from '@/lib/utils/dates'
import { MEDICAL_META, REMINDER_LABEL, medicalLine, medicalState, reminderText, waLink, type ReminderKind } from '@/lib/utils/front-desk'
import type { PlanState } from '@/lib/utils/membership'
import type { Box, MedicalClearance } from '@/lib/types/database'

/** The reminders that apply to a person right now, most urgent first. */
export function remindersFor(p: { state: PlanState; awayDays: number | null; medicalUntil?: string | null; today: string }): ReminderKind[] {
  const out: ReminderKind[] = []
  if (p.state === 'expired') out.push('expired')
  if (p.state === 'no_classes') out.push('no_classes')
  if (p.state === 'expiring') out.push('expiring')
  if (p.medicalUntil !== undefined && medicalState(p.medicalUntil, p.today) !== 'ok') out.push('medical')
  if (p.awayDays !== null) out.push('away')
  return out
}

/** One-tap WhatsApp with the message already written. */
export function WhatsAppReminder({ kind, phone, text, compact = false }: { kind: ReminderKind; phone: string | null; text: string; compact?: boolean }) {
  const href = waLink(phone, text)
  const cls = compact
    ? 'h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 flex-shrink-0'
    : 'h-10 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2'
  if (!href) return <span className={`${cls} bg-p2 text-fa`} title="Agrega su teléfono en la ficha"><WhatsappLogo size={compact ? 14 : 16} aria-hidden /> {REMINDER_LABEL[kind]}</span>
  return (
    <a href={href} target="_blank" rel="noreferrer" data-track={`wa-${kind}`} onClick={e => e.stopPropagation()}
      className={`${cls} bg-gr/15 text-gr hover:bg-gr/25`}>
      <WhatsappLogo size={compact ? 14 : 16} weight="fill" aria-hidden /> {REMINDER_LABEL[kind]}
    </a>
  )
}

export function RemindersCard({ box, name, phone, today, state, plan, endsOn, awayDays, medicalUntil }: {
  box: Box; name: string; phone: string | null; today: string; state: PlanState; plan: string | null; endsOn: string | null
  awayDays: number | null; medicalUntil?: string | null
}) {
  const kinds = remindersFor({ state, awayDays, medicalUntil, today })
  if (kinds.length === 0) return null
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <div className="text-xs font-semibold text-mu">Recordatorios por WhatsApp</div>
        <p className="text-sm text-mu mt-0.5 text-pretty">{phone ? 'Un toque abre WhatsApp con el mensaje listo; revísalo y envíalo.' : 'Agrega su teléfono más abajo para enviarle recordatorios.'}</p>
      </div>
      <div className="flex gap-2 flex-wrap">
        {kinds.map(k => (
          <WhatsAppReminder key={k} kind={k} phone={phone}
            text={reminderText(k, { name, box: box.name, plan, endsOn, days: k === 'away' ? awayDays : medicalUntil ? daysBetween(today, medicalUntil) : null, medicalUntil })} />
        ))}
      </div>
    </Card>
  )
}

export function MedicalCard({ box, userId, me, today, medical, onSaved }: {
  box: Box; userId: string; me: string; today: string; medical: MedicalClearance | null; onSaved: () => void
}) {
  const { fire } = useToast()
  const [until, setUntil] = useState(medical?.valid_until ?? '')
  const [note, setNote] = useState(medical?.note ?? '')
  const [busy, setBusy] = useState(false)
  const st = medicalState(medical?.valid_until, today)
  const dirty = until !== (medical?.valid_until ?? '') || note !== (medical?.note ?? '')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!until) return
    setBusy(true)
    const { error } = await createClient().from('medical_clearances').upsert({
      box_id: box.id, user_id: userId, valid_until: until, note: note.trim() || null, updated_by: me, updated_at: new Date().toISOString(),
    }, { onConflict: 'box_id,user_id' })
    setBusy(false)
    if (error) fire(friendlyError(error.message), 'error'); else onSaved()
  }

  return (
    <Card>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-mu flex items-center gap-1.5"><FirstAidKit size={14} aria-hidden /> Apto médico</div>
            <div className={`text-sm mt-1 ${MEDICAL_META[st].tone}`}>{medicalLine(medical?.valid_until, today)}</div>
          </div>
          <Badge color={MEDICAL_META[st].color}>{MEDICAL_META[st].label.replace('Apto médico ', '').replace(/^\w/, c => c.toUpperCase())}</Badge>
        </div>
        <div className="flex gap-2 flex-wrap">
          {[6, 12].map(m => (
            <button key={m} type="button" onClick={() => setUntil(addDaysISO(today, Math.round(m * 30.4)))}
              className="h-8 px-3 rounded-full bg-p2 hover:bg-p3 text-xs font-semibold">Vigente {m} meses desde hoy</button>
          ))}
        </div>
        <Field label="Vigente hasta" type="date" value={until} onChange={e => setUntil(e.target.value)} />
        <Field label="Nota (opcional)" maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder="Médico, restricciones, dónde está guardado el certificado" />
        {dirty && <Button type="submit" disabled={busy || !until}>{busy ? 'Guardando…' : 'Guardar apto médico'}</Button>}
        <p className="text-xs text-fa text-pretty">La persona ve en su pase cuándo vence y recibe un aviso 30 días antes.</p>
      </form>
    </Card>
  )
}
