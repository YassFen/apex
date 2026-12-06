'use client'
import { playSound } from '@/lib/utils/sound'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { Minus, Plus, Sparkles, Flame } from '@/components/ui/icons'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { AnimatedNumber, Segmented, SPRING } from '@/components/ui/motion'
import { cn } from '@/lib/utils/cn'
import {
  BARS, brzycki1RM, epley1RM, fromUnit, platesPerSide, roundToStep, toUnit, warmupRamp,
} from '@/lib/utils/rm-calculator'
import type { Profile, Unit } from '@/lib/types/database'

export interface CalcLift {
  movementId: string
  name: string
  category: string
  /** Best known 1RM in lb (real 1RM, or estimated from an nRM when there is no 1RM). */
  oneRmLb: number
  exact: boolean
}

const PCT_QUICK = [50, 60, 65, 70, 75, 80, 85, 90, 95, 100]
const TABLE_PCTS = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40]
const ROUND_STEPS = [1, 2.5, 5]
const STORE_KEY = 'apex.calc'

const r2 = (v: number) => Math.round(v * 100) / 100
const fmt = (v: number) => String(r2(v)).replace('.', ',')
const stepFor = (unit: Unit) => (unit === 'kg' ? 2.5 : 5)
const collarFor = (unit: Unit) => (unit === 'kg' ? 2.5 : 5)

/** Hold-to-repeat: fires once on press, then repeats after a short delay. */
function useHold(fn: () => void) {
  const ref = useRef(fn)
  useEffect(() => { ref.current = fn })
  const timers = useRef<{ t?: ReturnType<typeof setTimeout>; i?: ReturnType<typeof setInterval> }>({})
  const stop = useCallback(() => {
    clearTimeout(timers.current.t); clearInterval(timers.current.i)
    timers.current = {}
  }, [])
  useEffect(() => stop, [stop])
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      stop(); ref.current()
      timers.current.t = setTimeout(() => { timers.current.i = setInterval(() => ref.current(), 80) }, 420)
    },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    // Keyboard activation (Enter / Space) arrives as a click with detail 0.
    onClick: (e: React.MouseEvent) => { if (e.detail === 0) ref.current() },
  }
}

export function RMCalcView({ profile, lifts }: { profile: Profile; lifts: CalcLift[] }) {
  const [unit, setUnit]       = useState<Unit>(profile.preferred_unit === 'lb' ? 'lb' : 'kg')
  const [liftId, setLiftId]   = useState<string | null>(null)
  const [entryLb, setEntryLbState] = useState(0)
  const [entryText, setEntryText]  = useState('')
  const [reps, setReps]       = useState(1)
  const [pct, setPct]         = useState(75)
  const [barIdx, setBarIdx]   = useState(0)
  const [collars, setCollars] = useState(false)
  const [round, setRound]     = useState(profile.preferred_unit === 'lb' ? 5 : 2.5)
  const [tab, setTab]         = useState<'table' | 'warmup'>('table')
  const [ready, setReady]     = useState(false)

  const lbRef = useRef(0)
  const unitRef = useRef(unit)
  useEffect(() => { unitRef.current = unit })

  const setEntry = useCallback((lb: number) => {
    const v = Math.max(0, lb)
    lbRef.current = v
    setEntryLbState(v)
    setEntryText(v > 0 ? fmt(toUnit(v, unitRef.current)) : '')
  }, [])

  const lift = lifts.find(l => l.movementId === liftId) ?? null

  // Restore the last movement / percentage.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')
      if (s && typeof s === 'object') {
        if (typeof s.pct === 'number' && s.pct >= 30 && s.pct <= 105) setPct(Math.round(s.pct))
        if (typeof s.reps === 'number' && s.reps >= 1 && s.reps <= 15) setReps(Math.round(s.reps))
        const l = lifts.find(x => x.movementId === s.liftId)
        if (l) { setLiftId(l.movementId); setEntry(typeof s.entryLb === 'number' && s.entryLb > 0 ? s.entryLb : l.oneRmLb) }
        else if (typeof s.entryLb === 'number' && s.entryLb > 0) setEntry(s.entryLb)
      }
    } catch { /* no storage */ }
    setReady(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!ready) return
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ liftId, pct, reps, entryLb })) } catch { /* no storage */ }
  }, [ready, liftId, pct, reps, entryLb])

  const bar = BARS[unit][barIdx]?.weight ?? BARS[unit][0].weight
  const collarTotal = collars ? collarFor(unit) * 2 : 0
  const stepU = stepFor(unit)

  const entryU = toUnit(entryLb, unit)
  const epley = entryU > 0 ? epley1RM(entryU, reps) : 0
  const brz = entryU > 0 ? brzycki1RM(entryU, reps) : 0
  const oneRMu = reps <= 1 ? entryU : (epley + brz) / 2
  const oneRMlb = fromUnit(oneRMu, unit)
  const has = oneRMu > 0

  const target = has ? roundToStep(oneRMu * pct / 100, round) : 0
  const loadable = target >= bar + collarTotal
  const { plates, leftover } = loadable ? platesPerSide(target, bar + collarTotal, unit) : { plates: [], leftover: 0 }
  const repsAtPct = pct > 100 ? 0 : Math.min(30, Math.max(1, Math.floor(30 * (100 / pct - 1))))
  const ramp = has ? warmupRamp(target, bar + collarTotal, round) : []

  // The bar "sounds" when plates go on or come off (not on the first render).
  const plateKey = plates.join('-')
  const firstPlates = useRef(true)
  useEffect(() => {
    if (firstPlates.current) { firstPlates.current = false; return }
    const id = setTimeout(() => playSound('plate'), 120)
    return () => clearTimeout(id)
  }, [plateKey])

  const beats = lift && has && oneRMlb > lift.oneRmLb * 1.002 && r2(oneRMu) > r2(toUnit(lift.oneRmLb, unit))

  function pickLift(l: CalcLift | null) {
    if (!l) { setLiftId(null); return }
    setLiftId(l.movementId); setReps(1); setEntry(l.oneRmLb)
  }

  function changeUnit(next: Unit) {
    if (next === unit) return
    unitRef.current = next
    setUnit(next); setBarIdx(0); setRound(next === 'lb' ? 5 : 2.5)
    setEntryText(entryLb > 0 ? fmt(toUnit(entryLb, next)) : '')
  }

  function nudge(dir: 1 | -1) {
    const u = unitRef.current
    const st = stepFor(u)
    const v = toUnit(lbRef.current, u)
    const next = dir > 0 ? (Math.floor(v / st + 1e-6) + 1) * st : (Math.ceil(v / st - 1e-6) - 1) * st
    setEntry(fromUnit(Math.max(0, r2(next)), u))
  }

  const minus = useHold(() => nudge(-1))
  const plus = useHold(() => nudge(1))
  const repsMinus = useHold(() => setReps(r => Math.max(1, r - 1)))
  const repsPlus = useHold(() => setReps(r => Math.min(15, r + 1)))

  return (
    <>
      <Topbar title="Calculadora" profile={profile} actions={
        <Segmented id="calc-unit" size="sm" className="w-[104px]" value={unit} onChange={changeUnit}
          options={[['kg', 'kg'], ['lb', 'lb']] as const} />
      } />

      <div className="p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-5xl mx-auto w-full items-start overflow-x-hidden">
        <div className="flex flex-col gap-4 min-w-0">
          {/* 1 · Movement */}
          <Card padding={false} className="p-4">
            <h2 className="text-xs font-semibold text-mu mb-2">1 · ¿Qué levantas?</h2>
            <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1 scrollbar-none" role="group" aria-label="Elegir ejercicio">
              {lifts.map(l => {
                const on = l.movementId === liftId
                return (
                  <button key={l.movementId} type="button" onClick={() => pickLift(l)} aria-pressed={on}
                    className={cn('flex-shrink-0 min-h-[56px] px-4 py-2 rounded-2xl text-left transition-colors',
                      on ? 'bg-ac text-onac' : 'bg-p2 text-t hover:bg-p3')}>
                    <span className="block text-sm font-semibold whitespace-nowrap">{l.name}</span>
                    <span className={cn('block text-xs tabular-nums', on ? 'text-onac/80' : 'text-mu')}>
                      {l.exact ? '' : '~'}{fmt(Math.round(toUnit(l.oneRmLb, unit) * 2) / 2)} {unit}
                    </span>
                  </button>
                )
              })}
              <button type="button" onClick={() => pickLift(null)} aria-pressed={liftId === null}
                className={cn('flex-shrink-0 min-h-[56px] px-4 rounded-2xl text-sm font-semibold transition-colors',
                  liftId === null ? 'bg-ac text-onac' : 'bg-p2 text-t hover:bg-p3')}>
                Otro / manual
              </button>
            </div>
            {lifts.length === 0 && <p className="text-xs text-mu mt-2">Aún no tienes récords de 1RM. Escribe un peso y reps para estimarlo.</p>}
          </Card>

          {/* 2 · Entry */}
          <Card padding={false} className="p-4">
            <h2 className="text-xs font-semibold text-mu mb-2">
              {liftId ? `2 · Tu 1RM de ${lift?.name ?? ''}` : '2 · Peso levantado y reps'}
            </h2>
            <div className="flex items-center gap-2 h-[72px] p-1.5 rounded-full bg-p2 focus-within:ring-2 focus-within:ring-ac/50">
              <HoldBtn hold={minus} label="Menos peso"><Minus size={22} weight="bold" aria-hidden /></HoldBtn>
              <div className="flex-1 min-w-0 flex items-baseline justify-center gap-1.5">
                <input type="text" inputMode="decimal" value={entryText} placeholder="0" aria-label={`Peso en ${unit}`}
                  onChange={e => {
                    const t = e.target.value.replace(/[^\d.,]/g, '')
                    setEntryText(t)
                    const n = Number(t.replace(',', '.'))
                    const lb = Number.isFinite(n) ? fromUnit(n, unit) : 0
                    lbRef.current = lb; setEntryLbState(lb)
                  }}
                  onBlur={() => setEntryText(entryLb > 0 ? fmt(toUnit(entryLb, unit)) : '')}
                  className="w-full min-w-0 bg-transparent text-center font-display text-5xl font-bold outline-none placeholder:text-fa tabular-nums tracking-tight" />
                <span className="text-lg text-mu font-bold">{unit}</span>
              </div>
              <HoldBtn hold={plus} label="Más peso"><Plus size={22} weight="bold" aria-hidden /></HoldBtn>
            </div>
            <p className="text-[11px] text-fa mt-1 px-2">Pasos de {fmt(stepU)} {unit}. Mantén pulsado para avanzar rápido.</p>

            <div className="flex items-center gap-3 mt-3">
              <span className="text-sm font-semibold text-mu flex-1">Repeticiones<span className="block text-[11px] text-fa font-normal">1 = tu 1RM real</span></span>
              <div className="flex items-center gap-2 h-14 p-1 rounded-full bg-p2">
                <HoldBtn hold={repsMinus} label="Menos reps" small><Minus size={18} weight="bold" aria-hidden /></HoldBtn>
                <span className="w-10 text-center font-display text-3xl font-bold tabular-nums" aria-live="polite">{reps}</span>
                <HoldBtn hold={repsPlus} label="Más reps" small><Plus size={18} weight="bold" aria-hidden /></HoldBtn>
              </div>
            </div>

            <div className="mt-4 text-center">
              <div className="text-xs font-semibold text-mu">{reps === 1 ? 'Tu 1RM' : '1RM estimado'}</div>
              <div className="font-display font-bold leading-none text-ac mt-1 tracking-tight tabular-nums">
                <span className="text-[64px]">{has ? <AnimatedNumber value={Math.round(oneRMu * 10) / 10} decimals={Math.round(oneRMu * 10) % 10 ? 1 : 0} /> : '—'}</span>
                <span className="text-2xl text-mu font-bold ml-1.5">{unit}</span>
              </div>
              {has && reps > 1 && (
                <p className="text-xs text-mu mt-2 tabular-nums">
                  Epley {fmt(Math.round(epley * 10) / 10)} · Brzycki {fmt(Math.round(brz * 10) / 10)} · promedio {fmt(Math.round(oneRMu * 10) / 10)} {unit}
                  <span className="block text-fa mt-0.5">Es un cálculo estimado, no un levantamiento real.</span>
                  {reps > 10 && <span className="block text-or mt-0.5">Con más de 10 reps es menos preciso.</span>}
                </p>
              )}
              {beats && lift && (
                <div className="mt-3 flex flex-col items-center gap-2">
                  <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-ac/15 text-ac text-xs font-bold">
                    <Sparkles size={14} aria-hidden /> +{fmt(Math.round((oneRMu - toUnit(lift.oneRmLb, unit)) * 10) / 10)} {unit} sobre tu 1RM actual
                  </motion.div>
                  <Link href={`/prs?m=${encodeURIComponent(lift.movementId)}`}
                    className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-full bg-ac text-onac text-sm font-bold">
                    Guardar como RM
                  </Link>
                </div>
              )}
            </div>
          </Card>

          {/* 3 · Percentage */}
          <Card padding={false} className="p-4">
            <div className="flex items-end justify-between mb-3">
              <h2 className="text-xs font-semibold text-mu">3 · ¿Qué porcentaje hoy?</h2>
              <div className="font-display text-4xl font-bold text-ac leading-none tracking-tight tabular-nums">{pct}%</div>
            </div>
            <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-1 scrollbar-none">
              {PCT_QUICK.map(p => (
                <button key={p} type="button" onClick={() => setPct(p)} aria-pressed={pct === p}
                  className={cn('flex-shrink-0 min-h-[44px] min-w-[56px] px-3 rounded-full text-sm font-bold tabular-nums transition-colors',
                    pct === p ? 'bg-ac text-onac' : 'bg-p2 text-mu hover:text-t')}>
                  {p}%
                </button>
              ))}
            </div>
            <input type="range" min="30" max="105" step="1" value={pct} aria-label="Porcentaje del 1RM"
              onChange={e => setPct(Number(e.target.value))}
              className="range w-full mt-3" style={{ '--fill': `${((pct - 30) / 75) * 100}%` } as React.CSSProperties} />

            <div className="grid grid-cols-2 gap-2.5 mt-3">
              <div className="p-4 rounded-[20px] bg-p2 min-w-0">
                <div className="text-xs font-semibold text-mu mb-1.5">Carga la barra con</div>
                <div className="font-display text-5xl font-bold leading-none tracking-tight tabular-nums">
                  {has ? fmt(target) : '—'}<span className="text-base text-mu font-bold ml-1">{unit}</span>
                </div>
              </div>
              <div className="p-4 rounded-[20px] bg-p2 min-w-0">
                <div className="text-xs font-semibold text-mu mb-1.5">Reps posibles</div>
                <div className="font-display text-5xl font-bold leading-none tracking-tight tabular-nums">
                  {has && repsAtPct > 0 ? <>~{repsAtPct}</> : '—'}
                </div>
                <div className="text-[11px] text-mu mt-1">{repsAtPct > 0 ? 'al fallo, aprox.' : 'sobre tu 1RM'}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 mt-3">
              <span className="text-xs text-mu flex-1">Redondear a</span>
              <div role="group" aria-label="Redondeo de la carga" className="flex gap-1">
                {ROUND_STEPS.map(s => (
                  <button key={s} type="button" onClick={() => setRound(s)} aria-pressed={round === s}
                    className={cn('min-h-[44px] min-w-[60px] px-3 rounded-full text-xs font-bold tabular-nums',
                      round === s ? 'bg-ac text-onac' : 'bg-p2 text-mu hover:text-t')}>
                    {fmt(s)} {unit}
                  </button>
                ))}
              </div>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          {!has && (
            <Card className="text-center py-10 text-mu text-sm">
              Elige un ejercicio o escribe un peso para ver la carga, los discos y el calentamiento.
            </Card>
          )}

          {has && (
            <Card padding={false} className="p-4 overflow-hidden">
              <h2 className="text-xs font-semibold text-mu mb-2">4 · Discos</h2>
              <div className="flex gap-1.5" role="group" aria-label="Barra">
                {BARS[unit].map((b, i) => (
                  <button key={b.weight} type="button" onClick={() => setBarIdx(i)} aria-pressed={barIdx === i}
                    className={cn('flex-1 min-h-[44px] rounded-full text-xs font-bold tabular-nums',
                      barIdx === i ? 'bg-ac text-onac' : 'bg-p2 text-mu hover:text-t')}>
                    {b.weight} {unit}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-3 min-h-[44px] mt-2 text-sm text-mu">
                <input type="checkbox" checked={collars} onChange={e => setCollars(e.target.checked)} className="size-5 accent-[rgb(var(--c-ac))]" />
                Con seguros (+{fmt(collarFor(unit))} {unit} por lado)
              </label>

              <Barbell plates={plates} unit={unit} />

              {loadable ? (
                <p className="text-center font-display text-2xl font-bold tracking-tight tabular-nums">
                  {plates.length ? <>por lado: {plates.map(fmt).join(' + ')}</> : 'Solo la barra'}
                </p>
              ) : (
                <p className="text-center text-mu text-sm">Es menos que la barra vacía ({fmt(bar + collarTotal)} {unit}).</p>
              )}
              {leftover > 0 && <p className="text-center text-or text-xs mt-2">Faltan {fmt(leftover)} {unit} que no se pueden cargar con los discos estándar.</p>}
            </Card>
          )}

          {has && (
            <Card padding={false} className="overflow-hidden">
              <div className="p-4 pb-3">
                <Segmented id="calc-tab" value={tab} onChange={setTab}
                  options={[['table', 'Porcentajes'], ['warmup', 'Calentamiento']] as const} />
              </div>
              {tab === 'table' ? (
                <ul className="px-2 pb-2">
                  {TABLE_PCTS.map(p => {
                    const wt = roundToStep(oneRMu * p / 100, round)
                    const active = p === pct
                    const rp = Math.min(30, Math.max(1, Math.floor(30 * (100 / p - 1))))
                    return (
                      <li key={p}>
                        <button type="button" onClick={() => setPct(p)} aria-pressed={active}
                          className={cn('w-full min-h-[48px] grid grid-cols-[56px_1fr_auto] items-center gap-3 px-3 rounded-xl text-left transition-colors', active ? 'bg-ac/15' : 'hover:bg-p2')}>
                          <span className={cn('font-display text-lg font-bold tabular-nums', active ? 'text-ac' : 'text-mu')}>{p}%</span>
                          <span className="font-display text-2xl font-bold tabular-nums tracking-tight">{fmt(wt)}<span className="text-mu text-xs ml-1">{unit}</span></span>
                          <span className="text-mu text-xs tabular-nums">~{rp} reps</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="px-4 pb-4">
                  <p className="text-mu text-xs mb-3 flex items-center gap-1.5"><Flame size={14} className="text-or" aria-hidden />Rampa hasta {fmt(target)} {unit} ({pct}%)</p>
                  {ramp.length === 0 ? <p className="text-mu text-sm">La carga es la barra: no hace falta rampa.</p> : (
                    <ol className="flex flex-col gap-1.5">
                      {ramp.map((s, i) => (
                        <li key={i} className="flex items-center gap-3 p-3 rounded-2xl bg-p2 min-h-[56px]">
                          <span className="size-7 flex-shrink-0 rounded-full bg-p3 grid place-items-center text-xs font-bold text-mu">{i + 1}</span>
                          <span className="font-display text-2xl font-bold tabular-nums tracking-tight">{fmt(s.weight)}<span className="text-xs text-mu font-bold ml-1">{unit}</span></span>
                          <span className="text-mu text-sm">× {s.reps}</span>
                          <span className="ml-auto text-[11px] text-fa text-right min-w-0">{s.weight <= bar + collarTotal ? 'Barra vacía' : sideLabel(platesPerSide(s.weight, bar + collarTotal, unit).plates)}</span>
                        </li>
                      ))}
                      <li className="flex items-center gap-3 p-3 rounded-2xl bg-ac/15 text-ac min-h-[56px]">
                        <span className="size-7 flex-shrink-0 rounded-full bg-ac text-onac grid place-items-center text-xs font-bold">★</span>
                        <span className="font-display text-2xl font-bold tabular-nums tracking-tight">{fmt(target)}<span className="text-xs font-bold ml-1">{unit}</span></span>
                        <span className="text-sm font-bold">Series de trabajo</span>
                      </li>
                    </ol>
                  )}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  )
}

function HoldBtn({ hold, label, small, children }: { hold: ReturnType<typeof useHold>; label: string; small?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} {...hold}
      className={cn('flex-shrink-0 rounded-full bg-p3 grid place-items-center text-t touch-none select-none active:scale-90 transition-transform',
        small ? 'size-12' : 'size-14')}>
      {children}
    </button>
  )
}

function sideLabel(plates: number[]): string {
  return plates.length ? plates.map(fmt).join(' + ') + ' /lado' : 'Barra'
}

/* ── Barbell ───────────────────────────────────────────────────────────── */

function plateLook(p: number, unit: Unit): { color: string; text: string; h: number; w: number } {
  const big = 92
  if (unit === 'kg') {
    switch (p) {
      case 25:   return { color: 'bg-plate-red',    text: 'text-white', h: big, w: 22 }
      case 20:   return { color: 'bg-plate-blue',   text: 'text-white', h: big, w: 19 }
      case 15:   return { color: 'bg-plate-yellow', text: 'text-black', h: big, w: 16 }
      case 10:   return { color: 'bg-plate-green',  text: 'text-white', h: big, w: 13 }
      case 5:    return { color: 'bg-plate-white',  text: 'text-black', h: 66, w: 10 }
      case 2.5:  return { color: 'bg-plate-red',    text: 'text-white', h: 52, w: 8 }
      default:   return { color: 'bg-plate-steel',  text: 'text-black', h: 42, w: 7 }
    }
  }
  switch (p) {
    case 55:  return { color: 'bg-plate-red',    text: 'text-white', h: big, w: 22 }
    case 45:  return { color: 'bg-plate-blue',   text: 'text-white', h: big, w: 19 }
    case 35:  return { color: 'bg-plate-yellow', text: 'text-black', h: big, w: 16 }
    case 25:  return { color: 'bg-plate-green',  text: 'text-white', h: big, w: 13 }
    case 15:  return { color: 'bg-plate-black',  text: 'text-white', h: big, w: 11 }
    case 10:  return { color: 'bg-plate-black',  text: 'text-white', h: 80, w: 10 }
    case 5:   return { color: 'bg-plate-steel',  text: 'text-black', h: 56, w: 8 }
    default:  return { color: 'bg-plate-steel',  text: 'text-black', h: 44, w: 7 }
  }
}

function Barbell({ plates, unit }: { plates: number[]; unit: Unit }) {
  // One end of the bar, the way you see it while loading: shaft, collar, plates from the inside out.
  // With a single side there is room to draw the plates bigger; many plates shrink to fit a phone.
  const raw = plates.reduce((sum, p) => sum + plateLook(p, unit).w + 3, 0)
  const scale = Math.min(1.7, 190 / Math.max(raw, 1))

  return (
    <div className="h-[136px] flex items-center justify-center" aria-hidden>
      {/* Shaft fades out to the left: the rest of the bar is the same on the other side */}
      <div className="h-2.5 w-16 sm:w-28 bg-gradient-to-b from-plate-steel to-plate-black [mask-image:linear-gradient(90deg,transparent,black_70%)]" />
      <div className="h-8 w-3 rounded-[3px] bg-plate-steel shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]" />
      <div className="relative flex items-center gap-[3px] h-full pl-[3px] pr-7 min-w-[84px]">
        {/* Sleeve under the plates */}
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-4 rounded-r-md bg-gradient-to-b from-plate-steel to-plate-black" />
        <AnimatePresence initial={false}>
          {plates.map((p, i) => {
            const look = plateLook(p, unit)
            const w = Math.max(7, look.w * scale)
            return (
              <motion.div
                key={`${i}-${p}`}
                initial={{ opacity: 0, x: 32, scaleX: 0.8 }}
                animate={{ opacity: 1, x: 0, scaleX: 1, transition: { ...SPRING, delay: i * 0.03 } }}
                exit={{ opacity: 0, x: 24, transition: { duration: 0.14, ease: 'easeIn' } }}
                className={cn('relative rounded-[5px] flex-shrink-0 grid place-items-center shadow-[inset_0_1px_0_rgb(255_255_255/0.25),inset_0_-2px_0_rgb(0_0_0/0.2)]', look.color)}
                style={{ height: Math.round(look.h * 1.2), width: w }}
              >
                {w >= 15 && (
                  <span className={cn('text-[10px] font-bold -rotate-90 whitespace-nowrap tabular-nums', look.text)}>{fmt(p)}</span>
                )}
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

