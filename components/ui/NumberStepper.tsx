'use client'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils/cn'

/**
 * Number field with big − / + buttons. Hold a button to keep stepping.
 * The input stays editable; the value never goes below 0.
 */
export function NumberStepper({ value, onChange, step, label, id, inputClassName, autoFocus, decimal, compact, placeholder, required }: {
  value: string; onChange: (v: string) => void; step: number; label: string; id?: string
  inputClassName: string; autoFocus?: boolean; decimal?: boolean; compact?: boolean; placeholder?: string; required?: boolean
}) {
  const valueRef = useRef(value)
  valueRef.current = value
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null)

  function bump(dir: 1 | -1) {
    const cur = parseFloat(valueRef.current.replace(',', '.')) || 0
    const next = String(Math.max(0, Math.round((cur + dir * step) * 100) / 100))
    valueRef.current = next
    onChangeRef.current(next)
  }
  function stop() {
    if (timer.current) clearTimeout(timer.current)
    if (repeat.current) clearInterval(repeat.current)
    timer.current = null; repeat.current = null
  }
  function start(dir: 1 | -1) {
    stop()
    bump(dir)
    timer.current = setTimeout(() => { repeat.current = setInterval(() => bump(dir), 110) }, 400)
  }
  useEffect(() => stop, [])

  const btn = (dir: 1 | -1) => (
    <button type="button" aria-label={`${dir === 1 ? 'Subir' : 'Bajar'} ${label}`}
      onPointerDown={e => { e.preventDefault(); start(dir) }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onContextMenu={e => e.preventDefault()}
      onClick={e => { if (e.detail === 0) bump(dir) }}
      className={cn('shrink-0 grid place-items-center bg-p3 text-t text-2xl font-bold select-none touch-manipulation hover:bg-p2',
        compact ? 'flex-1 min-h-11 rounded-xl' : 'size-14 rounded-full')}>
      {dir === 1 ? '+' : '−'}
    </button>
  )

  const input = (
    <input id={id} aria-label={label} inputMode={decimal ? 'decimal' : 'numeric'} value={value} placeholder={placeholder ?? '0'}
      required={required} autoFocus={autoFocus}
      onChange={e => onChange(decimal ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value.replace(/\D/g, ''))}
      className={cn(inputClassName, 'min-w-0')} />
  )

  if (compact) {
    return (
      <div className="flex flex-col gap-2 min-w-0 flex-1">
        {input}
        <div className="flex gap-2">{btn(-1)}{btn(1)}</div>
      </div>
    )
  }
  return <div className="flex items-center gap-3">{btn(-1)}{input}{btn(1)}</div>
}
