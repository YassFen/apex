'use client'
import { useState, useEffect } from 'react'
import { todayISO } from '@/lib/utils/dates'
import { createClient } from '@/lib/supabase/client'
import { useShell } from '@/lib/hooks/useShell'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import Link from 'next/link'
import { ClipboardList } from '@/components/ui/icons'
import { rankResults } from '@/lib/utils/wod-ranking'
import { WOD_TYPE_META } from '@/lib/utils/wod-types'
import { cn } from '@/lib/utils/cn'
import { DESK_BODY, KpiStrip, FilterPills, DeskSearch, tableCls, thCls, tdCls } from '@/components/coach/desk-local'

export default function CoachWodLivePage() {
  const { profile, activeBoxId } = useShell()
  const supabase = createClient()

  const [wod, setWod]         = useState<any>(null)
  const [results, setResults] = useState<any[]>([])
  const [members, setMembers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    async function load() {
      // Start clean so the previous box's WOD never shows while the new one loads.
      setWod(null); setResults([]); setMembers([])
      setLoading(true)
      // Any box the person coaches; the one picked in the app first.
      const [{ data: owned }, { data: staff }] = await Promise.all([
        supabase.from('boxes').select('id, name, invite_code').eq('owner_id', profile.id),
        supabase.from('box_members').select('boxes(id, name, invite_code)').eq('user_id', profile.id).eq('is_active', true).in('role', ['coach', 'admin']),
      ])
      const mine = [...((owned ?? []) as any[]), ...((staff ?? []) as any[]).map(m => m.boxes).filter(Boolean)]
      const box = mine.find(b => b.id === activeBoxId) ?? mine[0]
      if (!alive) return
      if (!box) { setLoading(false); return }

      const today = todayISO()
      const { data: todayWod } = await supabase
        .from('daily_wods').select('*')
        .eq('box_id', box.id).eq('scheduled_for', today).eq('is_live', true)
        .limit(1).maybeSingle()

      if (!alive) return
      if (todayWod) {
        const [{ data: res }, { data: mems }] = await Promise.all([
          supabase.from('wod_results')
            .select('*, profiles(full_name, email)')
            .eq('daily_wod_id', todayWod.id)
            .order('recorded_at', { ascending: true }),
          supabase.from('box_members')
            .select('*, profiles(id, full_name)')
            .eq('box_id', box.id).eq('is_active', true).eq('role', 'athlete'),
        ])
        if (!alive) return
        setResults(res ?? [])
        setMembers(mems ?? [])
        setWod({ ...todayWod, box })
      }
      setLoading(false)
    }
    load()
    return () => { alive = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoxId])

  // Realtime updates
  useEffect(() => {
    if (!wod?.id) return
    const channel = supabase.channel('coach-wod-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wod_results', filter: `daily_wod_id=eq.${wod.id}` }, async () => {
        const { data } = await supabase.from('wod_results')
          .select('*, profiles(full_name, email)')
          .eq('daily_wod_id', wod.id)
          .order('recorded_at', { ascending: true })
        setResults(data ?? [])
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [wod?.id])

  const movements: any[] = wod?.movements ?? []

  // Only count results from active athlete members (avoids coach results or stale members)
  const memberIds = new Set(members.map((m: any) => m.profiles?.id).filter(Boolean))
  const athleteCount = memberIds.size
  const doneCount    = results.filter((r: any) => memberIds.has(r.user_id)).length
  const pendingAthletes = members.filter((m: any) =>
    m.profiles && !results.find((r: any) => r.user_id === m.profiles.id)
  )
  const ranked = rankResults(results, wod?.type)
  const meta = wod ? WOD_TYPE_META[wod.type] : null
  const pct = athleteCount > 0 ? Math.round((doneCount / athleteCount) * 100) : 0

  // PC table filters.
  const [show, setShow] = useState<'all' | 'done' | 'pending'>('all')
  const [level, setLevel] = useState<'all' | 'rx+' | 'rx' | 'scaled'>('all')
  const [query, setQuery] = useState('')

  if (loading) return (
    <>
      <Topbar title="En vivo" profile={profile} />
      <div className="p-4 lg:p-6 max-w-2xl mx-auto w-full flex flex-col gap-4" aria-busy="true">
        <div className="h-36 rounded-[20px] bg-p animate-pulse" />
        <div className="h-64 rounded-[20px] bg-p animate-pulse" />
      </div>
    </>
  )

  if (!wod) return (
    <>
      <Topbar title="En vivo" profile={profile} />
      <div className="p-4 lg:p-6 max-w-2xl mx-auto w-full">
        <Card className="text-center py-14 flex flex-col items-center gap-3">
          <div className="size-14 rounded-2xl bg-p2 grid place-items-center text-mu"><ClipboardList size={26} aria-hidden /></div>
          <h2 className="font-display text-2xl font-bold tracking-tight">Sin WOD publicado hoy</h2>
          <p className="text-mu text-sm max-w-xs text-pretty">Publica el WOD del día y aquí verás en vivo quién registra y cómo va el ranking.</p>
          <Link href="/coach/publish-wod" className="mt-2 h-11 px-5 rounded-full bg-t text-bg font-bold text-sm grid place-items-center active:scale-[0.96] transition-transform">
            Publicar WOD
          </Link>
        </Card>
      </div>
    </>
  )

  return (
    <>
      <Topbar title="En vivo" profile={profile} />
      <div className="p-4 lg:p-6 flex flex-col gap-4 max-w-2xl mx-auto w-full lg:hidden">

        <Card>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {meta && <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide ${meta.cls}`}>{meta.label}</span>}
            {wod.duration_mins && <span className="text-mu text-xs tabular-nums">{wod.duration_mins} min</span>}
            <span className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-rd">
              <span className="relative flex size-2" aria-hidden><span className="absolute inset-0 rounded-full bg-rd animate-ping-slow" /><span className="relative size-2 rounded-full bg-rd" /></span> En vivo
            </span>
          </div>
          <h2 className="font-display text-3xl font-bold text-balance tracking-tight">{wod.title}</h2>

          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <div className="font-display text-5xl font-bold leading-none tabular-nums tracking-tight">
                {doneCount}<span className="text-mu text-2xl"> / {athleteCount}</span>
              </div>
              <div className="text-mu text-xs mt-1">
                {athleteCount === 0
                  ? <>Aún no tienes atletas. Comparte el código <span className="text-ac font-bold tracking-widest">{wod.box?.invite_code}</span></>
                  : 'atletas registraron su resultado'}
              </div>
            </div>
            <div className="font-display text-2xl font-bold text-ac tabular-nums tracking-tight">{pct}%</div>
          </div>
          <div className="mt-3 h-2 rounded-full bg-p3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Atletas que registraron">
            <div className="h-full bg-ac rounded-full transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        </Card>

        <Card padding={false}>
          <div className="px-5 pt-5 pb-3 font-display font-bold text-lg tracking-tight">
            Ranking <span className="text-mu text-sm font-sans normal-case tracking-normal font-normal">· Rx+ y Rx primero</span>
          </div>
          {ranked.length === 0 ? (
            <p className="px-5 pb-5 text-mu text-sm">Todavía nadie registra. Se actualiza solo cuando lo hagan.</p>
          ) : (
            <ol className="px-2 pb-2">
              {ranked.map((r: any, idx: number) => (
                <li key={r.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl">
                  <span className={`w-7 text-center font-display font-bold text-2xl tabular-nums ${idx === 0 ? 'text-ac' : idx < 3 ? 'text-t' : 'text-fa'}`}>
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm truncate">{r.profiles?.full_name ?? r.profiles?.email}</div>
                    <div className="text-xs text-mu tabular-nums truncate">
                      {new Date(r.recorded_at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}
                      {r.notes ? ` · ${r.notes}` : ''}
                    </div>
                  </div>
                  <span className="font-display text-xl font-bold tabular-nums tracking-tight">{r.result_value}</span>
                  <Badge color={r.rx_level === 'rx+' ? 'orange' : r.rx_level === 'scaled' ? 'blue' : 'lime'} className="w-[58px] justify-center">
                    {r.rx_level.toUpperCase()}
                  </Badge>
                </li>
              ))}
            </ol>
          )}
        </Card>

        {pendingAthletes.length > 0 && (
          <Card>
            <div className="text-xs text-mu font-semibold mb-3">
              Sin registrar ({pendingAthletes.length})
            </div>
            <ul className="flex flex-wrap gap-2">
              {pendingAthletes.map((m: any) => (
                <li key={m.id} className="px-3 py-1.5 rounded-full bg-p2 text-xs font-medium">
                  {m.profiles?.full_name}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {movements.length > 0 && (
          <Card padding={false}>
            <div className="px-5 pt-5 pb-3 font-display font-bold text-lg tracking-tight">Movimientos</div>
            <ol className="px-5 pb-5 flex flex-col gap-2">
              {movements.map((m: any, idx: number) => (
                <li key={idx} className="flex items-center gap-3 py-2.5 px-3.5 bg-p2 rounded-xl">
                  <span className="size-6 rounded-full bg-p3 grid place-items-center text-xs font-bold text-mu tabular-nums">{idx + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm truncate">{m.name}</div>
                    {m.weight && <div className="text-xs text-mu">{m.weight}</div>}
                  </div>
                  <span className="font-display text-lg font-bold tabular-nums tracking-tight">{m.sets > 1 ? `${m.sets}×` : ''}{m.reps}</span>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>

      {/* ── PC: athletes table with filters, WOD summary on the side ── */}
      {(() => {
        const q = query.trim().toLowerCase()
        const rows = [
          ...ranked.map((r: any, idx: number) => ({ key: r.id as string, place: idx + 1, name: (r.profiles?.full_name ?? r.profiles?.email ?? 'Atleta') as string, r })),
          ...pendingAthletes.map((m: any) => ({ key: m.id as string, place: null as number | null, name: (m.profiles?.full_name ?? 'Atleta') as string, r: null as any })),
        ].filter(x => show === 'all' || (show === 'done' ? !!x.r : !x.r))
          .filter(x => level === 'all' || x.r?.rx_level === level)
          .filter(x => !q || x.name.toLowerCase().includes(q))
        return (
          <div className={cn('hidden lg:flex flex-col gap-4 w-full', DESK_BODY)}>
            <KpiStrip items={[
              { label: 'Registraron', value: <>{doneCount}<span className="text-mu text-xl"> / {athleteCount}</span></> },
              { label: 'Avance del box', value: `${pct}%`, tone: 'text-ac' },
              { label: 'Sin registrar', value: pendingAthletes.length, tone: pendingAthletes.length ? 'text-or' : undefined, onClick: () => setShow('pending'), active: show === 'pending' },
              { label: 'Rx y Rx+', value: ranked.filter((r: any) => r.rx_level !== 'scaled').length, onClick: () => { setShow('done'); setLevel('all') } },
              { label: 'Scaled', value: ranked.filter((r: any) => r.rx_level === 'scaled').length, onClick: () => { setShow('done'); setLevel('scaled') } },
            ]} />
            <div className="grid grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px] gap-4 items-start">
              <div className="flex flex-col gap-3 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <DeskSearch value={query} onChange={setQuery} placeholder="Buscar atleta" label="Buscar atleta" className="flex-1 min-w-[200px] max-w-sm" />
                  <FilterPills label="Estado" value={show} onChange={setShow} options={[
                    { key: 'all', label: 'Todos', count: ranked.length + pendingAthletes.length },
                    { key: 'done', label: 'Registrados', count: ranked.length },
                    { key: 'pending', label: 'Pendientes', count: pendingAthletes.length },
                  ]} />
                  <FilterPills label="Nivel" value={level} onChange={setLevel} options={[
                    { key: 'all', label: 'Todo nivel' }, { key: 'rx+', label: 'RX+' }, { key: 'rx', label: 'RX' }, { key: 'scaled', label: 'Scaled' },
                  ]} />
                </div>
                <Card padding={false} className="overflow-hidden">
                  <table className={tableCls}>
                    <thead>
                      <tr>
                        <th className={cn(thCls, 'w-14 text-center')}>#</th>
                        <th className={thCls}>Atleta</th>
                        <th className={cn(thCls, 'text-right')}>Resultado</th>
                        <th className={thCls}>Nivel</th>
                        <th className={thCls}>Hora</th>
                        <th className={thCls}>Notas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(x => (
                        <tr key={x.key} className={cn(!x.r && 'text-mu')}>
                          <td className={cn(tdCls, 'text-center font-display font-bold text-lg tabular-nums', x.place === 1 ? 'text-ac' : x.place && x.place <= 3 ? 'text-t' : 'text-fa')}>{x.place ?? '–'}</td>
                          <td className={cn(tdCls, 'font-semibold')}>{x.name}</td>
                          <td className={cn(tdCls, 'text-right font-display text-lg font-bold tabular-nums tracking-tight')}>{x.r ? x.r.result_value : <span className="text-sm font-sans font-normal text-or">Pendiente</span>}</td>
                          <td className={tdCls}>{x.r ? <Badge color={x.r.rx_level === 'rx+' ? 'orange' : x.r.rx_level === 'scaled' ? 'blue' : 'lime'}>{String(x.r.rx_level).toUpperCase()}</Badge> : null}</td>
                          <td className={cn(tdCls, 'tabular-nums whitespace-nowrap')}>{x.r ? new Date(x.r.recorded_at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : ''}</td>
                          <td className={cn(tdCls, 'text-mu max-w-[260px] truncate')} title={x.r?.notes ?? undefined}>{x.r?.notes ?? ''}</td>
                        </tr>
                      ))}
                      {rows.length === 0 && <tr><td colSpan={6} className="text-center text-mu text-sm py-10">{ranked.length === 0 && show !== 'pending' ? 'Todavía nadie registra. Se actualiza solo cuando lo hagan.' : 'Nadie coincide con el filtro.'}</td></tr>}
                    </tbody>
                  </table>
                </Card>
              </div>

              <aside className="bg-p rounded-[20px] p-5 sticky top-[84px] max-h-[calc(100dvh-104px)] overflow-y-auto flex flex-col gap-4" aria-label="WOD de hoy">
                <div className="flex items-center gap-2 flex-wrap">
                  {meta && <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide ${meta.cls}`}>{meta.label}</span>}
                  {wod.duration_mins && <span className="text-mu text-xs tabular-nums">{wod.duration_mins} min</span>}
                  <span className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-rd">
                    <span className="relative flex size-2" aria-hidden><span className="absolute inset-0 rounded-full bg-rd animate-ping-slow" /><span className="relative size-2 rounded-full bg-rd" /></span> En vivo
                  </span>
                </div>
                <h2 className="font-display text-[28px] leading-tight font-bold text-balance tracking-tight break-words">{wod.title}</h2>
                {wod.description && <p className="text-mu text-sm leading-relaxed whitespace-pre-line text-pretty">{wod.description}</p>}
                <div>
                  <div className="h-2 rounded-full bg-p3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Atletas que registraron">
                    <div className="h-full bg-ac rounded-full transition-[width] duration-500" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="text-xs text-mu mt-1.5">
                    {athleteCount === 0
                      ? <>Aún no tienes atletas. Comparte el código <span className="text-ac font-bold tracking-widest">{wod.box?.invite_code}</span></>
                      : `${doneCount} de ${athleteCount} atletas registraron`}
                  </div>
                </div>
                {movements.length > 0 && (
                  <ol className="flex flex-col gap-1.5" aria-label="Movimientos">
                    {movements.map((m: any, idx: number) => (
                      <li key={idx} className="flex items-center gap-3 py-2 px-3 bg-p2 rounded-xl">
                        <span className="size-6 rounded-full bg-p3 grid place-items-center text-xs font-bold text-mu tabular-nums flex-shrink-0">{idx + 1}</span>
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-sm truncate">{m.name}</div>
                          {m.weight && <div className="text-xs text-mu">{m.weight}</div>}
                        </div>
                        <span className="font-display font-bold tabular-nums tracking-tight">{m.sets > 1 ? `${m.sets}×` : ''}{m.reps}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <Link href="/coach/publish-wod" className="h-10 rounded-full bg-p2 text-sm font-bold grid place-items-center hover:bg-p3">Editar WOD</Link>
              </aside>
            </div>
          </div>
        )
      })()}
    </>
  )
}
