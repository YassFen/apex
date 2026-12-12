'use client'
// Desktop list of boxes: sortable table with a side panel (summary + plan change).
import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { Badge } from '@/components/ui/Badge'
import { BoxPlanCard } from '@/components/admin/BoxPlanCard'
import { DeskSearch, DeskSelect, SidePanel, SortTh, nextSort, tableWrap, tdCls, trCls, type SortState } from '@/components/manage/desk-kit'
import { ArrowRight } from '@/components/ui/icons'
import { formatDateOnly, toDateInput } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import type { BoxPlan } from '@/lib/types/database'

export interface BoxRow {
  id: string; name: string; plan: BoxPlan; place: string; owner: string; ownerEmail: string; createdAt: string; athletes: number; coaches: number
}
const PLAN_COLOR = { free: 'neutral', pro: 'lime', enterprise: 'purple' } as const
const PLAN_NAME: Record<string, string> = { free: 'Gratis', pro: 'Pro', enterprise: 'Empresa' }
type Key = 'name' | 'plan' | 'owner' | 'athletes' | 'coaches' | 'created'
const PLAN_RANK: Record<string, number> = { enterprise: 0, pro: 1, free: 2 }

export function BoxesTable({ rows, me }: { rows: BoxRow[]; me: string }) {
  const [query, setQuery] = useState('')
  const [plan, setPlan] = useState<'all' | BoxPlan>('all')
  const [sort, setSort] = useState<SortState<Key>>({ key: 'created', dir: 'desc' })
  const [openId, setOpenId] = useState<string | null>(null)
  const close = useCallback(() => setOpenId(null), [])
  const onSort = (k: Key) => setSort(s => nextSort(s, k, k === 'athletes' || k === 'coaches' || k === 'created' ? 'desc' : 'asc'))

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const val = (r: BoxRow): string | number => sort.key === 'name' ? r.name.toLowerCase() : sort.key === 'plan' ? PLAN_RANK[r.plan] ?? 3
      : sort.key === 'owner' ? r.owner.toLowerCase() : sort.key === 'athletes' ? r.athletes : sort.key === 'coaches' ? r.coaches : r.createdAt
    const dir = sort.dir === 'asc' ? 1 : -1
    return rows
      .filter(r => plan === 'all' || r.plan === plan)
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.owner.toLowerCase().includes(q) || r.place.toLowerCase().includes(q))
      .sort((a, b) => {
        const x = val(a), y = val(b)
        return (typeof x === 'string' ? x.localeCompare(y as string, 'es') : x - (y as number)) * dir
      })
  }, [rows, query, plan, sort])
  const open = rows.find(r => r.id === openId) ?? null
  const since = (iso: string) => formatDateOnly(toDateInput(iso), { month: 'short', year: 'numeric' })

  return (
    <div className="hidden lg:flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <DeskSearch value={query} onChange={setQuery} placeholder="Buscar por box, dueño o ciudad" label="Buscar box" />
        <DeskSelect label="Plan" value={plan} onChange={setPlan} options={[['all', 'Plan: todos'], ['free', 'Gratis'], ['pro', 'Pro'], ['enterprise', 'Empresa']]} />
      </div>
      <div className="flex items-start gap-4">
        <div className={cn(tableWrap, 'flex-1 min-w-0')}>
          <table className="w-full text-sm">
            <thead>
              <tr>
                <SortTh k="name" sort={sort} onSort={onSort}>Box</SortTh>
                <SortTh k="plan" sort={sort} onSort={onSort}>Plan</SortTh>
                <SortTh k="owner" sort={sort} onSort={onSort}>Dueño</SortTh>
                <SortTh k="athletes" sort={sort} onSort={onSort} className="text-right">Atletas</SortTh>
                <SortTh k="coaches" sort={sort} onSort={onSort} className="text-right">Coaches</SortTh>
                <SortTh k="created" sort={sort} onSort={onSort}>Desde</SortTh>
              </tr>
            </thead>
            <tbody>
              {shown.map(r => {
                const on = r.id === openId
                return (
                  <tr key={r.id} className={trCls(on)} onClick={() => setOpenId(on ? null : r.id)}>
                    <td className={tdCls}>
                      <button type="button" aria-expanded={on} onClick={e => { e.stopPropagation(); setOpenId(on ? null : r.id) }} className="text-left min-w-0">
                        <span className="block font-semibold truncate max-w-[260px]">{r.name}</span>
                        <span className="block text-xs text-mu truncate max-w-[260px]">{r.place || '—'}</span>
                      </button>
                    </td>
                    <td className={tdCls}><Badge color={PLAN_COLOR[r.plan] ?? 'neutral'}>{PLAN_NAME[r.plan] ?? r.plan}</Badge></td>
                    <td className={cn(tdCls, 'text-mu truncate max-w-[200px]')}>{r.owner}</td>
                    <td className={cn(tdCls, 'text-right tabular-nums font-semibold')}>{r.athletes}</td>
                    <td className={cn(tdCls, 'text-right tabular-nums text-mu')}>{r.coaches}</td>
                    <td className={cn(tdCls, 'text-mu whitespace-nowrap')}>{since(r.createdAt)}</td>
                  </tr>
                )
              })}
              {shown.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-mu">{rows.length ? 'Ningún box coincide.' : 'Aún no hay boxes.'}</td></tr>}
            </tbody>
          </table>
        </div>
        {open && (
          <SidePanel key={open.id} title={open.name} eyebrow={open.place || 'Box'} onClose={close}>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-p2 p-3.5"><div className="font-display text-2xl tabular-nums leading-none">{open.athletes}</div><div className="text-xs text-mu mt-1.5">Atletas</div></div>
              <div className="rounded-2xl bg-p2 p-3.5"><div className="font-display text-2xl tabular-nums leading-none">{open.coaches}</div><div className="text-xs text-mu mt-1.5">Coaches y admins</div></div>
            </div>
            <dl className="grid grid-cols-1 gap-2 text-sm">
              <div><dt className="text-xs font-semibold text-mu">Dueño</dt><dd className="break-words">{open.owner}{open.ownerEmail ? <span className="text-mu"> · {open.ownerEmail}</span> : null}</dd></div>
              <div><dt className="text-xs font-semibold text-mu">En APEX desde</dt><dd>{formatDateOnly(toDateInput(open.createdAt), { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
            </dl>
            <div className="[&>div]:bg-p2 [&>div]:p-4"><BoxPlanCard boxId={open.id} boxName={open.name} plan={open.plan} me={me} /></div>
            <Link href={`/admin/boxes/${open.id}`} className="h-11 rounded-full ring-1 ring-inset ring-t/25 text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-p2">
              Ver personas del box <ArrowRight size={15} aria-hidden />
            </Link>
          </SidePanel>
        )}
      </div>
    </div>
  )
}
