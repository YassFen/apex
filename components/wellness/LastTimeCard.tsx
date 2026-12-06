'use client'
import { useMemo } from 'react'
import { Dumbbell } from '@/components/ui/icons'
import { SectionHeader } from '@/components/ui/kit'
import { formatDateOnly } from '@/lib/utils/dates'
import { formatDiff, formatLoad, normName, suggestLoad, type LoadHistory } from '@/lib/utils/load-history'
import type { Unit } from '@/lib/types/database'

const isLiftCat = (c: unknown) => c === 'weightlifting' || c === 'olympic'

/** "La última vez": what you lifted the last time you did each lift of today's WOD, and today's suggested load. */
export function LastTimeCard({ movements, categoryOf, maxes, history, unit, date }: {
  movements: any[]; categoryOf: (name: string) => string | undefined
  maxes: { name: string; valueLb: number }[]; history: LoadHistory; unit: Unit; date: string
}) {
  const rows = useMemo(() => {
    const seen = new Set<string>()
    return movements.flatMap(m => {
      const name = String(m?.name ?? '')
      const key = normName(name)
      if (!key || seen.has(key)) return []
      seen.add(key)
      const lift = isLiftCat(m.category ?? categoryOf(name)) || /\d\s*(%|kg|lb)/i.test(String(m.weight ?? ''))
      if (!lift) return []
      const rm = maxes.filter(x => { const n = normName(x.name); return n === key || n.includes(key) || key.includes(n) })
        .reduce<number | null>((b, x) => (b === null || x.valueLb > b ? x.valueLb : b), null)
      const s = suggestLoad({ movement: name, prescribed: m.weight, date, unit, currentRmLb: rm, history })
      return s.last || s.today ? [s] : []
    })
  }, [movements, categoryOf, maxes, history, unit, date])

  if (rows.length === 0) return null

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader title="La última vez" />
      <ul className="rounded-2xl bg-p p-4 flex flex-col gap-4">
        {rows.map(s => (
          <li key={s.movement} className="min-w-0">
            <div className="text-[16px] font-medium flex items-center gap-2 min-w-0">
              <Dumbbell size={16} className="text-mu flex-shrink-0" aria-hidden /><span className="truncate">{s.movement}</span>
            </div>
            {s.last ? (
              <div className="text-sm text-mu mt-1.5 text-pretty">
                Última vez · {formatDateOnly(s.last.date, { day: 'numeric', month: 'short' })}: <span className="text-t tabular-nums">{formatLoad(s.last.loadLb, unit)}</span>
                {s.last.pct !== null && <> al <span className="tabular-nums">{Math.round(s.last.pct)}%</span> de tu RM{s.last.estimated ? ' (estimado)' : ''}</>}
              </div>
            ) : <div className="text-sm text-mu mt-1.5">Primera vez que lo registras.</div>}
            {s.today && (
              <div className="text-sm mt-1 text-pretty">
                Hoy: <span className="tabular-nums font-medium">{formatLoad(s.today.loadLb, unit)}</span>
                {s.today.pct !== null && <> al <span className="tabular-nums">{Math.round(s.today.pct)}%</span></>}
                {s.diff && <span className="ml-2 px-2 py-0.5 rounded-md bg-p2 text-xs tabular-nums">{formatDiff(s.diff, unit)}</span>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
