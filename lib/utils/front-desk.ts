// Front desk helpers: apto médico state, WhatsApp reminder links and the pass URL.
import { daysBetween, formatDateOnly } from '@/lib/utils/dates'

/* ── Apto médico ─────────────────────────────────────────────────────────── */

export type MedicalState = 'none' | 'ok' | 'expiring' | 'expired'
/** Reminders start this many days before the clearance ends. */
export const MEDICAL_WARN_DAYS = 30

export function medicalState(validUntil: string | null | undefined, today: string): MedicalState {
  if (!validUntil) return 'none'
  if (validUntil < today) return 'expired'
  if (daysBetween(today, validUntil) <= MEDICAL_WARN_DAYS) return 'expiring'
  return 'ok'
}

export const MEDICAL_META: Record<MedicalState, { label: string; color: 'green' | 'orange' | 'red' | 'neutral'; tone: string }> = {
  none:     { label: 'Sin apto médico', color: 'neutral', tone: 'text-mu' },
  ok:       { label: 'Apto médico vigente', color: 'green', tone: 'text-gr' },
  expiring: { label: 'Apto médico por vencer', color: 'orange', tone: 'text-or' },
  expired:  { label: 'Apto médico vencido', color: 'red', tone: 'text-rd' },
}

export function medicalLine(validUntil: string | null | undefined, today: string): string {
  const s = medicalState(validUntil, today)
  if (!validUntil || s === 'none') return 'Sin apto médico registrado'
  const d = formatDateOnly(validUntil, { day: 'numeric', month: 'short', year: 'numeric' })
  if (s === 'expired') return `Venció el ${d}`
  const n = daysBetween(today, validUntil)
  return n === 0 ? 'Vence hoy' : `Vigente hasta el ${d}${s === 'expiring' ? ` (${n} ${n === 1 ? 'día' : 'días'})` : ''}`
}

/* ── WhatsApp ───────────────────────────────────────────────────────────── */

/** Digits only, for wa.me. A Chilean 9-digit mobile without country code gets 56. */
export function waPhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length < 8) return null
  if (digits.length === 9 && digits.startsWith('9')) return `56${digits}`
  return digits
}

export function waLink(phone: string | null | undefined, text: string): string | null {
  const p = waPhone(phone)
  return p ? `https://wa.me/${p}?text=${encodeURIComponent(text)}` : null
}

export type ReminderKind = 'expiring' | 'expired' | 'no_classes' | 'away' | 'medical'

export const REMINDER_LABEL: Record<ReminderKind, string> = {
  expiring: 'Plan por vencer',
  expired: 'Plan vencido',
  no_classes: 'Sin clases',
  away: 'Te extrañamos',
  medical: 'Apto médico',
}

/** Ready-to-send text for each reminder, in the box's voice. */
export function reminderText(kind: ReminderKind, p: { name: string; box: string; plan?: string | null; endsOn?: string | null; days?: number | null; medicalUntil?: string | null }): string {
  const first = p.name.split(' ')[0] || 'hola'
  const d = (x: string) => formatDateOnly(x, { day: 'numeric', month: 'long' })
  switch (kind) {
    case 'expiring':
      return `Hola ${first}! Te escribimos de ${p.box}. Tu plan${p.plan ? ` ${p.plan}` : ''} vence${p.endsOn ? ` el ${d(p.endsOn)}` : ' pronto'}. ¿Lo renovamos para que sigas reservando clases sin cortes? 💪`
    case 'expired':
      return `Hola ${first}! Te escribimos de ${p.box}. Tu plan${p.plan ? ` ${p.plan}` : ''} venció${p.endsOn ? ` el ${d(p.endsOn)}` : ''}. Si quieres seguir entrenando, renuévalo desde la app (Tienda) o respóndenos por acá.`
    case 'no_classes':
      return `Hola ${first}! Te escribimos de ${p.box}. Ya usaste todas las clases de tu plan${p.plan ? ` ${p.plan}` : ''}. ¿Te cargamos un plan nuevo?`
    case 'away':
      return `Hola ${first}! Te extrañamos en ${p.box}${p.days ? ` (hace ${p.days} días que no vienes)` : ''}. ¿Todo bien? Reserva tu próxima clase en la app, te esperamos 🔥`
    case 'medical':
      return p.medicalUntil && p.medicalUntil.length === 10
        ? `Hola ${first}! Te escribimos de ${p.box}. Tu apto médico ${p.days !== null && p.days !== undefined && p.days < 0 ? 'venció' : 'vence'} el ${d(p.medicalUntil)}. ¿Nos traes el nuevo certificado en tu próxima clase?`
        : `Hola ${first}! Te escribimos de ${p.box}. Nos falta tu apto médico (certificado). ¿Nos lo traes en tu próxima clase?`
  }
}

/* ── Pass ───────────────────────────────────────────────────────────────── */

/** What the QR holds: a link that opens the check-in screen for staff. */
export const passUrl = (origin: string, code: string) => `${origin.replace(/\/$/, '')}/checkin?c=${code}`

/** Accepts a scanned URL or a typed code and returns the 8-character code. */
export function parsePassCode(input: string): string | null {
  const s = input.trim()
  const fromUrl = /[?&]c=([A-Za-z0-9]{8})\b/.exec(s)
  const raw = (fromUrl ? fromUrl[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '')
  return /^[A-Z0-9]{8}$/.test(raw) ? raw : null
}
