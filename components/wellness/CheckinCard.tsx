'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import { isMissingColumn, isMissingTable } from '@/lib/utils/errors'
import { cn } from '@/lib/utils/cn'

const SKIP_KEY = 'apex.checkinSkip'
const OFF_KEY = 'apex.checkinOff'

type Opt = [number, string]
const SLEEP: Opt[] = [[1, 'Mal'], [2, 'Normal'], [3, 'Bien']]
const ENERGY: Opt[] = [[1, 'Baja'], [2, 'Normal'], [3, 'Alta']]
const SORE: Opt[] = [[1, 'Nada'], [2, 'Algo'], [3, 'Mucho']]

/** "¿Cómo llegas hoy?": quick optional check-in, shown until answered, skipped for the day or switched off. */
export function CheckinCard({ userId, today }: { userId: string; today: string }) {
  const [supabase] = useState(() => createClient())
  const { fire } = useToast()
  const [ready, setReady] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [sleep, setSleep] = useState<number | null>(null)
  const [energy, setEnergy] = useState<number | null>(null)
  const [sore, setSore] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState<null | { tired: boolean }>(null)

  useEffect(() => {
    try {
      if (localStorage.getItem(SKIP_KEY) === today || localStorage.getItem(OFF_KEY) === userId) setHidden(true)
    } catch {}
    setReady(true)
  }, [today, userId])

  useEffect(() => {
    if (!done || done.tired) return
    const t = setTimeout(() => setHidden(true), 2500)
    return () => clearTimeout(t)
  }, [done])

  if (!ready || hidden) return null

  async function save() {
    if (!sleep || !energy) return
    setSaving(true)
    const { error } = await supabase.from('daily_checkins')
      .upsert({ user_id: userId, day: today, sleep, energy, soreness: sore }, { onConflict: 'user_id,day' })
    setSaving(false)
    if (error) {
      if (isMissingTable(error)) { setHidden(true); return }
      fire('No se pudo guardar. Inténtalo de nuevo.', 'error'); return
    }
    setDone({ tired: sleep === 1 || energy === 1 })
  }
  function skip() {
    try { localStorage.setItem(SKIP_KEY, today) } catch {}
    setHidden(true)
  }
  async function never() {
    try { localStorage.setItem(OFF_KEY, userId) } catch {}
    setHidden(true)
    const { error } = await supabase.from('profiles').update({ checkin_enabled: false }).eq('id', userId)
    if (error && !isMissingColumn(error)) fire('No se pudo guardar. Inténtalo de nuevo.', 'error')
    else fire('Listo. Puedes volver a activarlo en Ajustes, Entrenamiento.', 'info')
  }

  if (done) {
    return (
      <div className="rounded-2xl bg-p p-4" role="status">
        <div className="text-[16px] font-medium">{done.tired ? 'Llegas cansado: te conviene escalar hoy.' : 'Anotado. ¡Buen entreno!'}</div>
        {done.tired && <button type="button" onClick={() => setHidden(true)} className="mt-2 h-10 px-4 rounded-full bg-p2 text-sm font-medium">Entendido</button>}
      </div>
    )
  }

  const row = (label: string, opts: Opt[], value: number | null, set: (v: number | null) => void, optional?: boolean) => (
    <div>
      <div className="text-sm text-mu mb-1.5">{label}{optional ? ' (opcional)' : ''}</div>
      <div className="grid grid-cols-3 gap-2">
        {opts.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => set(value === v && optional ? null : v)}
            className={cn('h-12 rounded-xl text-[15px] font-medium transition-colors', value === v ? 'bg-t text-bg' : 'bg-p2 text-t')}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <section className="rounded-2xl bg-p p-4 flex flex-col gap-3" aria-label="¿Cómo llegas hoy?">
      <h2 className="text-[19px] font-semibold tracking-tight">¿Cómo llegas hoy?</h2>
      {row('Sueño', SLEEP, sleep, setSleep)}
      {row('Energía', ENERGY, energy, setEnergy)}
      {row('Dolor muscular', SORE, sore, setSore, true)}
      <div className="flex items-center gap-2 mt-1">
        <button type="button" onClick={save} disabled={!sleep || !energy || saving}
          className="flex-1 h-11 rounded-full bg-t text-bg font-semibold text-sm disabled:opacity-40">Guardar</button>
        <button type="button" onClick={skip} className="h-11 px-4 rounded-full bg-p2 text-sm font-medium">Hoy no</button>
      </div>
      <button type="button" onClick={never} className="w-full min-h-[44px] rounded-full bg-p2 text-sm font-medium text-t">No volver a preguntar</button>
      <p className="text-xs text-mu text-center -mt-1">Es opcional. Puedes volver a activarlo en Ajustes, Entrenamiento.</p>
    </section>
  )
}
