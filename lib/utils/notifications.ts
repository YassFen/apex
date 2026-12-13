// In-app notices, computed from data on each page load (no table): event countdowns,
// tomorrow's WOD, today's WOD still to log, new box events.
// Ids change at each threshold (7/3/1/0 days) so the same event can notify again.
import { addDaysISO, daysBetween, formatDateOnly } from '@/lib/utils/dates'

export type NoticeKind = 'event' | 'wod' | 'log' | 'box_event' | 'support'

export interface Notice {
  id: string
  kind: NoticeKind
  title: string
  body: string
  href: string
  /** YYYY-MM-DD the notice is about, for sorting. */
  date: string
}

export interface NoticeInput {
  today: string
  myEvents: { id: string; name: string; startsOn: string }[]
  newBoxEvents: { id: string; name: string; startsOn: string; createdAt: string; boxName: string }[]
  wods: { id: string; date: string; title: string; boxName: string; visible: boolean; myResult: boolean }[]
  /** Support answers not read yet. */
  replies?: { id: string; date: string; at: string }[]
  /** Classes the person booked (status booked) from today on. */
  classes?: BookedClassNotice[]
  /** Apto médico per box (only boxes that recorded one). */
  medical?: { boxId: string; boxName: string; validUntil: string }[]
}

export interface BookedClassNotice {
  slotId: string
  date: string        // YYYY-MM-DD
  time: string        // HH:MM
  name: string
  boxName: string
  /** When the booking was made (ISO). */
  bookedAt: string
  /** When a freed spot moved the person from the waiting list into the class (ISO). */
  promotedAt?: string | null
}

/** Same id on the server (bell) and in the browser (instant notice from the waiting list). */
export const promotedNoticeId = (slotId: string, date: string) => `promo-${slotId}-${date}`

export const promotedNoticeTitle = (c: { name: string; date: string; time: string }, today: string) =>
  `Se liberó un cupo: entraste a ${c.name} ${classDayLabel(c.date, today)} ${Number(c.time.slice(0, 2))}:${c.time.slice(3, 5)}`

export const PROMOTED_BODY = 'Estabas en lista de espera y ya tienes tu cupo. Si al final no puedes ir, libéralo para la siguiente persona.'

/** Same id on the server (bell) and in the browser (system notification right after booking). */
export const classNoticeId = (slotId: string, date: string) => `class-${slotId}-${date}`

/** "hoy", "mañana" or "jueves 17". */
export function classDayLabel(date: string, today: string): string {
  const n = daysBetween(today, date)
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  return formatDateOnly(date, { weekday: 'long', day: 'numeric' })
}

export const classNoticeTitle = (c: { name: string; date: string; time: string }, today: string) =>
  `Reserva lista: ${c.name} ${classDayLabel(c.date, today)} ${Number(c.time.slice(0, 2))}:${c.time.slice(3, 5)}`

export function buildNotices({ today, myEvents, newBoxEvents, wods, replies = [], classes = [], medical = [] }: NoticeInput): Notice[] {
  const out: Notice[] = []

  // Apto médico: from 30 days before it ends; again at 7 days and once it expired.
  for (const m of medical) {
    const n = daysBetween(today, m.validUntil)
    if (n > 30) continue
    const bucket = n < 0 ? 'x' : n <= 7 ? 7 : 30
    out.push({
      id: `med-${m.boxId}-${m.validUntil}-${bucket}`, kind: 'event', date: today, href: `/pass?box=${m.boxId}`,
      title: n < 0 ? 'Tu apto médico venció' : n === 0 ? 'Tu apto médico vence hoy' : `Tu apto médico vence en ${n} ${n === 1 ? 'día' : 'días'}`,
      body: `${m.boxName}. Lleva el certificado nuevo al box para que lo registren.`,
    })
  }

  for (const r of replies) {
    out.push({ id: `support-${r.id}-${r.at}`, kind: 'support', date: r.date, href: '/support', title: 'Soporte respondió tu mensaje', body: 'Toca para leer la respuesta.' })
  }

  for (const e of myEvents) {
    const days = daysBetween(today, e.startsOn)
    if (days < 0 || days > 7) continue
    const bucket = days === 0 ? 0 : days === 1 ? 1 : days <= 3 ? 3 : 7
    out.push({
      id: `ev-${e.id}-${bucket}`, kind: 'event', date: e.startsOn, href: `/calendar/event/${e.id}`,
      title: days === 0 ? `Hoy compites: ${e.name}` : days === 1 ? `Mañana es ${e.name}` : `Faltan ${days} días para ${e.name}`,
      body: days === 0 ? 'Calienta bien y revisa tu plan de series.' : 'Revisa tu preparación y cómo partir las series.',
    })
  }

  for (const e of newBoxEvents) {
    out.push({
      id: `boxev-${e.id}`, kind: 'box_event', date: e.createdAt.slice(0, 10), href: `/calendar/event/${e.id}`,
      title: `Nuevo evento en ${e.boxName}`, body: `${e.name} · ${e.startsOn.split('-').reverse().slice(0, 2).join('/')}. ¿Te inscribes?`,
    })
  }

  const tomorrow = addDaysISO(today, 1)

  // Booked classes: today's and tomorrow's, plus any booked in the last 24 hours.
  const dayAgo = Date.now() - 86_400_000
  for (const c of classes) {
    if (c.date < today) continue
    // Got in from the waiting list in the last 3 days: say so, it is news.
    if (c.promotedAt && new Date(c.promotedAt).getTime() >= Date.now() - 3 * 86_400_000) {
      out.push({ id: promotedNoticeId(c.slotId, c.date), kind: 'log', date: c.date, href: '/classes', title: promotedNoticeTitle(c, today), body: `${c.boxName}. ${PROMOTED_BODY}` })
      continue
    }
    const fresh = new Date(c.bookedAt).getTime() >= dayAgo
    if (c.date > tomorrow && !fresh) continue
    out.push({
      id: classNoticeId(c.slotId, c.date), kind: 'log', date: c.date, href: '/classes',
      title: classNoticeTitle(c, today),
      body: `${c.boxName}. Si no puedes ir, cancela antes de que empiece para liberar el cupo.`,
    })
  }

  // One WOD per box and day.
  for (const w of wods.filter(w => w.date === tomorrow)) {
    out.push({
      id: `wod-${w.id}`, kind: 'wod', date: w.date, href: '/calendar',
      title: 'Mañana hay WOD',
      body: w.visible ? `${w.title} · ${w.boxName}` : `${w.boxName} lo revela mañana.`,
    })
  }

  for (const w of wods.filter(w => w.date === today && w.visible && !w.myResult)) {
    out.push({
      id: `log-${w.id}`, kind: 'log', date: w.date, href: '/wod',
      title: `WOD de hoy: ${w.title}`,
      body: 'Cuando termines, registra tu resultado y mira el ranking.',
    })
  }

  return out.sort((a, b) => a.date.localeCompare(b.date))
}
