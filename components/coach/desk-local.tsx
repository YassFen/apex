'use client'
// Small desktop (lg: ≥1024px) pieces for the coach, classes, announcements and analytics screens
// (docs/desktop-reference.md). Everything here only shows on PC; phone layouts don't use it.
import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { X, MagnifyingGlass } from '@/components/ui/icons'
import { cn } from '@/lib/utils/cn'

/** Page body on PC: full width with a margin that grows with the screen. Phone classes go before it. */
export const DESK_BODY = 'lg:max-w-none lg:mx-0 lg:px-8 xl:px-10 lg:py-6 2xl:max-w-[1600px]'

const QUERY = '(min-width: 1024px)'
function subscribe(cb: () => void) {
  const m = window.matchMedia(QUERY)
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}
/** True on PC (lg:). False on the server and on phones. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false)
}

/** Small grey line under the title, with the actions on the right. */
export function DeskHeader({ title, sub, actions, className }: { title?: string; sub?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        {title && <h2 className="font-wide text-[26px] leading-none">{title}</h2>}
        {sub && <p className="text-mu text-sm mt-1.5 first-letter:uppercase">{sub}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
    </div>
  )
}

export interface Kpi { label: string; value: React.ReactNode; tone?: string; href?: string; onClick?: () => void; active?: boolean }
/** 4–6 big numbers in one rounded block (4 px between cells). */
export function KpiStrip({ items, className }: { items: Kpi[]; className?: string }) {
  const cols = items.length >= 7 ? 'grid-cols-7' : items.length === 6 ? 'grid-cols-6' : items.length === 5 ? 'grid-cols-5' : items.length === 3 ? 'grid-cols-3' : items.length === 2 ? 'grid-cols-2' : 'grid-cols-4'
  return (
    <div className={cn('grid gap-1 rounded-[20px] overflow-hidden', cols, className)}>
      {items.map(k => {
        const body = (
          <>
            <div className={cn('text-[34px] xl:text-[38px] font-normal leading-none tabular-nums tracking-tight truncate', k.tone)}>{k.value}</div>
            <div className="text-[13px] text-mu mt-2 truncate">{k.label}</div>
          </>
        )
        const cls = cn('bg-p px-5 py-4 text-left min-w-0 transition-colors', (k.href || k.onClick) && 'hover:bg-p2', k.active && 'ring-2 ring-inset ring-ac/60')
        if (k.href) return <Link key={k.label} href={k.href} className={cls}>{body}</Link>
        if (k.onClick) return <button key={k.label} type="button" onClick={k.onClick} aria-pressed={k.active} className={cls}>{body}</button>
        return <div key={k.label} className={cls}>{body}</div>
      })}
    </div>
  )
}

/** Right-hand detail panel. Sticky under the top bar, scrolls on its own. */
export function SidePanel({ title, eyebrow, sub, onClose, children, className }: {
  title: React.ReactNode; eyebrow?: string; sub?: React.ReactNode; onClose?: () => void; children: React.ReactNode; className?: string
}) {
  return (
    <aside className={cn('bg-p rounded-[20px] sticky top-[84px] max-h-[calc(100dvh-104px)] overflow-y-auto flex flex-col', className)} aria-label={typeof title === 'string' ? title : undefined}>
      <div className="flex items-start gap-3 p-5 pb-3">
        <div className="min-w-0 flex-1">
          {eyebrow && <div className="text-xs text-mu font-semibold first-letter:uppercase">{eyebrow}</div>}
          <h3 className="text-[20px] font-semibold leading-tight tracking-tight break-words">{title}</h3>
          {sub && <div className="text-sm text-mu mt-1">{sub}</div>}
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Cerrar panel" className="size-9 -mr-1 rounded-full bg-p2 grid place-items-center text-mu hover:text-t flex-shrink-0">
            <X size={16} weight="bold" aria-hidden />
          </button>
        )}
      </div>
      <div className="px-5 pb-5 flex flex-col gap-4">{children}</div>
    </aside>
  )
}

export interface PillOption<T extends string> { key: T; label: string; count?: number }
/** Filter pills in one row (PC filter bar). */
export function FilterPills<T extends string>({ value, onChange, options, label }: { value: T; onChange: (k: T) => void; options: PillOption<T>[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1 p-1 rounded-full bg-p flex-wrap">
      {options.map(o => (
        <button key={o.key} type="button" aria-pressed={value === o.key} onClick={() => onChange(o.key)}
          className={cn('h-9 px-3.5 rounded-full text-sm font-semibold transition-colors whitespace-nowrap',
            value === o.key ? 'bg-t text-bg' : 'text-mu hover:text-t')}>
          {o.label}{o.count !== undefined ? <span className={cn('ml-1.5 tabular-nums', value === o.key ? 'opacity-70' : 'text-fa')}>{o.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

/** Wide search field of the filter row. */
export function DeskSearch({ value, onChange, placeholder, label, className }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; className?: string }) {
  return (
    <label className={cn('relative block min-w-0', className)}>
      <MagnifyingGlass size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-fa pointer-events-none" aria-hidden />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label}
        className="w-full h-11 pl-11 pr-4 rounded-full bg-p text-t text-sm outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 placeholder:text-fa" />
    </label>
  )
}

/* Tables: header row + aligned columns. */
export const tableCls = 'w-full text-sm border-collapse'
export const thCls = 'text-left text-xs font-semibold text-mu px-4 py-3 whitespace-nowrap border-b border-[var(--ln)]'
export const tdCls = 'px-4 py-3 align-middle border-b border-[var(--ln)]'
export const rowCls = 'transition-colors hover:bg-p2/60 cursor-pointer'
export const rowActiveCls = 'bg-p2'
