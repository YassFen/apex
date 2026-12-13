'use client'
import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Search, UserPlus, ChevronRight, Users, ArrowsClockwise, Snowflake, EnvelopeSimple, ArrowRight } from '@/components/ui/icons'
import { Topbar } from '@/components/layout/Topbar'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/Toast'
import { Segmented } from '@/components/ui/motion'
import { Avatar, BoxTabs, Chips, Empty, MigrationNotice, Stat, selectCls, shareInvite } from '@/components/manage/ui'
import { DeskAction, DeskHeader, DeskSearch, DeskSelect, DeskToggle, KpiStrip, SidePanel, SortTh, deskPage, nextSort, tableWrap, tdCls, thCls, trCls, type SortState } from '@/components/manage/desk-kit'
import { labelCls } from '@/components/ui/Field'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/utils/errors'
import { PLAN_STATE_META, type PlanState } from '@/lib/utils/membership'
import { daysBetween, formatDateOnly, todayISO } from '@/lib/utils/dates'
import { medicalState, reminderText, type ReminderKind } from '@/lib/utils/front-desk'
import { WhatsAppReminder, remindersFor } from '@/components/manage/FrontDeskCards'
import { cn, roleLabel } from '@/lib/utils/cn'
import type { Profile, Box } from '@/lib/types/database'

export interface MemberRow {
  id: string; name: string; email: string; avatar: string | null; role: string; isActive: boolean; isOwner: boolean
  joinedDays: number; attendance30: number; lastDays: number | null
  plan: string | null; state: PlanState; endsOn: string | null; left: number | null
  phone?: string | null
  /** Apto médico end date; undefined when the feature isn't set up on the server. */
  medicalUntil?: string | null
}

type Filter = 'all' | 'active' | 'inactive' | 'expiring' | 'frozen' | 'low' | 'new' | 'removed' | 'medical'
export const INACTIVE_DAYS = 14
export const LOW_ATTENDANCE = 4
export const NEW_DAYS = 30

const isAway = (r: MemberRow) => !r.isActive || (r.lastDays ?? r.joinedDays) >= INACTIVE_DAYS
const TESTS: Record<Filter, (r: MemberRow) => boolean> = {
  all: () => true,
  active: r => !isAway(r),
  inactive: r => r.isActive && isAway(r),
  expiring: r => r.isActive && (r.state === 'expiring' || r.state === 'expired' || r.state === 'no_classes'),
  frozen: r => r.isActive && r.state === 'frozen',
  low: r => !isAway(r) && r.attendance30 < LOW_ATTENDANCE,
  new: r => r.isActive && r.joinedDays <= NEW_DAYS,
  removed: r => !r.isActive,
  medical: r => r.isActive && r.medicalUntil !== undefined && medicalState(r.medicalUntil, todayISO()) !== 'ok',
}

/** The WhatsApp reminder that fits the filter being looked at. */
function reminderOf(r: MemberRow, filter: Filter): ReminderKind | null {
  if (filter === 'expiring') return r.state === 'expired' ? 'expired' : r.state === 'no_classes' ? 'no_classes' : r.state === 'expiring' ? 'expiring' : null
  if (filter === 'inactive') return 'away'
  if (filter === 'medical') return 'medical'
  return null
}
const reminderFor = (r: MemberRow, k: ReminderKind, box: Box) => {
  const today = todayISO()
  return reminderText(k, { name: r.name, box: box.name, plan: r.plan, endsOn: r.endsOn, days: k === 'away' ? (r.lastDays ?? r.joinedDays) : r.medicalUntil ? daysBetween(today, r.medicalUntil) : null, medicalUntil: r.medicalUntil })
}

function lastLabel(r: MemberRow): string {
  if (!r.isActive) return 'Cuenta desactivada'
  if (r.lastDays === null) return 'Aún no viene'
  if (r.lastDays === 0) return 'Vino hoy'
  if (r.lastDays === 1) return 'Vino ayer'
  return `Hace ${r.lastDays} días`
}

export function MembersView({ me, profile, box, boxes, rows, initialFilter, missing }: { me: string; profile: Profile; box: Box; boxes: Box[]; rows: MemberRow[]; initialFilter: string; missing: boolean }) {
  const { fire } = useToast()
  const [who, setWho] = useState<'athletes' | 'coaches'>('athletes')
  const [filter, setFilter] = useState<Filter>((initialFilter in TESTS ? initialFilter : 'all') as Filter)
  const [query, setQuery] = useState('')

  const athletes = useMemo(() => rows.filter(r => r.role === 'athlete'), [rows])
  const coaches = useMemo(() => rows.filter(r => r.role !== 'athlete'), [rows])
  const count = (f: Filter) => athletes.filter(TESTS[f]).length

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (who === 'coaches' ? coaches : athletes.filter(TESTS[filter]))
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }, [who, coaches, athletes, filter, query])

  const invite = () => shareInvite(box, fire)

  return (
    <>
      <Topbar pageHeader title="Personas" profile={profile} backHref={null} actions={
        <button type="button" onClick={invite} aria-label="Invitar"
          className="lg:hidden inline-flex items-center gap-1.5 h-10 px-3 sm:px-4 rounded-full bg-ac text-onac text-sm font-bold">
          <UserPlus size={16} aria-hidden /><span className="hidden sm:inline">Invitar</span>
        </button>
      } />
      <MembersDesk me={me} box={box} boxes={boxes} rows={rows} initialFilter={initialFilter} missing={missing} onInvite={invite} />

      <div className="p-4 lg:p-6 grid grid-cols-1 gap-4 max-w-3xl w-full lg:hidden">
        <BoxTabs boxes={boxes} current={box.id} base="/manage/members" />
        {missing && <MigrationNotice />}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 stagger">
          <Stat label="Atletas activos" value={count('active')} />
          <Stat label="Por vencer o vencidos" value={count('expiring')} tone={count('expiring') ? 'text-or' : undefined} />
          <Stat label="Congelados" value={count('frozen')} tone={count('frozen') ? 'text-bl' : undefined} />
          <Stat label={`Sin venir ${INACTIVE_DAYS}+ días`} value={count('inactive')} tone={count('inactive') ? 'text-rd' : undefined} />
        </div>

        <Segmented id="who" value={who} onChange={setWho} options={[['athletes', `Atletas · ${athletes.length}`], ['coaches', `Coaches · ${coaches.length}`]]} />

        <label className="relative block">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-fa" aria-hidden />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar por nombre o email" aria-label="Buscar persona"
            className="w-full h-12 pl-11 pr-4 rounded-2xl bg-p text-t text-base sm:text-sm outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 placeholder:text-fa" />
        </label>

        {who === 'athletes' && (
          <Chips label="Filtrar atletas" value={filter} onChange={setFilter} options={[
            { key: 'all', label: 'Todos' },
            { key: 'active', label: 'Activos', count: count('active') },
            { key: 'expiring', label: 'Por vencer', count: count('expiring'), tone: 'text-or' },
            { key: 'frozen', label: 'Congelados', count: count('frozen'), tone: 'text-bl' },
            { key: 'low', label: 'Baja asistencia', count: count('low'), tone: 'text-or' },
            { key: 'inactive', label: 'Inactivos', count: count('inactive'), tone: 'text-rd' },
            { key: 'new', label: 'Nuevos', count: count('new'), tone: 'text-gr' },
            ...(rows.some(r => r.medicalUntil !== undefined) ? [{ key: 'medical' as Filter, label: 'Apto médico', count: count('medical'), tone: 'text-or' }] : []),
            { key: 'removed', label: 'Dados de baja', count: count('removed') },
          ]} />
        )}

        {filter === 'low' && who === 'athletes' && <p className="text-xs text-mu -mt-1">Menos de {LOW_ATTENDANCE} asistencias en los últimos 30 días.</p>}
        {filter === 'inactive' && who === 'athletes' && <p className="text-xs text-mu -mt-1">Llevan {INACTIVE_DAYS} días o más sin venir. Un mensaje a tiempo evita la baja: toca WhatsApp y el mensaje sale escrito.</p>}
        {filter === 'expiring' && who === 'athletes' && <p className="text-xs text-mu -mt-1">Planes por vencer, vencidos o sin clases. Toca WhatsApp para enviar el recordatorio de pago con el mensaje listo.</p>}
        {filter === 'medical' && who === 'athletes' && <p className="text-xs text-mu -mt-1">Sin apto médico, vencido o por vencer en 30 días. Regístralo en la ficha de cada persona.</p>}

        {rows.length <= 1 ? (
          <Empty icon={<Users size={26} />} title="Aún no hay personas en el box" body={`Comparte el código ${box.invite_code} para que se sumen.`} />
        ) : (
          <ul className="flex flex-col gap-2 stagger">
            {shown.map(r => {
              const meta = PLAN_STATE_META[r.state]
              const away = isAway(r)
              return (
                <li key={r.id}>
                  <Link href={`/manage/members/${r.id}?box=${box.id}`} data-track-off className="tap-card flex items-center gap-3 p-3.5 rounded-2xl bg-p">
                    <Avatar name={r.name} src={r.avatar} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm truncate">{r.name}</span>
                        {r.role !== 'athlete' && <span className="px-1.5 py-0.5 rounded-full bg-ac/15 text-ac text-[10px] font-bold uppercase">{roleLabel(r.role)}</span>}
                      </div>
                      <div className={cn('text-xs mt-0.5 flex items-center gap-1.5', away && r.role === 'athlete' ? 'text-or' : 'text-mu')}>
                        <span className="truncate">{lastLabel(r)}{r.role === 'athlete' ? ` · ${r.attendance30} en 30 días` : ''}</span>
                      </div>
                      {r.plan && (
                        <div className="text-[11px] text-fa mt-0.5 truncate">
                          {r.plan}{r.left !== null ? ` · ${r.left} clases` : ''}{r.endsOn ? ` · vence ${formatDateOnly(r.endsOn, { day: 'numeric', month: 'short' })}` : ''}
                        </div>
                      )}
                    </div>
                    {r.role === 'athlete' && (r.isActive ? <Badge color={meta.color}>{meta.label}</Badge> : <Badge color="neutral">De baja</Badge>)}
                    <ChevronRight size={16} className="text-fa flex-shrink-0" aria-hidden />
                  </Link>
                  {who === 'athletes' && (() => { const k = reminderOf(r, filter); return k ? <div className="flex justify-end -mt-1 px-1 pt-2"><WhatsAppReminder compact kind={k} phone={r.phone ?? null} text={reminderFor(r, k, box)} /></div> : null })()}
                </li>
              )
            })}
            {shown.length === 0 && <li className="text-center text-mu text-sm py-8">Nadie coincide con ese filtro.</li>}
          </ul>
        )}
      </div>
    </>
  )
}

/* ───────────────────────── Desktop (lg+) ───────────────────────── */

type StateFilter = 'all' | 'active' | 'expiring' | 'expired' | 'frozen' | 'none'
type RoleFilter = 'all' | 'athlete' | 'coach' | 'admin'
type SortKey = 'name' | 'plan' | 'state' | 'ends' | 'att' | 'last' | 'role'
const STATE_RANK: Record<PlanState, number> = { expired: 0, no_classes: 0, expiring: 1, frozen: 2, active: 3, none: 4 }
const ROLE_RANK: Record<string, number> = { admin: 0, coach: 1, athlete: 2 }
const short = (d: string) => formatDateOnly(d, { day: 'numeric', month: 'short' })

function MembersDesk({ me, box, boxes, rows, initialFilter, missing, onInvite }: {
  me: string; box: Box; boxes: Box[]; rows: MemberRow[]; initialFilter: string; missing: boolean; onInvite: () => void
}) {
  const [query, setQuery] = useState('')
  const [state, setState] = useState<StateFilter>(initialFilter === 'expiring' ? 'expiring' : initialFilter === 'frozen' ? 'frozen' : 'all')
  const [plan, setPlan] = useState('all')
  const [role, setRole] = useState<RoleFilter>('all')
  const [away, setAway] = useState(initialFilter === 'inactive')
  const [removed, setRemoved] = useState(initialFilter === 'removed')
  const [medOnly, setMedOnly] = useState(initialFilter === 'medical')
  const [sort, setSort] = useState<SortState<SortKey>>({ key: 'name', dir: 'asc' })
  const [openId, setOpenId] = useState<string | null>(null)
  const close = useCallback(() => setOpenId(null), [])
  const boxQ = `?box=${box.id}`

  const athletes = rows.filter(r => r.role === 'athlete')
  const count = (f: Filter) => athletes.filter(TESTS[f]).length
  const plans = useMemo(() => [...new Set(rows.map(r => r.plan).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'es')), [rows])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const stateOk = (r: MemberRow) => state === 'all' ? true : state === 'expired' ? r.state === 'expired' || r.state === 'no_classes' : r.state === state
    const list = rows
      .filter(r => (removed ? !r.isActive : r.isActive))
      .filter(r => !away || (r.isActive && isAway(r)))
      .filter(r => !medOnly || TESTS.medical(r))
      .filter(stateOk)
      .filter(r => plan === 'all' || r.plan === plan)
      .filter(r => role === 'all' || r.role === role)
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
    const val = (r: MemberRow): number | string => {
      switch (sort.key) {
        case 'name': return r.name.toLowerCase()
        case 'plan': return (r.plan ?? '￿').toLowerCase()
        case 'state': return STATE_RANK[r.state]
        case 'ends': return r.endsOn ?? '9999'
        case 'att': return r.attendance30
        case 'last': return r.lastDays ?? 99999
        case 'role': return ROLE_RANK[r.role] ?? 3
      }
    }
    const dir = sort.dir === 'asc' ? 1 : -1
    return list.sort((a, b) => {
      const x = val(a), y = val(b)
      const c = typeof x === 'string' ? x.localeCompare(y as string, 'es') : x - (y as number)
      return c * dir || a.name.localeCompare(b.name, 'es')
    })
  }, [rows, query, state, plan, role, away, removed, medOnly, sort])

  const open = rows.find(r => r.id === openId) ?? null
  const onSort = (k: SortKey) => setSort(s => nextSort(s, k, k === 'att' ? 'desc' : 'asc'))

  return (
    <div className={deskPage}>
      <DeskHeader eyebrow={box.name} title="Personas" sub={`${athletes.filter(r => r.isActive).length} atletas y ${rows.filter(r => r.role !== 'athlete' && r.isActive).length} del equipo. Toca una fila para ver su resumen.`}
        actions={<DeskAction tone="primary" icon={<UserPlus size={16} aria-hidden />} onClick={onInvite}>Agregar persona</DeskAction>} />
      <BoxTabs boxes={boxes} current={box.id} base="/manage/members" />
      {missing && <MigrationNotice />}
      <KpiStrip items={[
        { label: 'Atletas activos', value: count('active') },
        { label: 'Por vencer o vencidos', value: count('expiring'), tone: count('expiring') ? 'text-or' : undefined },
        { label: 'Congelados', value: count('frozen'), tone: count('frozen') ? 'text-bl' : undefined },
        { label: `Sin venir ${INACTIVE_DAYS}+ días`, value: count('inactive'), tone: count('inactive') ? 'text-rd' : undefined },
        { label: `Nuevos (${NEW_DAYS} días)`, value: count('new'), tone: count('new') ? 'text-gr' : undefined },
      ]} />

      {/* Filters in one row */}
      <div className="flex items-center gap-2 flex-wrap">
        <DeskSearch value={query} onChange={setQuery} placeholder="Buscar por nombre o email" label="Buscar persona" />
        <DeskSelect label="Estado del plan" value={state} onChange={setState} options={[['all', 'Estado: todos'], ['active', 'Al día'], ['expiring', 'Por vencer'], ['expired', 'Vencido o sin clases'], ['frozen', 'Congelado'], ['none', 'Sin plan']]} />
        <DeskSelect label="Plan" value={plan} onChange={setPlan} options={[['all', 'Plan: todos'], ...plans.map(p => [p, p] as [string, string])]} />
        <DeskSelect label="Rol" value={role} onChange={setRole} options={[['all', 'Rol: todos'], ['athlete', 'Atletas'], ['coach', 'Coaches'], ['admin', 'Administradores']]} />
        <DeskToggle on={away} onChange={setAway} count={count('inactive')}>Inactivos</DeskToggle>
        {rows.some(r => r.medicalUntil !== undefined) && <DeskToggle on={medOnly} onChange={setMedOnly} count={count('medical')}>Apto médico</DeskToggle>}
        <DeskToggle on={removed} onChange={setRemoved} count={count('removed')}>Dados de baja</DeskToggle>
      </div>

      <div className="flex items-start gap-4">
        <div className={cn(tableWrap, 'flex-1 min-w-0')}>
          {rows.length <= 1 ? (
            <div className="p-10 text-center text-sm text-mu">Aún no hay personas en el box. Comparte el código <span className="font-semibold text-t tracking-widest">{box.invite_code}</span> para que se sumen.</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <SortTh k="name" sort={sort} onSort={onSort}>Nombre</SortTh>
                  <SortTh k="plan" sort={sort} onSort={onSort}>Plan</SortTh>
                  <SortTh k="state" sort={sort} onSort={onSort}>Estado del plan</SortTh>
                  <SortTh k="ends" sort={sort} onSort={onSort}>Vence</SortTh>
                  <SortTh k="att" sort={sort} onSort={onSort} className="text-right">Asist. 30 d</SortTh>
                  <SortTh k="last" sort={sort} onSort={onSort}>Último entreno</SortTh>
                  <SortTh k="role" sort={sort} onSort={onSort}>Rol</SortTh>
                </tr>
              </thead>
              <tbody>
                {shown.map(r => {
                  const meta = PLAN_STATE_META[r.state]
                  const on = r.id === openId
                  return (
                    <tr key={r.id} className={trCls(on)} onClick={() => setOpenId(on ? null : r.id)} data-track-off>
                      <td className={tdCls}>
                        <button type="button" className="flex items-center gap-3 min-w-0 text-left" aria-expanded={on} onClick={e => { e.stopPropagation(); setOpenId(on ? null : r.id) }}>
                          <Avatar name={r.name} src={r.avatar} size={34} />
                          <span className="min-w-0">
                            <span className="block font-semibold truncate max-w-[220px]">{r.name}</span>
                            <span className="block text-xs text-mu truncate max-w-[220px]">{r.email}</span>
                          </span>
                        </button>
                      </td>
                      <td className={cn(tdCls, 'text-mu max-w-[160px] truncate')}>{r.plan ?? '—'}</td>
                      <td className={tdCls}>{!r.isActive ? <Badge color="neutral">De baja</Badge> : r.role === 'athlete' || r.plan ? <Badge color={meta.color}>{meta.label}</Badge> : <span className="text-fa">—</span>}</td>
                      <td className={cn(tdCls, 'tabular-nums whitespace-nowrap', r.state === 'expiring' ? 'text-or' : r.state === 'expired' ? 'text-rd' : 'text-mu')}>
                        {r.endsOn ? short(r.endsOn) : '—'}{r.left !== null ? <span className="text-fa"> · {r.left} cl.</span> : null}
                      </td>
                      <td className={cn(tdCls, 'text-right tabular-nums font-semibold', r.role === 'athlete' && r.isActive && r.attendance30 < LOW_ATTENDANCE && 'text-or')}>{r.attendance30}</td>
                      <td className={cn(tdCls, 'whitespace-nowrap', r.isActive && isAway(r) && r.role === 'athlete' ? 'text-or' : 'text-mu')}>{lastLabel(r)}</td>
                      <td className={cn(tdCls, 'text-mu whitespace-nowrap')}>{roleLabel(r.role)}</td>
                    </tr>
                  )
                })}
                {shown.length === 0 && <tr><td colSpan={7} className="p-10 text-center text-mu">Nadie coincide con esos filtros.</td></tr>}
              </tbody>
            </table>
          )}
        </div>
        {open && <MemberPanel key={open.id} r={open} me={me} box={box} boxQ={boxQ} onClose={close} />}
      </div>
    </div>
  )
}

const ROLE_REASONS: Record<string, string> = {
  owner: 'El dueño del box siempre es administrador.',
  not_member: 'Esta persona está dada de baja. Reactiva su cuenta antes de cambiarle el rol.',
}

/** Summary of a person on the right of the table, with quick actions. Renewing and freezing open the full file with that sheet ready. */
function MemberPanel({ r, me, box, boxQ, onClose }: { r: MemberRow; me: string; box: Box; boxQ: string; onClose: () => void }) {
  const router = useRouter()
  const { fire } = useToast()
  const [busy, setBusy] = useState(false)
  const meta = PLAN_STATE_META[r.state]
  const file = `/manage/members/${r.id}${boxQ}`
  const canRole = !r.isOwner && r.id !== me && r.isActive
  const canFreeze = r.isActive && (r.state === 'active' || r.state === 'expiring' || r.state === 'no_classes')

  async function setRole(role: string) {
    setBusy(true)
    const { data, error } = await createClient().rpc('set_member_role', { p_box: box.id, p_user: r.id, p_role: role })
    setBusy(false)
    if (error) { fire(friendlyError(error.message), 'error'); return }
    if (data && data.ok === false) { fire(ROLE_REASONS[data.reason as string] ?? 'No se pudo cambiar el rol. Inténtalo de nuevo.', 'error'); return }
    fire('Rol actualizado', 'ok'); router.refresh()
  }

  return (
    <SidePanel title={r.name} eyebrow={roleLabel(r.role)} onClose={onClose}>
      <div className="flex items-center gap-3">
        <Avatar name={r.name} src={r.avatar} size={56} />
        <div className="min-w-0 text-sm">
          <div className="text-mu truncate">{r.email}</div>
          <div className="text-xs text-fa mt-0.5">{r.isActive ? `En el box hace ${r.joinedDays} días` : 'Cuenta desactivada'}</div>
        </div>
      </div>

      <div className="rounded-2xl bg-p2 p-4 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-mu">Plan</div>
            <div className="font-display text-lg font-bold tracking-tight truncate">{r.plan ?? 'Sin plan'}</div>
          </div>
          {r.isActive ? <Badge color={meta.color}>{meta.label}</Badge> : <Badge color="neutral">De baja</Badge>}
        </div>
        {(r.endsOn || r.left !== null) && (
          <div className="text-sm text-mu">{r.endsOn ? `Vence el ${short(r.endsOn)}` : ''}{r.endsOn && r.left !== null ? ' · ' : ''}{r.left !== null ? `quedan ${r.left} clases` : ''}</div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-p2 p-3.5">
          <div className="font-display text-2xl tabular-nums leading-none">{r.attendance30}</div>
          <div className="text-xs text-mu mt-1.5">Asistencias en 30 días</div>
        </div>
        <div className="rounded-2xl bg-p2 p-3.5">
          <div className={cn('font-display text-2xl tabular-nums leading-none', isAway(r) && r.isActive && 'text-or')}>{r.lastDays === null ? '—' : r.lastDays === 0 ? 'Hoy' : `${r.lastDays} d`}</div>
          <div className="text-xs text-mu mt-1.5">{lastLabel(r)}</div>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-xs font-semibold text-mu">Acciones rápidas</div>
        <div className="grid grid-cols-2 gap-2">
          {r.isActive && !missingPlan(r) && (
            <Link href={`${file}&do=assign`} className="h-10 px-3 rounded-full bg-t text-bg text-sm font-bold inline-flex items-center justify-center gap-1.5">
              <ArrowsClockwise size={15} aria-hidden /> {r.plan ? 'Renovar' : 'Asignar plan'}
            </Link>
          )}
          {canFreeze && (
            <Link href={`${file}&do=freeze`} className="h-10 px-3 rounded-full bg-p2 hover:bg-p3 text-sm font-bold inline-flex items-center justify-center gap-1.5">
              <Snowflake size={15} aria-hidden /> Congelar
            </Link>
          )}
          {r.email && (
            <a href={`mailto:${r.email}`} className="h-10 px-3 rounded-full bg-p2 hover:bg-p3 text-sm font-bold inline-flex items-center justify-center gap-1.5">
              <EnvelopeSimple size={15} aria-hidden /> Correo
            </a>
          )}
        </div>
        {r.role === 'athlete' && r.isActive && (() => {
          const kinds = remindersFor({ state: r.state, awayDays: isAway(r) ? (r.lastDays ?? r.joinedDays) : null, medicalUntil: r.medicalUntil, today: todayISO() })
          return kinds.length ? (
            <div className="flex flex-wrap gap-2">
              {kinds.map(k => <WhatsAppReminder key={k} compact kind={k} phone={r.phone ?? null} text={reminderFor(r, k, box)} />)}
            </div>
          ) : null
        })()}
        <div className="mt-1">
          <label className={labelCls} htmlFor={`role-${r.id}`}>Cambiar rol</label>
          <select id={`role-${r.id}`} className={selectCls} value={r.role} disabled={busy || !canRole} onChange={e => setRole(e.target.value)}>
            <option value="athlete">Atleta</option>
            <option value="coach">Coach</option>
            <option value="admin">Administrador</option>
          </select>
          {!canRole && <p className="text-xs text-mu mt-1.5">{r.isOwner ? 'El dueño del box siempre es administrador.' : r.id === me ? 'No puedes cambiar tu propio rol.' : 'Reactiva la cuenta desde la ficha para cambiarle el rol.'}</p>}
        </div>
      </div>

      <Link href={file} className="h-11 rounded-full ring-1 ring-inset ring-t/25 text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-p2">
        Ver ficha completa <ArrowRight size={15} aria-hidden />
      </Link>
    </SidePanel>
  )
}

/** Staff without a plan don't need the renew shortcut. */
const missingPlan = (r: MemberRow) => r.role !== 'athlete' && !r.plan
