'use client'
// Desktop (≥1024 px) pieces of the administrator screens and the platform panel. Phones never
// see them: every screen keeps its phone tree as is (`lg:hidden`) and adds a desktop tree
// (`hidden lg:flex`) built with these. Patterns: docs/desktop-reference.md.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { X, CaretUp, CaretDown, MagnifyingGlass } from '@/components/ui/icons'
import { cn } from '@/lib/utils/cn'

/** True from 1024 px. Starts false (server render), so only use it for things that open after a tap or for chart sizes. */
export function useIsDesktop(): boolean {
  const [desk, setDesk] = useState(false)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)')
    const sync = () => setDesk(m.matches)
    sync()
    m.addEventListener('change', sync)
    return () => m.removeEventListener('change', sync)
  }, [])
  return desk
}

/** Wrapper of a desktop tree: full width with a margin that grows with the screen. */
export const deskPage = 'hidden lg:flex flex-col gap-5 px-8 xl:px-10 pt-2 pb-12 w-full 2xl:max-w-[1600px]'

/** Page header: title on the left (with a small gray line), actions on the right. */
export function DeskHeader({ eyebrow, title, sub, actions }: { eyebrow?: React.ReactNode; title: string; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-6">
      <div className="min-w-0">
        {eyebrow && <div className="text-xs font-semibold text-mu mb-1.5 truncate">{eyebrow}</div>}
        <h2 className="font-wide text-[30px] leading-none truncate">{title}</h2>
        {sub && <p className="text-sm text-mu mt-2 max-w-3xl text-pretty">{sub}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-shrink-0 flex-wrap justify-end">{actions}</div>}
    </div>
  )
}

const pill = 'inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-sm font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap'
const pillTone = { primary: 'bg-t text-bg hover:bg-t/90', secondary: 'bg-p text-t hover:bg-p2', accent: 'bg-ac text-onac hover:opacity-90' }

/** Header action: white pill for the main one, flat pill for the rest. Link when `href` is set. */
export function DeskAction({ href, onClick, tone = 'secondary', icon, children, disabled }: {
  href?: string; onClick?: () => void; tone?: keyof typeof pillTone; icon?: React.ReactNode; children: React.ReactNode; disabled?: boolean
}) {
  if (href && !disabled) return <Link href={href} className={cn(pill, pillTone[tone])}>{icon}{children}</Link>
  return <button type="button" onClick={onClick} disabled={disabled} className={cn(pill, pillTone[tone])}>{icon}{children}</button>
}

export interface Kpi { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: string; href?: string }
const KPI_COLS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5', 6: 'grid-cols-3 xl:grid-cols-6' }

/** 4–6 big figures glued in one rounded block (4 px apart). Each can be a link. */
export function KpiStrip({ items }: { items: Kpi[] }) {
  return (
    <div className={cn('grid gap-1 rounded-[20px] overflow-hidden', KPI_COLS[items.length] ?? 'grid-cols-4')}>
      {items.map(k => {
        const inner = (
          <>
            <div className={cn('font-display text-[34px] font-normal tabular-nums leading-none tracking-tight truncate', k.tone)}>{k.value}</div>
            <div className="text-xs text-mu mt-2 leading-tight">{k.label}</div>
            {k.hint && <div className="text-[11px] text-fa mt-1 leading-tight truncate">{k.hint}</div>}
          </>
        )
        return k.href
          ? <Link key={k.label} href={k.href} className="bg-p p-5 min-w-0 hover:bg-p2 transition-colors">{inner}</Link>
          : <div key={k.label} className="bg-p p-5 min-w-0">{inner}</div>
      })}
    </div>
  )
}

const SPAN = {
  3: 'col-span-6 xl:col-span-3', 4: 'col-span-6 xl:col-span-4', 5: 'col-span-5', 6: 'col-span-6', 7: 'col-span-7', 8: 'col-span-12 xl:col-span-8', 12: 'col-span-12',
} as const
export type Span = keyof typeof SPAN

/** 12-column board. */
export function Board({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-12 gap-3.5', className)}>{children}</div>
}

/** One module of the board: title, small gray line, optional action on the right. */
export function Module({ title, sub, action, span = 6, children, className }: {
  title: string; sub?: React.ReactNode; action?: React.ReactNode; span?: Span; children: React.ReactNode; className?: string
}) {
  return (
    <section className={cn('bg-p rounded-[20px] p-5 flex flex-col gap-4 min-w-0', SPAN[span], className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold tracking-tight">{title}</h3>
          {sub && <p className="text-xs text-mu mt-0.5 text-pretty">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Detail panel on the right of a table or grid. Sticks under the top bar while the page scrolls. */
export function SidePanel({ title, eyebrow, onClose, children, className }: {
  title: React.ReactNode; eyebrow?: React.ReactNode; onClose: () => void; children: React.ReactNode; className?: string
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <aside aria-label="Detalle" className={cn('w-[380px] xl:w-[420px] flex-shrink-0 sticky top-[84px] self-start max-h-[calc(100dvh-100px)] overflow-y-auto rounded-[20px] bg-p p-5 flex flex-col gap-4 animate-pop', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <div className="text-xs font-semibold text-mu mb-1">{eyebrow}</div>}
          <h3 className="font-display text-xl font-bold tracking-tight text-balance break-words">{title}</h3>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar detalle" className="size-9 -mr-1.5 -mt-1 rounded-full grid place-items-center text-mu hover:bg-p2 hover:text-t flex-shrink-0">
          <X size={18} weight="bold" />
        </button>
      </div>
      {children}
    </aside>
  )
}

/** Wide search box of a filter row. */
export function DeskSearch({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="relative block flex-1 min-w-[220px]">
      <MagnifyingGlass size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fa" aria-hidden />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label}
        className="w-full h-10 pl-10 pr-3 rounded-xl bg-p text-t text-sm outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 placeholder:text-fa" />
    </label>
  )
}

/** Compact select of a filter row. */
export function DeskSelect<T extends string>({ value, onChange, label, options }: { value: T; onChange: (v: T) => void; label: string; options: [T, string][] }) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value as T)}
      className="h-10 pl-3 pr-8 rounded-xl bg-p text-t text-sm font-medium outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 max-w-[220px]">
      {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  )
}

/** Toggle pill of a filter row ("Inactivos", "Dados de baja"…). */
export function DeskToggle({ on, onChange, children, count }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode; count?: number }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)}
      className={cn('h-10 px-3.5 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 transition-colors', on ? 'bg-t text-bg' : 'bg-p text-mu hover:text-t')}>
      {children}{count !== undefined && <span className={cn('tabular-nums text-xs', on ? 'opacity-70' : 'text-fa')}>{count}</span>}
    </button>
  )
}

export type SortDir = 'asc' | 'desc'
export interface SortState<K extends string> { key: K; dir: SortDir }

/** Click the same column again to flip the order. */
export function nextSort<K extends string>(s: SortState<K>, key: K, firstDir: SortDir = 'asc'): SortState<K> {
  return s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: firstDir }
}

/** Sortable column header. */
export function SortTh<K extends string>({ k, sort, onSort, children, className }: { k: K; sort: SortState<K>; onSort: (k: K) => void; children: React.ReactNode; className?: string }) {
  const on = sort.key === k
  return (
    <th scope="col" aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn(thCls, className)}>
      <button type="button" onClick={() => onSort(k)} className={cn('inline-flex items-center gap-1 hover:text-t', on && 'text-t')}>
        {children}
        {on ? (sort.dir === 'asc' ? <CaretUp size={11} weight="bold" /> : <CaretDown size={11} weight="bold" />) : <span className="w-[11px]" />}
      </button>
    </th>
  )
}

export const tableWrap = 'bg-p rounded-[20px] overflow-hidden'
export const thCls = 'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-fa whitespace-nowrap'
export const tdCls = 'px-4 py-3 align-middle'
/** Clickable row; `on` marks the one open in the side panel. */
export const trCls = (on?: boolean) => cn('border-t border-[var(--ln)] transition-colors cursor-pointer', on ? 'bg-p2' : 'hover:bg-p2/60')

/** Turns an existing grid of <Stat> cards into a KPI strip from lg (glued block, 4 px apart). Phones keep the separate cards. */
export const kpiGrid = 'lg:gap-1 lg:rounded-[20px] lg:overflow-hidden lg:[&>*]:rounded-none'
