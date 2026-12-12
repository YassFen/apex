'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { Chips, Empty, BoxTabs } from '@/components/manage/ui'
import { Trophy, CaretRight, Users, MapPin } from '@/components/ui/icons'
import { EVENT_KIND_LABEL, type EventKind } from '@/lib/utils/readiness'
import { formatDateOnly } from '@/lib/utils/dates'
import type { Profile, Box } from '@/lib/types/database'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils/cn'
import { DESK_BODY, tableCls, thCls, tdCls, rowCls } from '@/components/coach/desk-local'

export interface LibEvent {
  id: string; name: string; kind: EventKind; startsOn: string; endsOn: string
  location: string | null; workouts: number; participants: number
}

export function CompetitionsLibraryView({ profile, boxes, boxId, upcoming, past, missing }: {
  profile: Profile; boxes: Box[]; boxId: string; upcoming: LibEvent[]; past: LibEvent[]; missing: boolean
}) {
  const [tab, setTab] = useState<'up' | 'past'>(upcoming.length || !past.length ? 'up' : 'past')
  const list = tab === 'up' ? upcoming : past
  const router = useRouter()

  return (
    <>
      <Topbar title="Competencias" profile={profile} actions={
        <Link href="/calendar/event/new" aria-label="Nueva competencia"
          className="h-10 px-4 rounded-full bg-ac text-onac text-sm font-bold grid place-items-center">Nueva</Link>
      } />
      <div className={cn('p-4 lg:p-6 flex flex-col gap-4 max-w-2xl w-full mx-auto', DESK_BODY)}>
        <BoxTabs boxes={boxes} current={boxId} base="/coach/competitions" />
        <Chips label="Cuándo" value={tab} onChange={setTab} options={[
          { key: 'up', label: 'Próximas', count: upcoming.length },
          { key: 'past', label: 'Pasadas', count: past.length },
        ]} />

        {list.length === 0 ? (
          <Empty icon={<Trophy size={28} aria-hidden />}
            title={missing ? 'Competencias no disponible todavía' : tab === 'up' ? 'No hay competencias próximas' : 'Aún no hay competencias pasadas'}
            body={missing ? 'Esta sección estará disponible pronto.' : 'Crea un evento del box y aquí verás sus resultados y el ranking.'} />
        ) : (
          <>
          {/* PC: one row per competition */}
          <Card padding={false} className="hidden lg:block overflow-hidden">
            <table className={tableCls}>
              <thead>
                <tr>
                  <th className={thCls}>Competencia</th>
                  <th className={thCls}>Fecha</th>
                  <th className={thCls}>Tipo</th>
                  <th className={thCls}>Lugar</th>
                  <th className={cn(thCls, 'text-right')}>Atletas</th>
                  <th className={cn(thCls, 'text-right')}>Pruebas</th>
                  <th className={cn(thCls, 'w-10')}><span className="sr-only">Abrir</span></th>
                </tr>
              </thead>
              <tbody>
                {list.map(e => {
                  const to = `/coach/competitions/${e.id}?box=${boxId}`
                  return (
                    <tr key={e.id} className={rowCls} onClick={() => router.push(to)}>
                      <td className={tdCls}>
                        <Link href={to} className="flex items-center gap-3 font-semibold min-w-0" onClick={ev => ev.stopPropagation()}>
                          <span className="size-9 rounded-xl bg-ac/15 text-ac grid place-items-center flex-shrink-0"><Trophy size={17} aria-hidden /></span>
                          <span className="truncate">{e.name}</span>
                        </Link>
                      </td>
                      <td className={cn(tdCls, 'whitespace-nowrap text-mu')}>
                        {formatDateOnly(e.startsOn, { day: 'numeric', month: 'short', year: 'numeric' })}
                        {e.endsOn !== e.startsOn ? ` – ${formatDateOnly(e.endsOn, { day: 'numeric', month: 'short' })}` : ''}
                      </td>
                      <td className={cn(tdCls, 'text-mu')}>{EVENT_KIND_LABEL[e.kind] ?? 'Evento'}</td>
                      <td className={cn(tdCls, 'text-mu max-w-[220px] truncate')}>{e.location ?? '–'}</td>
                      <td className={cn(tdCls, 'text-right tabular-nums')}>{e.participants}</td>
                      <td className={cn(tdCls, 'text-right tabular-nums')}>{e.workouts}</td>
                      <td className={tdCls}><CaretRight size={16} className="text-fa" aria-hidden /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
          <ul className="flex flex-col gap-2 lg:hidden">
            {list.map(e => (
              <li key={e.id}>
                <Link href={`/coach/competitions/${e.id}?box=${boxId}`} className="tap-card block">
                  <Card padding={false} className="p-4 flex items-center gap-3">
                    <span className="size-11 rounded-xl bg-ac/15 text-ac grid place-items-center flex-shrink-0"><Trophy size={20} aria-hidden /></span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold leading-tight break-words">{e.name}</div>
                      <div className="text-xs text-mu mt-1">
                        {formatDateOnly(e.startsOn, { day: 'numeric', month: 'short', year: 'numeric' })}
                        {e.endsOn !== e.startsOn ? ` – ${formatDateOnly(e.endsOn, { day: 'numeric', month: 'short' })}` : ''} · {EVENT_KIND_LABEL[e.kind] ?? 'Evento'}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-mu flex-wrap">
                        <span className="inline-flex items-center gap-1"><Users size={13} aria-hidden />{e.participants} {e.participants === 1 ? 'atleta' : 'atletas'}</span>
                        <span>{e.workouts} {e.workouts === 1 ? 'prueba' : 'pruebas'}</span>
                        {e.location && <span className="inline-flex items-center gap-1 min-w-0"><MapPin size={13} aria-hidden /><span className="truncate">{e.location}</span></span>}
                      </div>
                    </div>
                    <CaretRight size={18} className="text-fa flex-shrink-0" aria-hidden />
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
          </>
        )}
      </div>
    </>
  )
}
