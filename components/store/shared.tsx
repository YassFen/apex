'use client'
import Link from 'next/link'
import { rememberBox } from '@/components/manage/ui'
import { formatDateOnly } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import type { BoxLite } from '@/components/store/data'

/** Chips to switch box when the person belongs to several. */
export function BoxSwitch({ boxes, current, base }: { boxes: BoxLite[]; current: string; base: string }) {
  if (boxes.length < 2) return null
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" role="tablist" aria-label="Box">
      {boxes.map(b => (
        <Link key={b.id} href={`${base}?box=${b.id}`} onClick={() => rememberBox(b.id)} role="tab" aria-selected={b.id === current}
          className={cn('flex-shrink-0 h-9 px-3.5 rounded-full text-xs font-semibold grid place-items-center max-w-[70vw] truncate', b.id === current ? 'bg-ac text-onac' : 'bg-p text-mu')}>
          {b.name}
        </Link>
      ))}
    </div>
  )
}

/** "12 de enero" (adds the year when it isn't this year). */
export function fmtDay(ymd: string | null | undefined, today?: string): string {
  if (!ymd) return ''
  const sameYear = !today || ymd.slice(0, 4) === today.slice(0, 4)
  return formatDateOnly(ymd, sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Progress bar of a class pack. */
export function ClassesBar({ used, total, onAccent = false }: { used: number; total: number; onAccent?: boolean }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0
  return (
    <div className={cn('h-2.5 rounded-full overflow-hidden', onAccent ? 'bg-onac/20' : 'bg-t/[.08]')} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={used} aria-label="Clases usadas">
      <div className={cn('h-full rounded-full transition-[width] duration-700', onAccent ? 'bg-onac' : 'bg-ac')} style={{ width: `${pct}%` }} />
    </div>
  )
}
