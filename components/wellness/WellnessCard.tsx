'use client'
import { useState } from 'react'
import { Heartbeat } from '@/components/ui/icons'
import { Card } from '@/components/ui/Card'
import { addDaysISO, formatDateOnly, todayISO } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import { areaLabel, type Wellness } from './data'

type Line = { key: string; text: string; tone: string; names?: string[] }

const painText = (area: string, n: number) => {
  const a = areaLabel(area).toLowerCase()
  const where = area === 'otro' ? 'dolor en otra zona' : `dolor de ${a}`
  return `${n} ${n === 1 ? 'atleta' : 'atletas'} con ${where} esta semana`
}

export function wellnessLines(w: Wellness): Line[] {
  const lines: Line[] = []
  for (const p of [...w.pain].sort((a, b) => b.count - a.count).slice(0, 4)) {
    lines.push({ key: `p-${p.area}`, text: painText(p.area, p.count), tone: p.people.some(x => x.level === 'pain') ? 'bg-rd' : 'bg-or', names: p.people.map(x => x.name) })
  }
  const low = w.today.people.filter(x => x.energy === 1).map(x => x.name)
  if (w.today.lowEnergy > 0) lines.push({ key: 'e', text: `${w.today.lowEnergy} ${w.today.lowEnergy === 1 ? 'atleta llegó' : 'atletas llegaron'} con poca energía hoy`, tone: 'bg-or', names: low })
  const poor = w.today.people.filter(x => x.sleep === 1).map(x => x.name)
  if (w.today.poorSleep > 0) lines.push({ key: 's', text: `${w.today.poorSleep} ${w.today.poorSleep === 1 ? 'atleta durmió' : 'atletas durmieron'} mal`, tone: 'bg-or', names: poor })
  for (const h of w.hardStreak.slice(0, 3)) lines.push({ key: `h-${h.id}`, text: `${h.name.split(' ')[0]} lleva ${h.n} entrenos al fallo`, tone: 'bg-rd' })
  return lines
}

/** "Cómo viene el box": pain reports, low-energy arrivals, athletes always at the limit and a 7-day effort chart. */
export function WellnessCard({ data, compact }: { data: Wellness; compact?: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const lines = wellnessLines(data)
  const today = todayISO()
  const days = Array.from({ length: 7 }, (_, k) => addDaysISO(today, k - 6))
  const byDay = new Map(data.effort.map(e => [e.day, e]))
  const hasEffort = data.effort.some(e => e.n > 0)

  return (
    <Card>
      <div className="flex items-center gap-3 mb-3">
        <span className="size-10 rounded-2xl bg-p2 grid place-items-center text-mu flex-shrink-0"><Heartbeat size={20} weight="duotone" aria-hidden /></span>
        <div className="min-w-0">
          <h3 className="font-semibold leading-tight">Cómo viene el box</h3>
          <p className="text-mu text-sm">Últimos 7 días{data.today.n > 0 ? ` · ${data.today.n} respondieron hoy` : ''}</p>
        </div>
      </div>

      {lines.length === 0 ? (
        <p className="text-mu text-sm">Sin alertas por ahora. Todo viene tranquilo.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {lines.map(l => (
            <li key={l.key}>
              <button type="button" disabled={!l.names?.length} onClick={() => setOpen(open === l.key ? null : l.key)} aria-expanded={open === l.key}
                className="w-full min-h-11 flex items-center gap-2.5 text-left text-sm py-1.5 disabled:cursor-default">
                <span className={cn('size-2 rounded-full flex-shrink-0', l.tone)} aria-hidden />
                <span className="flex-1 min-w-0 text-pretty">{l.text}</span>
              </button>
              {open === l.key && l.names && (
                <p className="ml-[18px] mb-1 text-sm text-mu text-pretty">{l.names.join(', ')}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {hasEffort && (
        <div className={cn('mt-4', compact && 'mt-3')}>
          <div className="text-xs font-semibold text-mu mb-2">Esfuerzo promedio por día (1 a 5)</div>
          <div className="flex items-end gap-1.5 h-20" role="img" aria-label="Esfuerzo promedio de los últimos 7 días">
            {days.map(d => {
              const e = byDay.get(d)
              const avg = e && e.n > 0 ? e.avg : 0
              return (
                <div key={d} className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1">
                  <span className="text-[10px] text-mu tabular-nums">{avg ? avg.toFixed(1).replace('.', ',') : ''}</span>
                  <div className={cn('w-full rounded-md', avg >= 4 ? 'bg-rd' : 'bg-ac')} style={{ height: avg ? `${Math.max(8, (avg / 5) * 100)}%` : '4px', opacity: avg ? 1 : 0.2 }} />
                  <span className="text-[10px] text-fa uppercase">{formatDateOnly(d, { weekday: 'narrow' })}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </Card>
  )
}
