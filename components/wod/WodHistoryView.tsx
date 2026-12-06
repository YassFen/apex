'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CalendarDays, Check } from '@/components/ui/icons'
import { Topbar } from '@/components/layout/Topbar'
import { BigStat } from '@/components/ui/kit'
import { Segmented } from '@/components/ui/motion'
import { WOD_TYPE_META } from '@/lib/utils/wod-types'
import { MUSCLE_LABEL, type MuscleGroup } from '@/lib/utils/movement-guide'
import { formatDateOnly } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import type { Profile } from '@/lib/types/database'

export interface HistoryEntry {
  id: string
  boxId?: string | null
  date: string
  title: string
  type: string
  durationMins: number | null
  boxName: string | null
  movementCount: number
  movements: string[]
  muscles: MuscleGroup[]
  athletes: number
  result: { value: string; level: string; place: number } | null
  isToday: boolean
}

type Filter = 'all' | 'done' | 'missed'

export function WodHistoryView({ profile, entries, hasBox }: { profile: Profile; entries: HistoryEntry[]; hasBox: boolean }) {
  const [filter, setFilter] = useState<Filter>('all')

  const done = entries.filter(e => e.result)
  const podiums = done.filter(e => e.result && e.result.place <= 3).length
  const attendance = entries.length ? Math.round((done.length / entries.length) * 100) : 0

  const shown = useMemo(() => entries.filter(e =>
    filter === 'all' ? true : filter === 'done' ? !!e.result : !e.result && !e.isToday,
  ), [entries, filter])

  // Group by month for scannable headers.
  const groups = useMemo(() => {
    const map = new Map<string, HistoryEntry[]>()
    for (const e of shown) {
      const key = e.date.slice(0, 7)
      map.set(key, [...(map.get(key) ?? []), e])
    }
    return Array.from(map.entries())
  }, [shown])

  return (
    <>
      <Topbar title="Historial" profile={profile} />
      <div className="p-4 lg:p-6 flex flex-col gap-4 max-w-2xl w-full">
        {!hasBox || entries.length === 0 ? (
          <div className="rounded-2xl bg-p text-center py-14 px-5 flex flex-col items-center gap-3">
            <div className="size-14 rounded-2xl bg-p2 grid place-items-center text-mu">
              <CalendarDays size={26} aria-hidden />
            </div>
            <h2 className="text-[22px] font-semibold tracking-tight">Aún no hay historial</h2>
            <p className="text-mu text-sm max-w-xs text-pretty">
              {hasBox
                ? 'Cuando tu coach publique WODs y registres tus resultados, verás aquí tus últimos 60 días.'
                : 'Únete a un box con el código de tu coach para empezar a sumar WODs.'}
            </p>
            <Link href={hasBox ? '/wod' : '/settings'}
              className="mt-2 h-11 px-5 rounded-full bg-t text-bg font-medium text-sm grid place-items-center active:scale-[0.96] transition-transform">
              {hasBox ? 'Ver WOD de hoy' : 'Ingresar código de box'}
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 rounded-2xl bg-p p-4">
              <BigStat label="Hechos" value={done.length} unit={`de ${entries.length}`} />
              <BigStat label="Asistencia" value={attendance} unit="%" />
              <BigStat label="Podios" value={podiums} unit="top 3" />
            </div>

            <Segmented id="wod-history-filter" value={filter} onChange={setFilter}
              options={[['all', 'Todos'], ['done', 'Hechos'], ['missed', 'Pendientes']] as const} />

            {groups.length === 0 && (
              <p className="text-center text-mu text-sm py-8">Nada por aquí con este filtro.</p>
            )}

            {groups.map(([month, list]) => (
              <section key={month} className="flex flex-col gap-2">
                <h2 className="text-[22px] font-semibold tracking-tight leading-none px-1 pt-3 pb-1 capitalize">
                  {formatDateOnly(`${month}-01`, { month: 'long', year: 'numeric' })}
                </h2>
                <ol className="flex flex-col gap-2">
                  {list.map(e => <Row key={e.id} e={e} />)}
                </ol>
              </section>
            ))}
          </>
        )}
      </div>
    </>
  )
}

function Row({ e }: { e: HistoryEntry }) {
  const meta = WOD_TYPE_META[e.type]
  const day = formatDateOnly(e.date, { weekday: 'long', day: 'numeric' })
  const href = `/wod?${e.isToday ? '' : `date=${e.date}`}${e.boxId ? `${e.isToday ? '' : '&'}box=${e.boxId}` : ''}`
  const line = e.movements.join(' · ')

  return (
    <li>
      <Link href={href.endsWith('?') ? '/wod' : href} className="tap-card flex items-start gap-3 p-4 rounded-2xl bg-p">
        <div className="min-w-0 flex-1">
          <div className="text-sm text-mu capitalize">{e.isToday ? 'Hoy' : day}{e.result ? ` · #${e.result.place} · ${e.result.value}` : ''}</div>
          <div className="text-[17px] font-medium truncate mt-0.5">{e.title}</div>
          {line && <div className="text-sm text-mu truncate mt-0.5">{line}</div>}
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {meta && <span className="px-2 py-1 rounded-md bg-p2 text-xs">{meta.label}</span>}
            {e.muscles.map(g => <span key={g} className="px-2 py-1 rounded-md bg-p2 text-xs text-mu">{MUSCLE_LABEL[g]}</span>)}
          </div>
        </div>
        <span className={cn('size-7 rounded-md grid place-items-center flex-shrink-0 mt-0.5', e.result ? 'bg-t text-bg' : 'bg-p2 text-transparent')}
          role="img" aria-label={e.result ? 'Registrado' : 'Sin registro'}>
          <Check size={16} weight="bold" aria-hidden />
        </span>
      </Link>
    </li>
  )
}
