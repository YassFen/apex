'use client'
// Box challenges ("Reto de abril"), shown inside Liga (section #retos).
// Created only by the box staff (coach / administrator); everyone in the box joins, logs and climbs the ranking.
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'motion/react'
import { Flag, Users, Crown, Plus, Check, Trash, Barbell, PersonSimpleRun, Timer, CaretDown } from '@/components/ui/icons'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Avatar } from '@/components/manage/ui'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ActivePill, AnimatedNumber, EASE_OUT } from '@/components/ui/motion'
import { useToast } from '@/components/ui/Toast'
import { createClient } from '@/lib/supabase/client'
import { addDaysISO, daysBetween, formatDateOnly } from '@/lib/utils/dates'
import { friendlyError, isMissingTable } from '@/lib/utils/errors'
import { UNIT_WORD, isActive, type ChallengeSummary } from '@/lib/utils/challenges'
import { guideFor } from '@/lib/utils/movement-guide'
import { cn } from '@/lib/utils/cn'
import { CHALLENGE_EXERCISES, TARGETS, cleanExercise, unitOfExercise } from '@/lib/constants/challenge-exercises'
import type { Profile } from '@/lib/types/database'

type Box = { id: string; name: string }

function Art({ movement, className }: { movement: string; className?: string }) {
  const g = guideFor(movement).muscles
  const { Icon, tone } = g.includes('motor') ? { Icon: Timer, tone: 'from-bl/45 to-bl/5 text-bl' }
    : g.includes('piernas') ? { Icon: Barbell, tone: 'from-or/45 to-or/5 text-or' }
    : { Icon: PersonSimpleRun, tone: 'from-pu/45 to-pu/5 text-pu' }
  return <span className={cn('grid place-items-center bg-gradient-to-br', tone, className)} aria-hidden><Icon size={26} weight="duotone" /></span>
}

/** The box challenges list for Liga: open/upcoming first, finished ones folded. */
export function BoxChallenges({ profile, boxes, staffBoxIds, challenges, today, openId }: {
  profile: Profile; boxes: Box[]; staffBoxIds: string[]; challenges: ChallengeSummary[] | null; today: string; openId: string | null
}) {
  const [openC, setOpenC] = useState<string | null>(openId)
  const [creating, setCreating] = useState(false)
  const [showDone, setShowDone] = useState(false)
  const list = useMemo(() => challenges ?? [], [challenges])
  const staffBoxes = boxes.filter(b => staffBoxIds.includes(b.id))

  const current = list.filter(c => c.endsOn >= today)
  const done = list.filter(c => c.endsOn < today).reverse()
  const opened = list.find(c => c.id === openC) ?? null

  if (challenges === null) {
    return <p className="text-sm text-mu px-1">Los retos del box todavía no están disponibles.</p>
  }
  if (!boxes.length) {
    return <p className="text-sm text-mu px-1">Únete a un box para ver sus retos del mes.</p>
  }

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {staffBoxes.length > 0 && (
        <button type="button" onClick={() => setCreating(true)}
          className="h-12 rounded-full bg-t text-bg font-semibold flex items-center justify-center gap-2">
          <Plus size={18} weight="bold" aria-hidden /> Crear reto
        </button>
      )}

      {current.length === 0 ? (
        <div className="rounded-2xl bg-p p-4 flex items-start gap-3">
          <span className="size-10 rounded-xl bg-or/15 text-or grid place-items-center flex-shrink-0"><Flag size={20} weight="duotone" aria-hidden /></span>
          <p className="text-sm text-mu text-pretty">
            {staffBoxes.length > 0 ? 'No hay retos abiertos. Crea el reto del mes para tu box: “500 burpees en abril”.' : 'Tu box no tiene retos abiertos. Cuando tu coach publique el reto del mes, aparece aquí.'}
          </p>
        </div>
      ) : current.map((c, i) => <ChallengeRow key={c.id} c={c} i={i} today={today} showBox={boxes.length > 1} onOpen={() => setOpenC(c.id)} />)}

      {done.length > 0 && (
        <>
          <button type="button" onClick={() => setShowDone(v => !v)} aria-expanded={showDone}
            className="self-start h-9 px-3 rounded-full bg-p2 text-xs font-semibold text-mu flex items-center gap-1.5">
            Terminados ({done.length})
            <CaretDown size={13} weight="bold" className={cn('transition-transform duration-200', showDone && 'rotate-180')} aria-hidden />
          </button>
          {showDone && done.map((c, i) => <ChallengeRow key={c.id} c={c} i={i} today={today} showBox={boxes.length > 1} onOpen={() => setOpenC(c.id)} />)}
        </>
      )}

      <ChallengeSheet challenge={opened} profile={profile} today={today} isStaff={!!opened && staffBoxIds.includes(opened.boxId)} onClose={() => setOpenC(null)} />
      <CreateChallenge open={creating} onClose={() => setCreating(false)} boxes={staffBoxes} today={today} />
    </div>
  )
}

function ChallengeRow({ c, i, today, showBox, onOpen }: { c: ChallengeSummary; i: number; today: string; showBox: boolean; onOpen: () => void }) {
  const leader = c.ranking[0]?.total ?? 0
  const pct = Math.min(100, Math.round(((c.joined ? c.myTotal : leader) / c.target) * 100))
  const place = c.joined ? c.ranking.findIndex(r => r.total === c.myTotal) + 1 : 0
  const status = c.endsOn < today ? `Terminó el ${formatDateOnly(c.endsOn, { day: 'numeric', month: 'short' })}`
    : c.startsOn > today ? `Empieza el ${formatDateOnly(c.startsOn, { day: 'numeric', month: 'short' })}`
    : `Quedan ${daysBetween(today, c.endsOn) + 1} días`
  return (
    <motion.button type="button" onClick={onOpen}
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.03, duration: 0.25, ease: EASE_OUT }}
      className="tap-card w-full min-w-0 flex items-stretch rounded-2xl bg-p overflow-hidden text-left">
      <span className="flex-1 min-w-0 p-4 flex flex-col gap-2">
        <span className="min-w-0">
          <span className="block font-display text-[16px] font-bold tracking-tight leading-tight text-balance break-words">{c.title}</span>
          <span className="block text-xs text-mu mt-0.5">
            {c.target} {UNIT_WORD[c.unit] ?? c.unit} de {c.movement} · {c.ranking.length} {c.ranking.length === 1 ? 'participante' : 'participantes'}{showBox ? ` · ${c.boxName}` : ''}
          </span>
        </span>
        <span className="block h-2 rounded-full bg-p3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
          aria-label={c.joined ? 'Tu avance' : 'Avance del primer lugar'}>
          <span className={cn('block h-full rounded-full transition-[width] duration-700 ease-out', c.joined ? (pct >= 100 ? 'bg-gr' : 'bg-or') : 'bg-t/30')} style={{ width: `${pct}%` }} />
        </span>
        <span className="flex justify-between gap-2 text-[11px] text-mu tabular-nums">
          <span className="min-w-0 truncate">{c.joined ? `Tú: ${c.myTotal}/${c.target}${place ? ` · #${place}` : ''}` : leader > 0 ? `Primer lugar: ${leader}/${c.target}` : 'Súmate'}</span>
          <span className="flex-shrink-0">{status}</span>
        </span>
      </span>
      <Art movement={c.movement} className="w-16 flex-shrink-0" />
    </motion.button>
  )
}

/* ── Detail: progress, log, ranking ──────────────────────────────────────── */

function ChallengeSheet({ challenge: c, profile, today, isStaff, onClose }: {
  challenge: ChallengeSummary | null; profile: Profile; today: string; isStaff: boolean; onClose: () => void
}) {
  const router = useRouter()
  const { fire } = useToast()
  const [amount, setAmount] = useState(10)
  const [busy, setBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [editing, setEditing] = useState(false)
  const [edit, setEdit] = useState({ title: '', target: '', ends: '' })
  useEffect(() => {
    if (!c) return
    setAmount(c.unit === 'm' ? 400 : c.target >= 200 ? 25 : 10)
    setEdit({ title: c.title, target: String(c.target), ends: c.endsOn })
    setEditing(false)
  }, [c])
  if (!c) return <Modal open={false} onClose={onClose}>{null}</Modal>

  const supabase = createClient()
  const active = isActive(c, today)
  const pct = Math.min(100, Math.round((c.myTotal / c.target) * 100))
  const chips = c.unit === 'm' ? [100, 200, 400, 800, 1000] : [5, 10, 15, 20, 25, 50]

  async function act(fn: () => PromiseLike<{ error: any }>, ok: string) {
    setBusy(true)
    const { error } = await fn()
    setBusy(false)
    if (error) { fire(isMissingTable(error) ? 'Los retos todavía no están disponibles en tu box.' : friendlyError(error.message), 'error'); return false }
    fire(ok, 'pr'); router.refresh(); return true
  }

  return (
    <>
      <Modal open onClose={onClose} eyebrow={`Reto de ${c.boxName}`} title={c.title}>
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-4 p-4 rounded-[24px] bg-p2">
            <Ring pct={pct} />
            <div className="min-w-0">
              <div className="font-display text-3xl font-bold tracking-tight tabular-nums"><AnimatedNumber value={c.myTotal} /><span className="text-mu text-lg">/{c.target}</span></div>
              <div className="text-mu text-sm break-words">{UNIT_WORD[c.unit] ?? c.unit} de {c.movement}</div>
              <div className="text-xs text-mu mt-1">
                {formatDateOnly(c.startsOn, { day: 'numeric', month: 'short' })} – {formatDateOnly(c.endsOn, { day: 'numeric', month: 'short' })}
                {active && ` · quedan ${daysBetween(today, c.endsOn) + 1} días`}
              </div>
            </div>
          </div>

          {c.joined && active && (
            <div className="rounded-[24px] bg-t text-bg p-4 flex flex-col gap-3">
              <div className="text-[13px] font-semibold text-bg/60">Sumar a mi total</div>
              <div className="flex gap-1 overflow-x-auto scrollbar-none -mx-1 px-1">
                {chips.map(n => (
                  <button key={n} type="button" onClick={() => setAmount(n)}
                    className={cn('relative isolate flex-shrink-0 h-10 min-w-[52px] px-3 rounded-full font-medium tabular-nums', amount === n ? 'text-t' : 'text-bg/75')}>
                    {amount === n && <ActivePill layoutId="ch-amount" className="rounded-full bg-bg" />}{n}
                  </button>
                ))}
              </div>
              <p className="text-center text-bg/80 text-[15px] text-pretty">Hoy hice {amount} {UNIT_WORD[c.unit] ?? c.unit} de {c.movement}.</p>
              <button type="button" disabled={busy} onClick={() => act(() => supabase.from('challenge_entries').insert({ challenge_id: c.id, user_id: profile.id, amount }), `+${amount} sumadas`)}
                className="h-12 rounded-full bg-bg text-t font-semibold disabled:opacity-60">{busy ? 'Guardando…' : 'Sumar'}</button>
            </div>
          )}

          <div>
            <h3 className="font-semibold mb-2 flex items-center gap-2"><Users size={18} aria-hidden />Ranking del reto</h3>
            {c.ranking.length === 0 ? <p className="text-mu text-sm">Nadie se ha sumado todavía.</p> : (
              <ol className="flex flex-col gap-1.5">
                {c.ranking.map((r, i) => (
                  <li key={r.userId} className={cn('flex items-center gap-3 p-2.5 pr-4 rounded-2xl', r.userId === profile.id ? 'bg-or/15' : 'bg-p2')}>
                    <span className="w-6 text-center font-display font-bold text-mu">{i === 0 ? <Crown size={18} weight="fill" className="text-or mx-auto" aria-label="Primer lugar" /> : i + 1}</span>
                    <Avatar name={r.name} src={r.avatar} size={36} />
                    <span className="flex-1 min-w-0 font-medium text-sm leading-tight break-words">{r.userId === profile.id ? 'Tú' : r.name}</span>
                    <span className="font-display font-bold tabular-nums">{r.total}</span>
                    {r.total >= c.target && <Check size={14} weight="bold" className="text-gr" aria-label="Completado" />}
                  </li>
                ))}
              </ol>
            )}
          </div>

          {c.endsOn >= today && (
            c.joined
              ? <button type="button" disabled={busy} onClick={() => act(() => supabase.from('challenge_participants').delete().eq('challenge_id', c.id).eq('user_id', profile.id), 'Saliste del reto')}
                  className="h-11 rounded-full text-mu text-sm font-semibold hover:bg-p2">Salir del reto</button>
              : <ModalActions secondary="Ahora no" primary="Unirme al reto" onSecondary={onClose} busy={busy}
                  onPrimary={() => act(() => supabase.from('challenge_participants').insert({ challenge_id: c.id, user_id: profile.id }), '¡Te uniste al reto!')} />
          )}

          {isStaff && (
            <div className="rounded-[24px] bg-p2 p-4 flex flex-col gap-3">
              <button type="button" onClick={() => setEditing(v => !v)} aria-expanded={editing}
                className="flex items-center justify-between text-[13px] font-semibold text-mu">
                Editar reto (staff del box)
                <CaretDown size={13} weight="bold" className={cn('transition-transform duration-200', editing && 'rotate-180')} aria-hidden />
              </button>
              {editing && (
                <>
                  <input value={edit.title} onChange={e => setEdit(v => ({ ...v, title: e.target.value }))} maxLength={80} aria-label="Nombre del reto"
                    className="h-11 px-4 rounded-2xl bg-p outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 text-base sm:text-sm" />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block min-w-0">
                      <span className="block text-xs text-mu mb-1 px-1">Meta ({UNIT_WORD[c.unit] ?? c.unit})</span>
                      <input value={edit.target} onChange={e => setEdit(v => ({ ...v, target: e.target.value.replace(/\D/g, '') }))} inputMode="numeric"
                        className="w-full h-11 px-4 rounded-2xl bg-p outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 text-base sm:text-sm tabular-nums" />
                    </label>
                    <label className="block min-w-0">
                      <span className="block text-xs text-mu mb-1 px-1">Termina</span>
                      <input type="date" value={edit.ends} min={c.startsOn} onChange={e => setEdit(v => ({ ...v, ends: e.target.value }))}
                        className="w-full h-11 px-3 rounded-2xl bg-p outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 text-base sm:text-sm" />
                    </label>
                  </div>
                  <button type="button" disabled={busy || !edit.title.trim() || !Number(edit.target) || !edit.ends}
                    onClick={() => act(() => supabase.from('challenges').update({ title: edit.title.trim(), target: Number(edit.target), ends_on: edit.ends }).eq('id', c.id), 'Reto actualizado')}
                    className="h-11 rounded-full bg-t text-bg font-semibold disabled:opacity-50">{busy ? 'Guardando…' : 'Guardar cambios'}</button>
                  <button type="button" onClick={() => setConfirmDel(true)} className="self-center inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-rd text-sm font-semibold hover:bg-rd/10">
                    <Trash size={15} aria-hidden /> Eliminar reto
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </Modal>
      <ConfirmDialog open={confirmDel} danger busy={busy} title="¿Eliminar el reto?" body="Se borran el reto, sus participantes y lo que registraron."
        confirmLabel="Eliminar" onClose={() => setConfirmDel(false)}
        onConfirm={async () => { if (await act(async () => { const r = await supabase.from('challenges').delete().eq('id', c.id).select('id'); return { error: r.error ?? (!(r.data ?? []).length ? { message: 'No tienes permiso para eliminar este reto.' } : null) } }, 'Reto eliminado')) { setConfirmDel(false); onClose() } }} />
    </>
  )
}

function Ring({ pct }: { pct: number }) {
  const r = 30, C = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 72 72" className="size-[72px] -rotate-90 flex-shrink-0" aria-label={`${pct}%`}>
      <circle cx="36" cy="36" r={r} fill="none" strokeWidth="8" className="stroke-t/10" />
      <motion.circle cx="36" cy="36" r={r} fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-or" strokeDasharray={C}
        initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - pct / 100) }} transition={{ duration: 0.9, ease: EASE_OUT }} />
    </svg>
  )
}

/* ── Create (staff only) ────────────────────────────────────────────────── */

type Duration = 'month' | 7 | 14 | 30
const DURATIONS: [Duration, string][] = [['month', 'Este mes'], [7, '7 días'], [14, '14 días'], [30, '30 días']]

function endOf(d: Duration, today: string) {
  if (d !== 'month') return addDaysISO(today, d - 1)
  const [y, m] = today.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  return addDaysISO(next, -1)
}

function CreateChallenge({ open, onClose, boxes, today }: { open: boolean; onClose: () => void; boxes: Box[]; today: string }) {
  const router = useRouter()
  const { fire } = useToast()
  const [catId, setCatId] = useState(CHALLENGE_EXERCISES[0].id)
  const [subIdx, setSubIdx] = useState(0)
  const [mov, setMov] = useState(CHALLENGE_EXERCISES[0].subs[0].items[0])
  const [target, setTarget] = useState(100)
  const cat = CHALLENGE_EXERCISES.find(c => c.id === catId) ?? CHALLENGE_EXERCISES[0]
  const sub = cat.subs[Math.min(subIdx, cat.subs.length - 1)]
  const [dur, setDur] = useState<Duration>('month')
  const [boxId, setBoxId] = useState(boxes[0]?.id ?? '')
  useEffect(() => { if (!boxes.some(b => b.id === boxId)) setBoxId(boxes[0]?.id ?? '') }, [boxes, boxId])
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const unit = unitOfExercise(mov)
  const name = cleanExercise(mov)
  const month = formatDateOnly(today, { month: 'long' })
  const what = `${target} ${unit === 'reps' ? '' : `${UNIT_WORD[unit] ?? unit} de `}${name}`
  const auto = dur === 'month' ? `Reto de ${month}: ${what}` : `${what} en ${dur} días`
  const targets = TARGETS[unit] ?? TARGETS.reps
  function pickExercise(m: string) {
    setMov(m)
    const t = TARGETS[unitOfExercise(m)] ?? TARGETS.reps
    if (!t.includes(target)) setTarget(t[1] ?? t[0])
  }

  async function save() {
    if (busy || !boxId) return
    setBusy(true)
    const { error } = await createClient().from('challenges').insert({
      box_id: boxId, title: (title.trim() || auto).slice(0, 80), movement: name, target, unit, starts_on: today, ends_on: endOf(dur, today),
    })
    setBusy(false)
    if (error) { fire(isMissingTable(error) ? 'Los retos todavía no están disponibles.' : friendlyError(error.message), 'error'); return }
    fire('Reto creado. Tu box ya lo ve en Liga.', 'pr')
    setTitle(''); onClose(); router.refresh()
  }

  const chip = (on: boolean) => cn('relative isolate flex-shrink-0 h-10 px-4 rounded-full text-[15px] font-medium', on ? 'text-t' : 'text-bg/75')
  return (
    <Modal open={open} onClose={onClose} title={<>Nuevo <span className="text-or">reto</span></>} subtitle="Todo tu box lo ve en Liga y puede sumarse.">
      <div className="rounded-[28px] bg-t text-bg p-4 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-1">
          {CHALLENGE_EXERCISES.map(c => (
            <button key={c.id} type="button" onClick={() => { setCatId(c.id); setSubIdx(0); pickExercise(c.subs[0].items[0]) }}
              className={cn(chip(catId === c.id), 'w-full px-2 whitespace-nowrap')}>
              {catId === c.id && <ActivePill layoutId="nc-cat" className="rounded-full bg-bg" />}{c.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {cat.subs.map((sb, k) => (
            <button key={sb.label} type="button" onClick={() => { setSubIdx(k); pickExercise(sb.items[0]) }}
              className={cn('relative isolate h-8 px-3 rounded-full text-[13px] font-semibold whitespace-nowrap', subIdx === k ? 'text-bg' : 'text-bg/60')}>
              {subIdx === k && <ActivePill layoutId="nc-sub" className="rounded-full bg-bg/15 ring-1 ring-inset ring-bg/30" />}{sb.label}
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={`${catId}-${subIdx}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
            className="flex flex-wrap gap-1">
            {sub.items.map(m => (
              <button key={m} type="button" onClick={() => pickExercise(m)} className={cn(chip(mov === m), 'whitespace-nowrap')}>
                {mov === m && <ActivePill layoutId="nc-mov" className="rounded-full bg-bg" />}{cleanExercise(m)}
              </button>
            ))}
          </motion.div>
        </AnimatePresence>
        <div className="h-px bg-bg/15" />
        <div className="grid grid-cols-4 gap-1">
          {DURATIONS.map(([d, l]) => (
            <button key={String(d)} type="button" onClick={() => setDur(d)} className={cn(chip(dur === d), 'w-full px-0 text-[13px] whitespace-nowrap')}>
              {dur === d && <ActivePill layoutId="nc-days" className="rounded-full bg-bg" />}{l}
            </button>
          ))}
        </div>
        <div className="-mx-4 px-4 flex gap-1 overflow-x-auto scrollbar-none">
          {targets.map(n => (
            <button key={n} type="button" onClick={() => setTarget(n)} className={cn(chip(target === n), 'tabular-nums min-w-[60px] whitespace-nowrap')}>
              {target === n && <ActivePill layoutId="nc-target" className="rounded-xl bg-bg" />}{n}
            </button>
          ))}
        </div>
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder={auto} aria-label="Nombre del reto" maxLength={80}
          className="h-11 px-4 rounded-full bg-bg/10 text-bg placeholder:text-bg/50 outline-none text-base sm:text-sm min-w-0" />
        {boxes.length > 1 && (
          <select value={boxId} onChange={e => setBoxId(e.target.value)} aria-label="Box" className="h-11 px-4 rounded-full bg-bg/10 text-bg outline-none text-sm">
            {boxes.map(b => <option key={b.id} value={b.id} className="bg-t text-bg">{b.name}</option>)}
          </select>
        )}
        <p className="text-center text-[15px] text-bg/80 text-pretty">{title.trim() || auto}. Hasta el {formatDateOnly(endOf(dur, today), { day: 'numeric', month: 'long' })}.</p>
        <button type="button" onClick={save} disabled={busy || !boxId} className="h-12 rounded-full bg-bg text-t font-semibold disabled:opacity-60 flex items-center justify-center gap-2">
          <Plus size={18} weight="bold" aria-hidden />{busy ? 'Creando…' : 'Crear reto'}
        </button>
      </div>
    </Modal>
  )
}
