// "Añadir al calendario" for a booked class: a Google Calendar link and an .ics file
// (Apple Calendar on iPhone opens .ics files). Class times are wall-clock times in Santiago.
import { APP_TIME_ZONE, addDaysISO } from '@/lib/utils/dates'

export interface CalendarClass {
  name: string
  date: string        // YYYY-MM-DD
  time: string        // HH:MM
  durationMin: number
  boxName: string
  coachName?: string | null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Start and end as local wall-clock pieces (end may roll into the next day). */
function localRange(c: CalendarClass) {
  const [hh, mm] = c.time.split(':').map(Number)
  const startMin = hh * 60 + mm
  const endTotal = startMin + Math.max(1, c.durationMin || 60)
  const endDate = addDaysISO(c.date, Math.floor(endTotal / 1440))
  const endMin = endTotal % 1440
  return {
    start: { date: c.date, h: hh, m: mm },
    end: { date: endDate, h: Math.floor(endMin / 60), m: endMin % 60 },
  }
}

const compact = (p: { date: string; h: number; m: number }) => `${p.date.replace(/-/g, '')}T${pad(p.h)}${pad(p.m)}00`

/** UTC instant of a wall-clock time in Santiago (handles daylight saving). */
function santiagoToUtc(p: { date: string; h: number; m: number }): Date {
  const [y, mo, d] = p.date.split('-').map(Number)
  const guess = Date.UTC(y, mo - 1, d, p.h, p.m)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(guess))
  const get = (t: string) => Number(parts.find(x => x.type === t)?.value ?? 0)
  const seen = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'))
  return new Date(guess - (seen - guess))
}

const utcCompact = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`

function details(c: CalendarClass) {
  return [c.coachName ? `Coach: ${c.coachName}` : null, `${c.durationMin} min`, 'Reservada en APEX'].filter(Boolean).join(' · ')
}

export function googleCalendarUrl(c: CalendarClass): string {
  const { start, end } = localRange(c)
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${c.name} · ${c.boxName}`,
    dates: `${compact(start)}/${compact(end)}`,
    ctz: APP_TIME_ZONE,
    details: details(c),
    location: c.boxName,
  })
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

/** Downloads an .ics file built in the browser. */
export function downloadIcs(c: CalendarClass): void {
  const { start, end } = localRange(c)
  const uid = `${c.date}-${c.time.replace(':', '')}-${Math.random().toString(36).slice(2, 10)}@apex`
  const body = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//APEX//Clases//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${utcCompact(new Date())}`,
    `DTSTART:${utcCompact(santiagoToUtc(start))}`,
    `DTEND:${utcCompact(santiagoToUtc(end))}`,
    `SUMMARY:${icsText(`${c.name} · ${c.boxName}`)}`,
    `DESCRIPTION:${icsText(details(c))}`,
    `LOCATION:${icsText(c.boxName)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT60M', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(c.name)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
  const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `clase-${c.date}-${c.time.replace(':', '')}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
