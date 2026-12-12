'use client'
import { useCallback, useMemo, useState } from 'react'
import { Search } from '@/components/ui/icons'
import { Avatar, Chips, Stat } from '@/components/manage/ui'
import { PageTitle } from '@/components/admin/AdminChrome'
import { formatDateOnly, toDateInput } from '@/lib/utils/dates'
import { DeskSearch, DeskSelect, SidePanel, SortTh, nextSort, tableWrap, tdCls, trCls, type SortState } from '@/components/manage/desk-kit'
import { cn } from '@/lib/utils/cn'

export interface UserRow {
  id: string; name: string; email: string; avatar: string | null; city: string | null; createdAt: string
  kind: 'admin' | 'coach' | 'athlete'; boxes: string[]; lastSeen: string | null; events: number
}
type Filter = 'all' | 'admin' | 'coach' | 'athlete' | 'nobox' | 'quiet'
const KIND = { admin: 'Administrador de box', coach: 'Coach', athlete: 'Atleta' }
const PAGE = 60

export function UsersView({ rows }: { rows: UserRow[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const test = (f: Filter) => (r: UserRow) => f === 'all' ? true : f === 'nobox' ? r.boxes.length === 0 : f === 'quiet' ? !r.lastSeen : r.kind === f
  const n = (f: Filter) => rows.filter(test(f)).length
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter(test(filter)).filter(r => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.boxes.some(b => b.toLowerCase().includes(q)))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, filter, query])

  return (
    <>
      <PageTitle title="Usuarios" sub="Todas las personas registradas: de qué box son, qué rol tienen y cuándo usaron la app por última vez." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4 lg:gap-1 lg:rounded-[20px] lg:overflow-hidden lg:[&>*]:rounded-none">
        <Stat label="Registrados" value={rows.length} />
        <Stat label="Administradores de box" value={n('admin')} />
        <Stat label="Coaches" value={n('coach')} />
        <Stat label="Sin box" value={n('nobox')} tone={n('nobox') ? 'text-or' : undefined} hint="se registraron y no se unieron" />
      </div>
      <UsersDesk rows={rows} />
      <div className="lg:hidden">
      <label className="relative block mb-3">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-fa" aria-hidden />
        <input type="search" value={query} onChange={e => { setQuery(e.target.value); setLimit(PAGE) }} placeholder="Buscar por nombre, correo o box" aria-label="Buscar usuario"
          className="w-full h-12 pl-11 pr-4 rounded-2xl bg-p text-t text-base sm:text-sm outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 placeholder:text-fa" />
      </label>
      <Chips label="Filtrar usuarios" value={filter} onChange={f => { setFilter(f); setLimit(PAGE) }} options={[
        { key: 'all', label: 'Todos' }, { key: 'athlete', label: 'Atletas', count: n('athlete') }, { key: 'coach', label: 'Coaches', count: n('coach') },
        { key: 'admin', label: 'Admins de box', count: n('admin') }, { key: 'nobox', label: 'Sin box', count: n('nobox'), tone: 'text-or' },
        { key: 'quiet', label: 'Sin uso en 30 días', count: n('quiet'), tone: 'text-or' },
      ]} />
      <ul className="flex flex-col gap-2 mt-4">
        {shown.slice(0, limit).map(r => (
          <li key={r.id} className="flex items-center gap-3 p-3 rounded-2xl bg-p">
            <Avatar name={r.name} src={r.avatar} size={40} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold truncate">{r.name} <span className="text-xs font-normal text-mu">· {KIND[r.kind]}</span></div>
              <div className="text-xs text-mu truncate">{r.email}</div>
              <div className="text-[11px] text-fa truncate">{r.boxes.length ? r.boxes.join(', ') : 'Sin box'}{r.city ? ` · ${r.city}` : ''}</div>
            </div>
            <div className="text-right text-xs flex-shrink-0">
              <div className={r.lastSeen ? 'text-mu' : 'text-or'}>{r.lastSeen ? formatDateOnly(toDateInput(r.lastSeen), { day: 'numeric', month: 'short' }) : 'Sin uso'}</div>
              <div className="text-fa tabular-nums">{r.events} acciones</div>
              <div className="text-fa">Alta {formatDateOnly(toDateInput(r.createdAt), { month: 'short', year: '2-digit' })}</div>
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className="text-sm text-mu p-4">Nadie coincide.</li>}
      </ul>
      {shown.length > limit && <button type="button" onClick={() => setLimit(l => l + PAGE)} className="mt-4 h-11 px-5 rounded-full bg-p2 text-sm font-bold">Ver más ({shown.length - limit})</button>}
      </div>
    </>
  )
}

/* ───────────────────────── Desktop (lg+) ───────────────────────── */

type Key = 'name' | 'kind' | 'boxes' | 'seen' | 'events' | 'created'
const KIND_RANK = { admin: 0, coach: 1, athlete: 2 }
const short = (iso: string, year = false) => formatDateOnly(toDateInput(iso), year ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })

function UsersDesk({ rows }: { rows: UserRow[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(150)
  const [sort, setSort] = useState<SortState<Key>>({ key: 'created', dir: 'desc' })
  const [openId, setOpenId] = useState<string | null>(null)
  const close = useCallback(() => setOpenId(null), [])
  const onSort = (k: Key) => setSort(x => nextSort(x, k, k === 'name' || k === 'kind' ? 'asc' : 'desc'))
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const test = (r: UserRow) => filter === 'all' ? true : filter === 'nobox' ? r.boxes.length === 0 : filter === 'quiet' ? !r.lastSeen : r.kind === filter
    const val = (r: UserRow): string | number => sort.key === 'name' ? r.name.toLowerCase() : sort.key === 'kind' ? KIND_RANK[r.kind]
      : sort.key === 'boxes' ? r.boxes.length : sort.key === 'seen' ? r.lastSeen ?? '' : sort.key === 'events' ? r.events : r.createdAt
    const dir = sort.dir === 'asc' ? 1 : -1
    return rows.filter(test).filter(r => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.boxes.some(b => b.toLowerCase().includes(q)))
      .sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'string' ? x.localeCompare(y as string, 'es') : x - (y as number)) * dir })
  }, [rows, filter, query, sort])
  const open = rows.find(r => r.id === openId) ?? null

  return (
    <div className="hidden lg:flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <DeskSearch value={query} onChange={v => { setQuery(v); setLimit(150) }} placeholder="Buscar por nombre, correo o box" label="Buscar usuario" />
        <DeskSelect label="Tipo" value={filter} onChange={v => { setFilter(v); setLimit(150) }} options={[['all', 'Todos'], ['athlete', 'Atletas'], ['coach', 'Coaches'], ['admin', 'Admins de box'], ['nobox', 'Sin box'], ['quiet', 'Sin uso en 30 días']]} />
        <span className="text-sm text-mu tabular-nums px-2">{shown.length} personas</span>
      </div>
      <div className="flex items-start gap-4">
        <div className={cn(tableWrap, 'flex-1 min-w-0')}>
          <table className="w-full text-sm">
            <thead>
              <tr>
                <SortTh k="name" sort={sort} onSort={onSort}>Nombre</SortTh>
                <SortTh k="kind" sort={sort} onSort={onSort}>Rol</SortTh>
                <SortTh k="boxes" sort={sort} onSort={onSort}>Box</SortTh>
                <SortTh k="seen" sort={sort} onSort={onSort}>Último uso</SortTh>
                <SortTh k="events" sort={sort} onSort={onSort} className="text-right">Acciones 30 d</SortTh>
                <SortTh k="created" sort={sort} onSort={onSort}>Alta</SortTh>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map(r => {
                const on = r.id === openId
                return (
                  <tr key={r.id} className={trCls(on)} onClick={() => setOpenId(on ? null : r.id)}>
                    <td className={tdCls}>
                      <button type="button" aria-expanded={on} onClick={e => { e.stopPropagation(); setOpenId(on ? null : r.id) }} className="flex items-center gap-3 text-left min-w-0">
                        <Avatar name={r.name} src={r.avatar} size={32} />
                        <span className="min-w-0"><span className="block font-semibold truncate max-w-[220px]">{r.name}</span><span className="block text-xs text-mu truncate max-w-[220px]">{r.email}</span></span>
                      </button>
                    </td>
                    <td className={cn(tdCls, 'text-mu whitespace-nowrap')}>{KIND[r.kind]}</td>
                    <td className={cn(tdCls, 'max-w-[220px] truncate', r.boxes.length ? 'text-mu' : 'text-or')}>{r.boxes.length ? r.boxes.join(', ') : 'Sin box'}</td>
                    <td className={cn(tdCls, 'whitespace-nowrap', r.lastSeen ? 'text-mu' : 'text-or')}>{r.lastSeen ? short(r.lastSeen) : 'Sin uso'}</td>
                    <td className={cn(tdCls, 'text-right tabular-nums')}>{r.events}</td>
                    <td className={cn(tdCls, 'text-mu whitespace-nowrap')}>{formatDateOnly(toDateInput(r.createdAt), { month: 'short', year: '2-digit' })}</td>
                  </tr>
                )
              })}
              {shown.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-mu">Nadie coincide.</td></tr>}
            </tbody>
          </table>
          {shown.length > limit && <div className="p-3 border-t border-[var(--ln)] text-center"><button type="button" onClick={() => setLimit(l => l + 150)} className="h-10 px-5 rounded-full bg-p2 text-sm font-bold">Ver más ({shown.length - limit})</button></div>}
        </div>
        {open && (
          <SidePanel key={open.id} title={open.name} eyebrow={KIND[open.kind]} onClose={close}>
            <div className="flex items-center gap-3">
              <Avatar name={open.name} src={open.avatar} size={52} />
              <div className="min-w-0 text-sm"><div className="text-mu break-words">{open.email}</div>{open.city && <div className="text-xs text-fa">{open.city}</div>}</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-p2 p-3.5"><div className="font-display text-2xl tabular-nums leading-none">{open.events}</div><div className="text-xs text-mu mt-1.5">Acciones en 30 días</div></div>
              <div className="rounded-2xl bg-p2 p-3.5"><div className={cn('font-display text-2xl leading-none', !open.lastSeen && 'text-or')}>{open.lastSeen ? short(open.lastSeen) : '—'}</div><div className="text-xs text-mu mt-1.5">Último uso</div></div>
            </div>
            <div>
              <div className="text-xs font-semibold text-mu mb-1.5">Boxes</div>
              {open.boxes.length === 0 ? <p className="text-sm text-or">Se registró y no se unió a ningún box.</p> : (
                <ul className="flex flex-wrap gap-1.5">{open.boxes.map((b, i) => <li key={i} className="h-8 px-3 rounded-full bg-p2 text-xs font-semibold grid place-items-center">{b}</li>)}</ul>
              )}
            </div>
            <p className="text-xs text-fa">Cuenta creada el {short(open.createdAt, true)}.</p>
          </SidePanel>
        )}
      </div>
    </div>
  )
}
