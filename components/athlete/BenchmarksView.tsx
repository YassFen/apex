'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Topbar } from '@/components/layout/Topbar'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Plus, Award, Medal, Trophy, PenLine, Pencil, Trash2 } from '@/components/ui/icons'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { todayISO, toDateInput, dateInputToTimestamp } from '@/lib/utils/dates'
import type { Profile, Benchmark } from '@/lib/types/database'
import { useRouter } from 'next/navigation'
import { friendlyError } from '@/lib/utils/errors'
import { Alert } from '@/components/ui/Field'

// Canonical list — shown as cards. Extra benchmarks recorded in DB appear below.
const BENCHMARK_LIST = [
  { name: 'Fran',      icon: '🔥', desc: '21-15-9 thrusters + pull-ups · 95 lbs',                   unit: 'time' as const },
  { name: 'Annie',     icon: '🤸', desc: '50-40-30-20-10 double unders + sit-ups',                   unit: 'time' as const },
  { name: 'Murph',     icon: '🏃', desc: '1mi run · 100 pull-ups · 200 push-ups · 300 squats · 1mi', unit: 'time' as const },
  { name: 'Cindy',     icon: '⏱',  desc: '20 min AMRAP: 5 pull-ups, 10 push-ups, 15 squats',          unit: 'rounds' as const },
  { name: 'Isabel',    icon: '⚡', desc: '30 snatches for time · 135 lbs',                            unit: 'time' as const },
  { name: 'Karen',     icon: '🏐', desc: '150 wall balls for time · 20/14',                           unit: 'time' as const },
  { name: 'Helen',     icon: '🔔', desc: '3 rounds: 400m run, 21 KB swings, 12 pull-ups',             unit: 'time' as const },
  { name: 'Grace',     icon: '🥇', desc: '30 clean & jerks for time · 135 lbs',                      unit: 'time' as const },
  { name: 'Diane',     icon: '💀', desc: '21-15-9 deadlifts + handstand push-ups · 225 lbs',          unit: 'time' as const },
  { name: 'Elizabeth', icon: '🪜', desc: '21-15-9 cleans + ring dips · 135 lbs',                     unit: 'time' as const },
  { name: 'Nancy',     icon: '🏃‍♀️', desc: '5 rounds: 400m run + 15 OHS · 95 lbs',                     unit: 'time' as const },
  { name: 'Jackie',    icon: '🚣', desc: '1000m row + 50 thrusters (45 lb) + 30 pull-ups',            unit: 'time' as const },
  { name: 'Barbara',   icon: '💪', desc: '5 rounds: 20 pull-ups, 30 push-ups, 40 sit-ups, 50 squats', unit: 'time' as const },
  { name: 'Chelsea',   icon: '🏅', desc: 'EMOM 30min: 5 pull-ups, 10 push-ups, 15 squats',            unit: 'rounds' as const },
  { name: 'Eva',       icon: '🌊', desc: '5 rounds: 800m run, 30 KB swings (70 lb), 30 pull-ups',     unit: 'time' as const },
  { name: 'Kelly',     icon: '🏔', desc: '5 rounds: 400m run, 30 box jumps, 30 wall balls',            unit: 'time' as const },
  { name: 'Linda',     icon: '🔱', desc: '10-9-8-7-6-5-4-3-2-1: Deadlift, Bench, Clean',              unit: 'time' as const },
  { name: 'Mary',      icon: '🌺', desc: '20 min AMRAP: 5 HSPU, 10 pistols, 15 pull-ups',              unit: 'rounds' as const },
]

type Level = { label: string; color: 'pop' | 'gr' | 'or' | 'bl' | 'mu'; icon: string }

// Older entries were saved as bare digits ("629" = 6:29); show them as time.
function normalizeResult(result: string, unit: 'time' | 'rounds'): string {
  const r = (result ?? '').trim()
  if (unit === 'time' && /^\d{3,5}$/.test(r)) return `${r.slice(0, -2)}:${r.slice(-2)}`
  return r
}

/** What to show: rounds saved as "12+0" read better as "12". */
function showResult(result: string, unit: 'time' | 'rounds'): string {
  const r = normalizeResult(result, unit)
  return unit === 'rounds' ? r.replace(/^(\d+)\+0$/, '$1') : r
}

/**
 * Unit of a benchmark that isn't in the canonical list. Rounds results are always
 * saved with a "+" (12 -> "12+0"), so a "+" in any record means rounds; otherwise time.
 */
function inferUnit(records: { result: string }[]): 'time' | 'rounds' {
  return records.some(r => r.result.includes('+')) ? 'rounds' : 'time'
}

function resultScore(result: string, unit: 'time' | 'rounds'): number {
  const r = normalizeResult(result, unit)
  if (unit === 'time') {
    const [m, sec] = r.split(':').map(n => parseInt(n, 10) || 0)
    const total = m * 60 + sec
    return total > 0 ? -total : -Infinity // faster is better
  }
  const [rounds, reps] = r.split('+').map(n => parseInt(n, 10) || 0)
  return rounds * 1000 + reps
}

/** Best mark (not the latest one): fastest time or most rounds. */
function pickBest<T extends { result: string }>(records: T[], unit: 'time' | 'rounds'): T | undefined {
  return records.reduce<T | undefined>((acc, r) =>
    !acc || resultScore(r.result, unit) > resultScore(acc.result, unit) ? r : acc, undefined)
}

function estimateLevel(name: string, result: string, unit: 'time' | 'rounds'): Level {
  if (unit === 'time') {
    const [m, s] = normalizeResult(result, unit).split(':').map(Number)
    const secs = (m || 0) * 60 + (s || 0)
    if (name === 'Fran') {
      if (secs > 0 && secs < 180) return { label: 'Elite',         color: 'or', icon: '🔥' }
      if (secs < 360)              return { label: 'Avanzado',      color: 'gr', icon: '🟢' }
      if (secs < 600)              return { label: 'Intermedio',    color: 'bl', icon: '🟡' }
    }
    if (name === 'Grace' || name === 'Isabel') {
      if (secs < 180) return { label: 'Elite',      color: 'or', icon: '🔥' }
      if (secs < 360) return { label: 'Avanzado',   color: 'gr', icon: '🟢' }
      return                { label: 'Intermedio', color: 'bl', icon: '🟡' }
    }
    if (name === 'Murph') {
      if (secs < 2400) return { label: 'Elite',      color: 'or', icon: '🔥' }
      if (secs < 3600) return { label: 'Avanzado',   color: 'gr', icon: '🟢' }
      return                 { label: 'Intermedio', color: 'bl', icon: '🟡' }
    }
  }
  return { label: 'Registrado', color: 'gr', icon: '✅' }
}

const LEVEL_CLS: Record<Level['color'], string> = {
  or:  'bg-or/10 text-or',
  gr:  'bg-gr/10 text-gr',
  bl:  'bg-bl/10 text-bl',
  pop: 'bg-ac/10 text-ac',
  mu:  'bg-mu/10 text-mu',
}

export function BenchmarksView({ profile, benchmarks }: { profile: Profile; benchmarks: Benchmark[] }) {
  const [modalBm, setModalBm] = useState<typeof BENCHMARK_LIST[0] | null>(null)
  const [customMode, setCustomMode]   = useState(false)
  const [customName, setCustomName]   = useState('')
  const [customUnit, setCustomUnit]   = useState<'time' | 'rounds'>('time')
  const [result, setResult]   = useState('')
  const [notes, setNotes]     = useState('')
  const [date, setDate]       = useState(todayISO())
  const [editing, setEditing] = useState<Benchmark | null>(null)
  const [editUnit, setEditUnit] = useState<'time' | 'rounds'>('time')
  const [historyName, setHistoryName] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Benchmark | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [saving, setSaving]   = useState(false)
  const [saveErr, setSaveErr] = useState('')
  const router = useRouter()

  function fmtTimeInput(raw: string): string {
    const digits = raw.replace(/\D/g, '').slice(0, 5)
    if (digits.length === 0) return ''
    if (digits.length <= 2) return digits
    return `${digits.slice(0, -2)}:${digits.slice(-2)}`
  }

  function openCustom() {
    setCustomMode(true); setModalBm(null)
    setCustomName(''); setCustomUnit('time')
    setResult(''); setNotes(''); setDate(todayISO()); setEditing(null)
  }

  function openNew(bm: typeof BENCHMARK_LIST[0]) {
    setModalBm(bm); setCustomMode(false); setEditing(null)
    setResult(''); setNotes(''); setDate(todayISO()); setSaveErr('')
  }

  function openEdit(b: Benchmark, unit: 'time' | 'rounds') {
    setHistoryName(null); setModalBm(null); setCustomMode(false); setSaveErr('')
    setEditing(b); setEditUnit(unit)
    setResult(showResult(b.result, unit)); setNotes(b.notes ?? '')
    setDate(toDateInput(b.recorded_at))
  }

  function closeModal() {
    setModalBm(null); setCustomMode(false); setSaveErr(''); setEditing(null)
    setResult(''); setNotes(''); setCustomName(''); setDate(todayISO())
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    const supabase = createClient()
    const { error } = await supabase.from('benchmarks').delete().eq('id', deleteTarget.id)
    setDeleting(false)
    setDeleteTarget(null)
    if (error) { setHistoryName(null); setSaveErr(friendlyError(error.message)); return }
    router.refresh()
  }

  async function saveBenchmark(e: React.FormEvent) {
    e.preventDefault()
    const name  = editing ? editing.name : customMode ? customName.trim() : modalBm?.name
    const unit  = editing ? editUnit : customMode ? customUnit : (modalBm?.unit ?? 'time')
    if (!name || !result) return
    let clean = normalizeResult(result, unit)
    if (unit === 'time') {
      if (!/^\d+:\d{2}$/.test(clean)) { setSaveErr('Escribe el tiempo como minutos y segundos, por ejemplo 6:29.'); return }
      if (parseInt(clean.split(':')[1], 10) > 59) { setSaveErr('Los segundos van de 0 a 59.'); return }
      if (clean.split(':').every(n => parseInt(n, 10) === 0)) { setSaveErr('Ingresa tu tiempo.'); return }
    }
    if (unit === 'rounds') {
      if (!/^\d+(\+\d+)?$/.test(clean)) { setSaveErr('Escribe rondas o rondas+reps, por ejemplo 12+5.'); return }
      if (!clean.includes('+')) clean = `${clean}+0` // always keep the "+" so the result is recognised as rounds
    }
    if (!date) { setSaveErr('Elige la fecha.'); return }
    setSaving(true)
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSaving(false); setSaveErr('Tu sesión expiró. Vuelve a iniciar sesión.'); return }
    const level = estimateLevel(name, clean, unit)
    const row = { result: clean, notes: notes || null, level: level.label, recorded_at: dateInputToTimestamp(date) }
    const { error } = editing
      ? await supabase.from('benchmarks').update(row).eq('id', editing.id).eq('user_id', user.id)
      : await supabase.from('benchmarks').insert({ user_id: user.id, name, ...row })
    setSaving(false)
    if (error) { setSaveErr(friendlyError(error.message)); return }
    closeModal()
    router.refresh()
  }

  const bmByName: Record<string, Benchmark[]> = {}
  benchmarks.forEach(b => { (bmByName[b.name] = bmByName[b.name] ?? []).push(b) })

  // Benchmarks recorded in DB that aren't in the canonical list
  const knownNames = new Set(BENCHMARK_LIST.map(b => b.name))
  const extraNames = Array.from(new Set(benchmarks.map(b => b.name))).filter(n => !knownNames.has(n))

  const filledCount = BENCHMARK_LIST.filter(b => bmByName[b.name]?.length).length + extraNames.length

  // Active modal unit (custom or canonical)
  const activeUnit = editing ? editUnit : customMode ? customUnit : (modalBm?.unit ?? 'time')
  const modalOpen  = customMode || !!modalBm || !!editing

  return (
    <>
      <Topbar title="Benchmarks" profile={profile} />

      <div className="p-4 lg:p-6 lg:px-8 xl:px-10 w-full 2xl:max-w-[1600px] mx-auto">
        {/* Header stats */}
        <div className="grid grid-cols-3 gap-2.5 mb-5 lg:gap-4 lg:mb-6">
          {[
            { icon: Trophy, tone: 'bg-ac/15 text-ac', value: filledCount, label: 'Logrados', num: 'text-ac' },
            { icon: Award, tone: 'bg-bl/15 text-bl', value: BENCHMARK_LIST.length - filledCount, label: 'Pendientes', num: '' },
            { icon: Medal, tone: 'bg-or/15 text-or', value: BENCHMARK_LIST.length + extraNames.length, label: 'Total', num: 'text-or' },
          ].map(st => (
            <div key={st.label} className="rounded-[20px] bg-p p-3.5 flex flex-col gap-2 min-w-0">
              <span className={`size-9 rounded-xl grid place-items-center ${st.tone}`}><st.icon size={18} weight="duotone" /></span>
              <div className={`font-display text-3xl font-bold leading-none tracking-tight tabular-nums ${st.num}`}>{st.value}</div>
              <div className="text-[12px] text-mu font-medium leading-none whitespace-nowrap">{st.label}</div>
            </div>
          ))}
        </div>

        {/* Benchmark cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 lg:gap-4">
          {/* Agregar benchmark custom */}
          <button
            onClick={openCustom}
            className="relative overflow-hidden text-left p-5 rounded-2xl border border-dashed border-ac/30 bg-ac/5 hover:bg-ac/10 transition group"
          >
            <div className="font-display text-lg font-bold text-ac tracking-tight">Benchmark personalizado</div>
            <div className="text-mu text-[11px] mt-1 leading-snug">Registra cualquier WOD, Hero WOD o benchmark de tu box</div>
            <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-ac text-onac text-[11px] font-bold">
              <PenLine size={12} strokeWidth={2.5} />
              Ingresar nombre y resultado
            </div>
          </button>

          {BENCHMARK_LIST.map(bm => {
            const records = bmByName[bm.name] ?? []
            const best    = pickBest(records, bm.unit)
            const level   = best ? estimateLevel(bm.name, best.result, bm.unit) : null

            if (!best) {
              return (
                <button
                  key={bm.name}
                  onClick={() => openNew(bm)}
                  className="relative overflow-hidden text-left p-5 rounded-2xl border border-dashed border-[var(--ln2)] bg-transparent hover:bg-ac/5 hover:border-ac/30 transition group"
                >
                  <div className="font-display text-lg font-bold tracking-tight">{bm.name}</div>
                  <div className="text-mu text-[11px] mt-1 leading-snug">{bm.desc}</div>
                  <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-ac/10 text-ac text-[11px] font-bold border border-ac/20 group-hover:bg-ac group-hover:text-onac transition">
                    <Plus size={12} strokeWidth={2.5} />
                    Registrar {bm.unit === 'time' ? 'tiempo' : 'rondas'}
                  </div>
                </button>
              )
            }

            return (
              <div key={bm.name}
                   className="relative overflow-hidden p-5 rounded-2xl bg-p hover:border-[var(--ln2)] transition">
                <div className="flex items-start justify-between mb-2">
                  <div className="font-display text-lg font-bold tracking-tight">{bm.name}</div>
                </div>

                <div className="font-display font-bold leading-none text-ac my-2 tabular-nums tracking-tight"
                     style={{ fontSize: 'clamp(48px, 9vw, 64px)' }}>
                  {showResult(best.result, bm.unit)}
                </div>
                <div className="text-mu text-[12px] leading-snug">{bm.desc}</div>

                <div className="mt-3 pt-3 border-t border-[var(--ln)] flex items-center justify-between">
                  {level && (
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${LEVEL_CLS[level.color]}`}>
                                            {level.label}
                    </span>
                  )}
                  <span className="text-[11px] text-fa">
                    {new Date(best.recorded_at).toLocaleDateString('es-CL', { month: 'short', year: 'numeric' })}
                  </span>
                </div>

                <button onClick={() => openNew(bm)}
                        className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-p3 border border-[var(--ln)] text-mu text-[12px] font-bold hover:text-ac hover:border-ac/25 transition">
                  <Plus size={12} strokeWidth={2.5} />
                  Mejorar registro
                </button>
                <button onClick={() => setHistoryName(bm.name)}
                        className="mt-2 w-full min-h-10 text-[12px] font-semibold text-mu hover:text-t transition">
                  Ver y corregir registros ({records.length})
                </button>
              </div>
            )
          })}

          {/* Extra benchmarks from DB not in canonical list */}
          {extraNames.map(name => {
            const records = bmByName[name] ?? []
            const extraUnit = inferUnit(records)
            const best    = pickBest(records, extraUnit)
            const level   = best ? estimateLevel(name, best.result, extraUnit) : null

            return (
              <div key={name}
                   className="relative overflow-hidden p-5 rounded-2xl bg-p hover:border-[var(--ln2)] transition">
                <div className="absolute top-0 right-0 w-20 h-20 pointer-events-none"
                     style={{ background: 'radial-gradient(circle, rgb(var(--c-ac) / .05) 0%, transparent 70%)' }} />
                <div className="flex items-start justify-between mb-2">
                  <div className="font-display text-lg font-bold tracking-tight">{name}</div>
                </div>

                {best && (
                  <>
                    <div className="font-display font-bold leading-none text-ac my-2 tabular-nums tracking-tight"
                         style={{ fontSize: 'clamp(48px, 9vw, 64px)' }}>
                      {showResult(best.result, extraUnit)}
                    </div>
                    {best.notes && (
                      <div className="text-mu text-[12px] leading-snug line-clamp-2">{best.notes}</div>
                    )}
                    <div className="mt-3 pt-3 border-t border-[var(--ln)] flex items-center justify-between">
                      {level && (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${LEVEL_CLS[level.color]}`}>
                                                    {level.label}
                        </span>
                      )}
                      <span className="text-[11px] text-fa">
                        {new Date(best.recorded_at).toLocaleDateString('es-CL', { month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                  </>
                )}

                <button
                  onClick={() => {
                    setCustomMode(true); setModalBm(null)
                    setCustomName(name); setCustomUnit(extraUnit)
                    setResult(''); setNotes(''); setDate(todayISO()); setEditing(null)
                  }}
                  className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-p3 border border-[var(--ln)] text-mu text-[12px] font-bold hover:text-ac hover:border-ac/25 transition">
                  <Plus size={12} strokeWidth={2.5} />
                  Mejorar registro
                </button>
                <button onClick={() => setHistoryName(name)}
                        className="mt-2 w-full min-h-10 text-[12px] font-semibold text-mu hover:text-t transition">
                  Ver y corregir registros ({records.length})
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Unified Modal — canonical or custom */}
      {modalOpen && (
        <Modal
          open
          onClose={closeModal}
          title={editing ? 'CORREGIR REGISTRO' : customMode ? 'BENCHMARK PERSONALIZADO' : `BENCHMARK: ${modalBm?.name}`}
          subtitle={editing ? editing.name : customMode ? 'Registra un WOD, Hero WOD o benchmark propio' : modalBm?.desc}
        >
          <form onSubmit={saveBenchmark} className="flex flex-col gap-4">
            {/* Custom name + unit (only in custom mode) */}
            {customMode && !editing && (
              <>
                <div>
                  <label className="block text-xs text-mu font-semibold mb-1.5">
                    Nombre del benchmark
                  </label>
                  <input
                    required
                    value={customName}
                    onChange={e => setCustomName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-p3 border border-[var(--ln)] text-t outline-none focus:border-ac text-sm"
                    placeholder="Ej: DT, Kalsu, Oso…"
                  />
                </div>
                <div>
                  <label className="block text-xs text-mu font-semibold mb-1.5">
                    Tipo de resultado
                  </label>
                  <div className="flex gap-2">
                    {(['time', 'rounds'] as const).map(u => (
                      <button
                        key={u} type="button"
                        onClick={() => setCustomUnit(u)}
                        className={`flex-1 py-2.5 rounded-xl border font-bold text-sm uppercase transition-all ${
                          customUnit === u
                            ? 'bg-ac/10 text-ac border-ac/30'
                            : 'border-[var(--ln2)] text-mu hover:text-t'
                        }`}
                      >
                        {u === 'time' ? 'Tiempo' : 'Rondas'}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Result input */}
            <div>
              <label className="block text-xs text-mu font-semibold mb-1.5">
                Resultado ({activeUnit === 'time' ? 'mm:ss · escribe solo dígitos' : 'rondas o rondas+reps'})
              </label>
              <input
                required
                value={result}
                onChange={e => setResult(activeUnit === 'time' ? fmtTimeInput(e.target.value) : e.target.value)}
                className="w-full px-3 py-3 rounded-xl bg-p3 border border-[var(--ln)] text-t outline-none focus:border-ac font-display text-3xl font-bold text-center tracking-tight"
                placeholder={activeUnit === 'time' ? '06:29' : '21+3'}
                inputMode={activeUnit === 'time' ? 'numeric' : 'text'}
              />
            </div>

            <div>
              <label className="block text-xs text-mu font-semibold mb-1.5">Fecha</label>
              <input
                type="date" required value={date} max={todayISO()}
                onChange={e => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-p3 border border-[var(--ln)] text-t text-base sm:text-sm outline-none focus:border-ac [color-scheme:dark]"
              />
            </div>

            <div>
              <label className="block text-xs text-mu font-semibold mb-1.5">Notas</label>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={2}
                className="w-full px-3 py-2.5 rounded-xl bg-p3 border border-[var(--ln)] text-t text-base sm:text-sm outline-none focus:border-ac resize-none"
                placeholder="Condiciones, cómo te sentiste…"
              />
            </div>

            {saveErr && <Alert tone="error">{saveErr}</Alert>}

            <div className="flex gap-3">
              <Button type="button" variant="secondary" className="flex-1" onClick={closeModal}>Cancelar</Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? 'Guardando…' : 'Guardar'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {historyName && (
        <Modal open onClose={() => setHistoryName(null)} title="REGISTROS" subtitle={historyName}>
          {(() => {
            const list = bmByName[historyName] ?? []
            const unit = BENCHMARK_LIST.find(b => b.name === historyName)?.unit ?? inferUnit(list)
            return (
              <ul className="flex flex-col gap-2">
                {list.length === 0 && <li className="text-mu text-sm">No hay registros.</li>}
                {list.map(b => (
                  <li key={b.id} className="flex items-center gap-3 p-3 rounded-2xl bg-p2">
                    <div className="flex-1 min-w-0">
                      <div className="font-display text-2xl font-bold tabular-nums tracking-tight">{showResult(b.result, unit)}</div>
                      <div className="text-[11px] text-fa">
                        {new Date(b.recorded_at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })}
                        {b.notes ? ` · ${b.notes}` : ''}
                      </div>
                    </div>
                    <button type="button" aria-label="Corregir registro" onClick={() => openEdit(b, unit)}
                      className="size-11 grid place-items-center rounded-xl text-mu hover:text-ac hover:bg-p3 transition"><Pencil size={16} /></button>
                    <button type="button" aria-label="Eliminar registro" onClick={() => setDeleteTarget(b)}
                      className="size-11 grid place-items-center rounded-xl text-mu hover:text-rd hover:bg-p3 transition"><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            )
          })()}
        </Modal>
      )}

      {saveErr && !modalOpen && <div className="px-4 lg:px-6 pb-4"><Alert tone="error">{saveErr}</Alert></div>}

      <ConfirmDialog
        open={!!deleteTarget}
        danger busy={deleting}
        title="¿Eliminar este registro?"
        body="Se borrará de tu historial y no se puede deshacer."
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  )
}
