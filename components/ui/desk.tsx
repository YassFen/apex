'use client'
/**
 * Desktop (PC, ≥1024 px, Tailwind `lg:`) building blocks — docs/desktop-reference.md.
 * Phones never change: everything here is either desktop-only by default or only adds `lg:` rules.
 *
 * API (keep it small; other screens import it):
 *
 *   <PageHeader title subtitle? eyebrow? actions? always? className? />
 *       Big title left (+ grey line), actions right. Hidden below lg unless `always`.
 *   <HeaderButton href? | onClick?  icon?  variant?="primary"|"secondary"|"accent"  label? >text</HeaderButton>
 *       Pill used in header rows. primary = white pill (main action), secondary = bg-p, accent = bg-ac.
 *
 *   <KpiStrip items={Kpi[]} desktopOnly? className? />
 *       4–6 figures glued in one rounded block. Kpi = { label, value, unit?, href?, hint?, tone? }.
 *       2 columns on phones (or hidden with desktopOnly), one row on lg.
 *
 *   <MiniGadget icon? iconTone? title value unit? chart? foot? delta? href? className? />
 *       Small card: round icon + title, big number with a mini chart on the right, footer + "+5 %" pill.
 *       delta = { label: string; good?: boolean }. Hover lifts 2 px and shows an arrow when it has href.
 *   <MiniBars values tone? />      tiny bar chart for MiniGadget.chart (values oldest → newest)
 *   <MiniRing value tone? size? /> tiny ring (0–100) for MiniGadget.chart
 *
 *   <Board className?>…<BoardItem span?="S"|"M"|"L"|"XL"|"F">…</BoardItem></Board>
 *       One column on phones, 12 columns on lg (S=3, M=4, L=6, XL=8, F=Completo=12 at xl;
 *       S/M widen a little at lg so cards never get too thin). SPANS / SPAN_LABEL / spanClass() for pickers.
 *
 *   <SidePanel open onClose title subtitle? footer? width?="md"|"lg" >…</SidePanel>
 *       Right-side drawer for details (full screen on phones). Escape / backdrop closes.
 *
 *   <FilterBar>…</FilterBar>  +  <SearchField value onChange placeholder? />
 *       One row of filters above a table: wide search + selects + buttons.
 *   <DataTable rows columns rowKey onRowClick? selectedKey? empty? className? />
 *       Column<T> = { key, header, cell(row), className?, align?: 'left'|'right'|'center', sortValue?(row) }.
 *       Clicking a header with sortValue sorts; clicking a row calls onRowClick (pair it with SidePanel).
 */
import { useEffect, useId, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, CaretDown, CaretUp, MagnifyingGlass, X } from '@/components/ui/icons'
import { cn } from '@/lib/utils/cn'

/* ── Page header ──────────────────────────────────────────────────────────── */

export function PageHeader({ title, subtitle, eyebrow, actions, always = false, className }: {
  title: React.ReactNode; subtitle?: React.ReactNode; eyebrow?: React.ReactNode; actions?: React.ReactNode; always?: boolean; className?: string
}) {
  return (
    <div className={cn(always ? 'flex' : 'hidden lg:flex', 'flex-wrap items-end justify-between gap-x-6 gap-y-3', className)}>
      <div className="min-w-0">
        {eyebrow && <div className="text-[13px] text-mu font-medium mb-1 first-letter:uppercase">{eyebrow}</div>}
        <h1 className="font-wide text-[30px] xl:text-[34px] leading-none">{title}</h1>
        {subtitle && <p className="text-mu text-sm mt-2 first-letter:uppercase">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const BTN = {
  primary: 'bg-t text-bg hover:bg-t/90',
  secondary: 'bg-p text-t hover:bg-p2',
  accent: 'bg-ac text-onac hover:bg-ac/90',
} as const

export function HeaderButton({ href, onClick, icon, variant = 'secondary', label, children, className }: {
  href?: string; onClick?: () => void; icon?: React.ReactNode; variant?: keyof typeof BTN; label?: string; children: React.ReactNode; className?: string
}) {
  const cls = cn('h-10 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition active:scale-95', BTN[variant], className)
  if (href) return <Link href={href} aria-label={label} className={cls}>{icon}{children}</Link>
  return <button type="button" onClick={onClick} aria-label={label} className={cls}>{icon}{children}</button>
}

/* ── KPI strip ────────────────────────────────────────────────────────────── */

export interface Kpi { label: string; value: React.ReactNode; unit?: string; href?: string; hint?: string; tone?: string }

const KPI_COLS: Record<number, string> = { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' }

export function KpiStrip({ items, desktopOnly = false, className }: { items: Kpi[]; desktopOnly?: boolean; className?: string }) {
  return (
    <div className={cn(desktopOnly ? 'hidden lg:grid' : 'grid', 'grid-cols-2 gap-1 rounded-[22px] overflow-hidden', KPI_COLS[Math.min(6, Math.max(1, items.length))], className)}>
      {items.map(k => {
        const body = (
          <>
            <div className="flex items-baseline gap-1 min-w-0">
              <span className={cn('text-[30px] xl:text-[34px] leading-none tabular-nums tracking-tight truncate', k.tone)}>{k.value}</span>
              {k.unit && <span className="text-sm text-mu">{k.unit}</span>}
            </div>
            <div className="text-[13px] text-mu mt-2 leading-tight truncate">{k.label}</div>
            {k.hint && <div className="text-[11px] text-fa mt-0.5 leading-tight truncate">{k.hint}</div>}
          </>
        )
        const cls = 'bg-p px-4 py-4 xl:px-5 min-w-0 rounded-[6px]'
        return k.href
          ? <Link key={k.label} href={k.href} className={cn(cls, 'hover:bg-p2 transition-colors')}>{body}</Link>
          : <div key={k.label} className={cls}>{body}</div>
      })}
    </div>
  )
}

/* ── Mini gadget ──────────────────────────────────────────────────────────── */

export function MiniGadget({ icon, iconTone = 'bg-p2 text-t', title, value, unit, chart, foot, delta, href, className }: {
  icon?: React.ReactNode; iconTone?: string; title: string; value: React.ReactNode; unit?: string; chart?: React.ReactNode
  foot?: React.ReactNode; delta?: { label: string; good?: boolean }; href?: string; className?: string
}) {
  const body = (
    <>
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && <span className={cn('size-8 rounded-full grid place-items-center flex-shrink-0', iconTone)}>{icon}</span>}
        <span className="text-[14px] font-medium truncate flex-1">{title}</span>
        {href && <ArrowUpRight size={16} className="text-mu opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" aria-hidden />}
      </div>
      <div className="flex items-end justify-between gap-3 mt-4 min-w-0">
        <div className="flex items-baseline gap-1 min-w-0">
          <span className="text-[36px] xl:text-[40px] leading-none tabular-nums tracking-tight truncate">{value}</span>
          {unit && <span className="text-sm text-mu">{unit}</span>}
        </div>
        {chart && <div className="flex-shrink-0 w-[44%] max-w-[120px]">{chart}</div>}
      </div>
      {(foot || delta) && (
        <div className="flex items-center justify-between gap-2 mt-3 text-[12px] text-mu min-w-0">
          <span className="truncate">{foot}</span>
          {delta && <span className={cn('px-2 py-0.5 rounded-full font-semibold tabular-nums flex-shrink-0', delta.good === false ? 'bg-rd/15 text-rd' : delta.good ? 'bg-gr/15 text-gr' : 'bg-p2 text-mu')}>{delta.label}</span>}
        </div>
      )}
    </>
  )
  const cls = cn('group block rounded-[22px] bg-p p-4 xl:p-5 min-w-0', className)
  return href ? <Link href={href} className={cn(cls, 'tap-card')}>{body}</Link> : <div className={cls}>{body}</div>
}

export function MiniBars({ values, tone = 'bg-ac' }: { values: number[]; tone?: string }) {
  const max = Math.max(1, ...values)
  return (
    <div className="flex items-end gap-[3px] h-10" aria-hidden>
      {values.map((v, i) => (
        <span key={i} className={cn('flex-1 rounded-[3px]', v > 0 ? tone : 'bg-p3')} style={{ height: `${Math.max(8, (v / max) * 100)}%`, opacity: v > 0 ? 0.45 + 0.55 * ((i + 1) / values.length) : 1 }} />
      ))}
    </div>
  )
}

export function MiniRing({ value, tone = 'text-ac', size = 44 }: { value: number; tone?: string; size?: number }) {
  const r = 16, C = 2 * Math.PI * r, p = Math.max(0, Math.min(100, value)) / 100
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className={cn('ml-auto -rotate-90', tone)} aria-hidden>
      <circle cx="20" cy="20" r={r} fill="none" strokeWidth="5" className="stroke-t/10" />
      <circle cx="20" cy="20" r={r} fill="none" strokeWidth="5" strokeLinecap="round" stroke="currentColor" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0.03, p))} />
    </svg>
  )
}

/* ── 12-column board ──────────────────────────────────────────────────────── */

export type Span = 'S' | 'M' | 'L' | 'XL' | 'F'
export const SPANS: Span[] = ['S', 'M', 'L', 'XL', 'F']
export const SPAN_LABEL: Record<Span, string> = { S: 'S', M: 'M', L: 'L', XL: 'XL', F: 'Completo' }
/** Columns out of 12 at xl. */
export const SPAN_COLS: Record<Span, number> = { S: 3, M: 4, L: 6, XL: 8, F: 12 }
const SPAN_CLASS: Record<Span, string> = {
  S: 'lg:col-span-4 xl:col-span-3',
  M: 'lg:col-span-6 xl:col-span-4',
  L: 'lg:col-span-6',
  XL: 'lg:col-span-12 xl:col-span-8',
  F: 'lg:col-span-12',
}
export const spanClass = (s: Span | undefined) => SPAN_CLASS[s ?? 'M']
export const isSpan = (v: unknown): v is Span => typeof v === 'string' && (SPANS as string[]).includes(v)

export function Board({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:gap-3.5 lg:grid-flow-row-dense', className)}>{children}</div>
}

export function BoardItem({ span = 'M', children, className }: { span?: Span; children: React.ReactNode; className?: string }) {
  return <div className={cn('min-w-0', spanClass(span), className)}>{children}</div>
}

/* ── Side panel (detail drawer) ───────────────────────────────────────────── */

export function SidePanel({ open, onClose, title, subtitle, footer, width = 'md', children }: {
  open: boolean; onClose: () => void; title: React.ReactNode; subtitle?: React.ReactNode; footer?: React.ReactNode; width?: 'md' | 'lg'; children: React.ReactNode
}) {
  const id = useId()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!mounted) return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="sp" className="fixed inset-0 z-[60] flex justify-end bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={e => e.target === e.currentTarget && onClose()}>
          <motion.aside role="dialog" aria-modal="true" aria-labelledby={id}
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            className={cn('glass-sheet h-full w-full bg-p shadow-e3 flex flex-col', width === 'lg' ? 'sm:w-[560px]' : 'sm:w-[440px]')}>
            <div className="flex items-start gap-3 px-5 lg:px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4">
              <div className="min-w-0 flex-1">
                <h2 id={id} className="text-[22px] font-semibold leading-tight tracking-tight break-words">{title}</h2>
                {subtitle && <p className="text-mu text-sm mt-1">{subtitle}</p>}
              </div>
              <button type="button" onClick={onClose} aria-label="Cerrar" className="size-9 rounded-full grid place-items-center ring-1 ring-t/20 hover:bg-p2 flex-shrink-0"><X size={16} weight="bold" /></button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 lg:px-6 pb-6">{children}</div>
            {footer && <div className="px-5 lg:px-6 py-4 border-t border-[var(--ln)] pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/* ── Filters + table ──────────────────────────────────────────────────────── */

export function FilterBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2', className)}>{children}</div>
}

export function SearchField({ value, onChange, placeholder = 'Buscar', className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <label className={cn('relative flex-1 min-w-[220px]', className)}>
      <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mu pointer-events-none" aria-hidden />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="w-full h-10 pl-10 pr-4 rounded-full bg-p text-sm outline-none focus:bg-p2 placeholder:text-fa" />
    </label>
  )
}

export interface Column<T> {
  key: string
  header: React.ReactNode
  cell: (row: T) => React.ReactNode
  className?: string
  align?: 'left' | 'right' | 'center'
  sortValue?: (row: T) => string | number
}

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const

export function DataTable<T>({ rows, columns, rowKey, onRowClick, selectedKey, empty = 'Sin resultados.', className }: {
  rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; onRowClick?: (row: T) => void; selectedKey?: string | null
  empty?: React.ReactNode; className?: string
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const sorted = useMemo(() => {
    const col = sort && columns.find(c => c.key === sort.key)
    if (!col?.sortValue || !sort) return rows
    const f = col.sortValue
    return [...rows].sort((a, b) => {
      const x = f(a), y = f(b)
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es')) * sort.dir
    })
  }, [rows, columns, sort])

  return (
    <div className={cn('rounded-[22px] bg-p overflow-hidden', className)}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--ln)]">
              {columns.map(c => {
                const on = sort?.key === c.key
                return (
                  <th key={c.key} scope="col" aria-sort={on ? (sort?.dir === 1 ? 'ascending' : 'descending') : undefined}
                    className={cn('px-4 h-11 font-medium text-mu text-[12px] whitespace-nowrap', ALIGN[c.align ?? 'left'], c.className)}>
                    {c.sortValue ? (
                      <button type="button" onClick={() => setSort(s => s?.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 })}
                        className="inline-flex items-center gap-1 hover:text-t">
                        {c.header}{on && (sort?.dir === 1 ? <CaretUp size={11} weight="bold" /> : <CaretDown size={11} weight="bold" />)}
                      </button>
                    ) : c.header}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map(r => {
              const k = rowKey(r)
              return (
                <tr key={k} onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={onRowClick ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(r) } } : undefined}
                  tabIndex={onRowClick ? 0 : undefined} aria-selected={selectedKey ? selectedKey === k : undefined}
                  className={cn('border-b border-[var(--ln)] last:border-0 transition-colors', onRowClick && 'cursor-pointer hover:bg-p2 focus-visible:bg-p2 outline-none', selectedKey === k && 'bg-p2')}>
                  {columns.map(c => <td key={c.key} className={cn('px-4 py-3 align-middle', ALIGN[c.align ?? 'left'], c.className)}>{c.cell(r)}</td>)}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <div className="px-4 py-10 text-center text-mu text-sm">{empty}</div>}
    </div>
  )
}
