'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, Share2, UserPlus, AlertCircle } from '@/components/ui/icons'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { cn, roleLabel } from '@/lib/utils/cn'
import { WellnessCard } from '@/components/wellness/WellnessCard'
import { areaLabel, type Wellness } from '@/components/wellness/data'
import { DESK_BODY, KpiStrip, SidePanel, FilterPills, DeskSearch, tableCls, thCls, tdCls, rowCls, rowActiveCls } from '@/components/coach/desk-local'
import { PLAN_STATE_META, type PlanState } from '@/lib/utils/membership'
import { formatDateOnly, toDateInput } from '@/lib/utils/dates'
import type { Profile, Box } from '@/lib/types/database'

export interface AthleteRow {
  id: string
  name: string
  email: string
  city: string | null
  avatar: string | null
  role: string
  joinedAt: string
  wods30: number
  lastResultAt: string | null
  isMe: boolean
  pain?: 'pain' | 'tension' | null
  /** Current streak of WOD days (one rest day allowed). */
  streak?: number
  /** Only when the viewer administers the box (plans are private). */
  plan?: string | null
  planState?: PlanState
  planEnds?: string | null
}

type DeskFilter = 'all' | 'active' | 'inactive' | 'pain' | 'noplan'
const PLAN_TONE: Record<string, string> = { green: 'text-gr', orange: 'text-or', red: 'text-rd', blue: 'text-bl', neutral: 'text-mu' }

type Filter = 'all' | 'active' | 'inactive'
const INACTIVE_DAYS = 14

function daysSince(iso: string | null): number | null {
  if (!iso) return null
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
}

function lastSeenLabel(days: number | null): string {
  if (days === null) return 'Sin resultados aún'
  if (days === 0) return 'Entrenó hoy'
  if (days === 1) return 'Entrenó ayer'
  return `Último WOD hace ${days} días`
}

export function AthletesView({ profile, box, rows, wodsPublished, wellness = null, plansKnown = false }: { profile: Profile; box: Box; rows: AthleteRow[]; wodsPublished: number; wellness?: Wellness | null; plansKnown?: boolean }) {
  const { fire } = useToast()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  // The coach is a member of their own box; list only the athletes.
  const athletes = rows.filter(r => !r.isMe)

  const isInactive = (r: AthleteRow) => {
    const d = daysSince(r.lastResultAt ?? r.joinedAt)
    return d !== null && d >= INACTIVE_DAYS
  }
  const inactiveCount = athletes.filter(isInactive).length

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return athletes
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
      .filter(r => filter === 'all' ? true : filter === 'inactive' ? isInactive(r) : !isInactive(r))
      .sort((a, b) => b.wods30 - a.wods30)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athletes, query, filter])

  async function invite() {
    const text = `Únete a ${box.name} en APEX: ${location.origin}/auth/register — código de invitación: ${box.invite_code}`
    if (navigator.share) {
      try { await navigator.share({ title: `APEX · ${box.name}`, text }) } catch { /* cancelled */ }
    } else {
      try { await navigator.clipboard.writeText(text); fire('Invitación copiada. Pégala en WhatsApp.', 'ok') } catch {}
    }
  }

  return (
    <>
      <Topbar title="Atletas" profile={profile} actions={
        <button type="button" onClick={invite} aria-label="Invitar atletas"
          className="inline-flex items-center gap-1.5 h-10 px-3 sm:px-4 rounded-full bg-ac text-onac text-sm font-bold hover:bg-ac/90 transition active:scale-95">
          <UserPlus size={16} aria-hidden /><span className="hidden sm:inline">Invitar</span>
        </button>
      } />

      <div className={cn('p-4 lg:p-6 flex flex-col gap-4 max-w-2xl w-full', athletes.length > 0 && 'lg:hidden')}>
        {athletes.length === 0 ? (
          <Card className="text-center py-12 flex flex-col items-center gap-3">
            <div className="size-14 rounded-2xl bg-ac/15 text-ac grid place-items-center animate-pop">
              <UserPlus size={26} aria-hidden />
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight">Suma a tus atletas</h2>
            <p className="text-mu text-sm max-w-xs text-pretty">Comparte este código. Lo ingresan al registrarse o en su perfil, y aparecen aquí.</p>
            <div className="font-display text-4xl font-bold tracking-[0.2em] text-ac select-all my-1">{box.invite_code}</div>
            <button type="button" onClick={invite}
              className="h-12 px-6 rounded-full bg-t text-bg font-bold flex items-center gap-2 active:scale-95 transition-transform">
              <Share2 size={18} aria-hidden /> Compartir invitación
            </button>
          </Card>
        ) : (
          <>
            {wellness && <WellnessCard data={wellness} compact />}
            <div className="grid grid-cols-3 gap-3 stagger">
              <Stat label="Atletas" value={athletes.length} />
              <Stat label="WODs · 30 días" value={wodsPublished} />
              <Stat label="Inactivos" value={inactiveCount} tone={inactiveCount > 0 ? 'text-or' : undefined} />
            </div>

            <label className="relative block">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-fa" aria-hidden />
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar por nombre o email"
                aria-label="Buscar atleta"
                className="w-full h-12 pl-11 pr-4 rounded-2xl bg-p text-t text-base sm:text-sm outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 placeholder:text-fa" />
            </label>

            <div role="tablist" aria-label="Filtrar atletas" className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-p2">
              {([['all', 'Todos'], ['active', 'Activos'], ['inactive', `Inactivos${inactiveCount ? ` · ${inactiveCount}` : ''}`]] as [Filter, string][]).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                  className={cn('min-h-10 rounded-xl text-sm font-bold transition-colors', filter === k ? 'bg-p3 text-t' : 'text-mu hover:text-t')}>
                  {label}
                </button>
              ))}
            </div>

            {filter === 'inactive' && inactiveCount > 0 && (
              <div className="flex gap-2.5 p-3.5 rounded-2xl bg-or/10 text-or text-sm">
                <AlertCircle size={18} className="flex-shrink-0 mt-px" aria-hidden />
                <span className="text-pretty">Llevan {INACTIVE_DAYS}+ días sin registrar un WOD. Un mensaje a tiempo ayuda a que no se vayan.</span>
              </div>
            )}

            <ul className="flex flex-col gap-2 stagger">
              {shown.map(r => {
                const days = daysSince(r.lastResultAt)
                const inactive = isInactive(r)
                const initials = r.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
                return (
                  <li key={r.id} className="flex items-center gap-3 p-3.5 rounded-2xl bg-p">
                    {r.avatar ? (
                      <img src={r.avatar} alt="" className="size-11 rounded-full object-cover flex-shrink-0" />
                    ) : (
                      <span className="size-11 rounded-full bg-p3 grid place-items-center font-bold text-sm text-mu flex-shrink-0">{initials}</span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm truncate">{r.name}</span>
                        {r.pain && <span role="img" aria-label={r.pain === 'pain' ? 'Reportó dolor esta semana' : 'Reportó tensión esta semana'} title={r.pain === 'pain' ? 'Reportó dolor esta semana' : 'Reportó tensión esta semana'} className={cn('size-2 rounded-full flex-shrink-0', r.pain === 'pain' ? 'bg-rd' : 'bg-or')} />}
                        {r.role !== 'athlete' && (
                          <span className="px-1.5 py-0.5 rounded-full bg-ac/15 text-ac text-[10px] font-bold uppercase">{roleLabel(r.role)}</span>
                        )}
                      </div>
                      <div className={cn('text-xs mt-0.5 flex items-center gap-1.5', inactive ? 'text-or' : 'text-mu')}>
                        {inactive && <span className="size-1.5 rounded-full bg-or" aria-hidden />}
                        {lastSeenLabel(days)}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="font-display text-2xl font-bold tabular-nums leading-none tracking-tight">{r.wods30}</div>
                      <div className="text-[10px] text-fa mt-0.5">WODs / 30d</div>
                    </div>
                  </li>
                )
              })}
              {shown.length === 0 && <li className="text-center text-mu text-sm py-8">Ningún atleta coincide.</li>}
            </ul>
          </>
        )}
      </div>

      {athletes.length > 0 && (
        <AthletesDesk athletes={athletes} wodsPublished={wodsPublished} wellness={wellness} plansKnown={plansKnown} isInactive={isInactive} />
      )}
    </>
  )
}

/* ── PC: KPI strip, filter row, table and a side panel with the selected athlete ── */
function AthletesDesk({ athletes, wodsPublished, wellness, plansKnown, isInactive }: {
  athletes: AthleteRow[]; wodsPublished: number; wellness: Wellness | null; plansKnown: boolean; isInactive: (r: AthleteRow) => boolean
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<DeskFilter>('all')
  const [selected, setSelected] = useState<string | null>(null)

  const noPlan = (r: AthleteRow) => plansKnown && (r.planState === 'none' || r.planState === 'expired' || r.planState === 'no_classes')
  const counts = {
    all: athletes.length,
    active: athletes.filter(r => !isInactive(r)).length,
    inactive: athletes.filter(isInactive).length,
    pain: athletes.filter(r => !!r.pain).length,
    noplan: athletes.filter(noPlan).length,
  }
  const shown = athletes
    .filter(r => { const q = query.trim().toLowerCase(); return !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) })
    .filter(r => filter === 'all' ? true : filter === 'active' ? !isInactive(r) : filter === 'inactive' ? isInactive(r) : filter === 'pain' ? !!r.pain : noPlan(r))
    .sort((a, b) => b.wods30 - a.wods30 || a.name.localeCompare(b.name, 'es'))
  const sel = athletes.find(r => r.id === selected) ?? null
  const lowEnergy = wellness?.today.lowEnergy ?? 0

  const options = [
    { key: 'all' as const, label: 'Todos', count: counts.all },
    { key: 'active' as const, label: 'Activos', count: counts.active },
    { key: 'inactive' as const, label: `Inactivos ${INACTIVE_DAYS}+`, count: counts.inactive },
    { key: 'pain' as const, label: 'Con dolor', count: counts.pain },
    ...(plansKnown ? [{ key: 'noplan' as const, label: 'Sin plan', count: counts.noplan }] : []),
  ]

  return (
    <div className={cn('hidden lg:flex flex-col gap-4 w-full', DESK_BODY)}>
      <KpiStrip items={[
        { label: 'Atletas', value: counts.all, onClick: () => setFilter('all'), active: filter === 'all' },
        { label: 'WODs publicados · 30 días', value: wodsPublished },
        { label: `Inactivos ${INACTIVE_DAYS}+ días`, value: counts.inactive, tone: counts.inactive ? 'text-or' : undefined, onClick: () => setFilter('inactive'), active: filter === 'inactive' },
        { label: 'Con dolor esta semana', value: counts.pain, tone: counts.pain ? 'text-rd' : undefined, onClick: () => setFilter('pain'), active: filter === 'pain' },
        { label: 'Poca energía hoy', value: wellness ? lowEnergy : '–', tone: lowEnergy ? 'text-or' : undefined },
        plansKnown
          ? { label: 'Sin plan vigente', value: counts.noplan, tone: counts.noplan ? 'text-or' : undefined, onClick: () => setFilter('noplan'), active: filter === 'noplan' }
          : { label: 'Respondieron hoy', value: wellness ? wellness.today.n : '–' },
      ]} />

      <div className="flex items-center gap-3 flex-wrap">
        <DeskSearch value={query} onChange={setQuery} placeholder="Buscar por nombre o email" label="Buscar atleta" className="flex-1 min-w-[260px] max-w-md" />
        <FilterPills label="Filtrar atletas" value={filter} onChange={setFilter} options={options} />
      </div>

      <div className={cn('grid gap-4 items-start', sel ? 'grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]' : 'grid-cols-1')}>
        <Card padding={false} className="overflow-hidden">
          <table className={tableCls}>
            <thead>
              <tr>
                <th className={thCls}>Nombre</th>
                <th className={thCls}>Último WOD</th>
                <th className={thCls}>Asistencia 30d</th>
                <th className={cn(thCls, 'text-right')}>Racha</th>
                {plansKnown && <th className={thCls}>Plan</th>}
                <th className={thCls}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(r => {
                const days = daysSince(r.lastResultAt)
                const inactive = isInactive(r)
                const pct = wodsPublished ? Math.min(100, Math.round((r.wods30 / wodsPublished) * 100)) : 0
                const meta = r.planState ? PLAN_STATE_META[r.planState] : null
                return (
                  <tr key={r.id} onClick={() => setSelected(selected === r.id ? null : r.id)} aria-selected={selected === r.id}
                    tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(selected === r.id ? null : r.id) } }}
                    className={cn(rowCls, selected === r.id && rowActiveCls)}>
                    <td className={tdCls}>
                      <div className="flex items-center gap-3 min-w-0">
                        <Face r={r} size="size-9" />
                        <div className="min-w-0">
                          <div className="font-semibold truncate flex items-center gap-2">
                            {r.name}
                            {r.role !== 'athlete' && <span className="px-1.5 py-0.5 rounded-full bg-ac/15 text-ac text-[10px] font-bold">{roleLabel(r.role)}</span>}
                          </div>
                          <div className="text-xs text-mu truncate">{r.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className={cn(tdCls, 'whitespace-nowrap', inactive ? 'text-or' : 'text-mu')}>
                      {days === null ? 'Sin resultados' : days === 0 ? 'Hoy' : days === 1 ? 'Ayer' : `Hace ${days} días`}
                    </td>
                    <td className={tdCls}>
                      <div className="flex items-center gap-2.5">
                        <span className="tabular-nums w-6 text-right">{r.wods30}</span>
                        <span className="w-24 h-1.5 rounded-full bg-p3 overflow-hidden" aria-hidden><span className="block h-full rounded-full bg-ac" style={{ width: `${pct}%` }} /></span>
                      </div>
                    </td>
                    <td className={cn(tdCls, 'text-right tabular-nums')}>{r.streak ? `${r.streak} ${r.streak === 1 ? 'día' : 'días'}` : <span className="text-fa">–</span>}</td>
                    {plansKnown && (
                      <td className={tdCls}>
                        <div className="truncate max-w-[180px]">{r.plan ?? <span className="text-mu">Sin plan</span>}</div>
                        {meta && r.planState !== 'none' && <div className={cn('text-xs', PLAN_TONE[meta.color])}>{meta.label}</div>}
                      </td>
                    )}
                    <td className={tdCls}>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold', inactive ? 'bg-or/15 text-or' : 'bg-gr/15 text-gr')}>{inactive ? 'Inactivo' : 'Activo'}</span>
                        {r.pain && <span className={cn('px-2 py-0.5 rounded-full text-xs font-semibold', r.pain === 'pain' ? 'bg-rd/15 text-rd' : 'bg-or/15 text-or')}>{r.pain === 'pain' ? 'Dolor' : 'Tensión'}</span>}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {shown.length === 0 && <tr><td colSpan={plansKnown ? 6 : 5} className="text-center text-mu text-sm py-10">Ningún atleta coincide.</td></tr>}
            </tbody>
          </table>
        </Card>

        {sel && <AthletePanel r={sel} wellness={wellness} wodsPublished={wodsPublished} plansKnown={plansKnown} inactive={isInactive(sel)} onClose={() => setSelected(null)} />}
      </div>
    </div>
  )
}

function Face({ r, size }: { r: AthleteRow; size: string }) {
  const initials = r.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
  return r.avatar
    ? <img src={r.avatar} alt="" className={cn(size, 'rounded-full object-cover flex-shrink-0')} />
    : <span className={cn(size, 'rounded-full bg-p3 grid place-items-center font-bold text-xs text-mu flex-shrink-0')}>{initials}</span>
}

function AthletePanel({ r, wellness, wodsPublished, plansKnown, inactive, onClose }: {
  r: AthleteRow; wellness: Wellness | null; wodsPublished: number; plansKnown: boolean; inactive: boolean; onClose: () => void
}) {
  const days = daysSince(r.lastResultAt)
  const painAreas = (wellness?.pain ?? []).filter(p => p.people.some(x => x.id === r.id)).map(p => ({ area: areaLabel(p.area), level: p.people.find(x => x.id === r.id)?.level }))
  const today = wellness?.today.people.find(x => x.id === r.id) ?? null
  const hard = wellness?.hardStreak.find(h => h.id === r.id) ?? null
  const LEVEL = ['', 'Baja', 'Normal', 'Alta']
  const meta = r.planState ? PLAN_STATE_META[r.planState] : null
  return (
    <SidePanel title={r.name} eyebrow={roleLabel(r.role)} sub={r.email} onClose={onClose}>
      <div className="flex items-center gap-3">
        <Face r={r} size="size-14" />
        <div className="text-sm text-mu min-w-0">
          {r.city && <div className="truncate">{r.city}</div>}
          <div>En el box desde {formatDateOnly(toDateInput(r.joinedAt), { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-2xl overflow-hidden">
        {([['WODs · 30d', `${r.wods30}${wodsPublished ? `/${wodsPublished}` : ''}`], ['Racha', r.streak ? `${r.streak} d` : '–'], ['Último WOD', days === null ? '–' : days === 0 ? 'Hoy' : `${days} d`]] as const).map(([l, v]) => (
          <div key={l} className="bg-p2 p-3">
            <div className="text-[22px] leading-none tabular-nums">{v}</div>
            <div className="text-xs text-mu mt-1.5">{l}</div>
          </div>
        ))}
      </div>
      {inactive && (
        <div className="flex gap-2.5 p-3 rounded-2xl bg-or/10 text-or text-sm">
          <AlertCircle size={18} className="flex-shrink-0 mt-px" aria-hidden />
          <span className="text-pretty">Lleva {INACTIVE_DAYS}+ días sin registrar un WOD. Un mensaje a tiempo ayuda.</span>
        </div>
      )}
      {plansKnown && (
        <div>
          <div className="text-xs font-semibold text-mu mb-1.5">Plan</div>
          <div className="rounded-2xl bg-p2 p-3.5 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="font-medium truncate">{r.plan ?? 'Sin plan'}</div>
              {r.planEnds && <div className="text-xs text-mu">Vence el {formatDateOnly(r.planEnds, { day: 'numeric', month: 'long' })}</div>}
            </div>
            {meta && <span className={cn('text-xs font-semibold', PLAN_TONE[meta.color])}>{meta.label}</span>}
          </div>
        </div>
      )}
      <div>
        <div className="text-xs font-semibold text-mu mb-1.5">Bienestar · 7 días</div>
        <div className="rounded-2xl bg-p2 p-3.5 flex flex-col gap-1.5 text-sm">
          {painAreas.length === 0 && !today && !hard && <span className="text-mu">Sin alertas.</span>}
          {painAreas.map(p => (
            <div key={p.area} className="flex items-center gap-2"><span className={cn('size-2 rounded-full', p.level === 'pain' ? 'bg-rd' : 'bg-or')} aria-hidden />{p.level === 'pain' ? 'Dolor' : 'Tensión'} en {p.area.toLowerCase()}</div>
          ))}
          {hard && <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-rd" aria-hidden />{hard.n} entrenos seguidos al fallo</div>}
          {today && <div className="text-mu">Hoy: sueño {LEVEL[today.sleep ?? 0]?.toLowerCase() || '–'} · energía {LEVEL[today.energy ?? 0]?.toLowerCase() || '–'}</div>}
        </div>
      </div>
      <div className="flex gap-2 flex-wrap">
        {plansKnown && <Link href={`/manage/members/${r.id}`} className="h-10 px-4 rounded-full bg-t text-bg text-sm font-bold inline-flex items-center">Ver ficha</Link>}
        {r.email && <a href={`mailto:${r.email}`} className="h-10 px-4 rounded-full bg-p2 text-t text-sm font-bold inline-flex items-center hover:bg-p3">Escribir correo</a>}
      </div>
    </SidePanel>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <Card padding={false} className="p-4">
      <div className={cn('font-display text-3xl font-bold tabular-nums leading-none tracking-tight', tone)}>{value}</div>
      <div className="text-[11px] text-mu mt-1.5 leading-tight">{label}</div>
    </Card>
  )
}
