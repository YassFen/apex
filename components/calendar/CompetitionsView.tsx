'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'motion/react'
import { Trophy, Medal, CaretRight, Plus, TrendUp, TrendDown, Trash2, Pencil } from '@/components/ui/icons'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { createClient } from '@/lib/supabase/client'
import { inputCls, labelCls } from '@/components/ui/Field'
import { AnimatedNumber, EASE_OUT, Reveal } from '@/components/ui/motion'
import { formatDateOnly } from '@/lib/utils/dates'
import { EVENT_KIND_LABEL, type EventKind } from '@/lib/utils/readiness'
import { cn } from '@/lib/utils/cn'
import type { Profile } from '@/lib/types/database'

export interface CompEntry {
  id: string; name: string; kind: EventKind; date: string; location: string | null; division: string
  category: 'm' | 'f'; personal: boolean
  place: number | null; field: number | null
  workouts: { id: string; title: string; value: string | null; place: number | null }[]
}

/** Top-% standing: 1st of 100 → 99, 50th of 100 → 50. Higher is better. */
const percentile = (place: number, field: number) => Math.round(((field - place) / Math.max(1, field - 1)) * 100)

export function CompetitionsView({ profile, entries, today, missingResults }: { profile: Profile; entries: CompEntry[]; today: string; missingResults: boolean }) {
  const [editing, setEditing] = useState<CompEntry | 'new' | null>(null)
  const [query, setQuery] = useState('')
  const [year, setYear] = useState('')
  const years = Array.from(new Set(entries.map(e => e.date.slice(0, 4)))).sort().reverse()
  const past = entries.filter(e => e.date <= today)
  const upcoming = entries.filter(e => e.date > today)
  // Table filters (PC only): search by name or place, and by year.
  const tableRows = entries
    .filter(e => (!year || e.date.startsWith(year)) && (!query.trim() || `${e.name} ${e.location ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a, b) => b.date.localeCompare(a.date))
  const ranked = past.filter(e => e.place && e.field).sort((a, b) => a.date.localeCompare(b.date))
  const series = ranked.map(e => ({ date: e.date, name: e.name, pct: percentile(e.place as number, e.field as number) }))
  const best = past.filter(e => e.place).sort((a, b) => (a.place as number) - (b.place as number))[0]
  const trend = series.length >= 2 ? series[series.length - 1].pct - series[series.length - 2].pct : null
  const podiums = past.filter(e => e.place && e.place <= 3).length

  return (
    <>
      <Topbar title="Competencias" profile={profile} actions={
        <button type="button" onClick={() => setEditing('new')} aria-label="Agregar competencia" className="size-10 rounded-full bg-ac text-onac grid place-items-center active:scale-95 transition">
          <Plus size={20} weight="bold" />
        </button>
      } />
      <div className="p-4 lg:p-6 lg:px-8 xl:px-10 flex flex-col gap-4 max-w-3xl lg:max-w-none 2xl:max-w-[1600px] w-full mx-auto">
        {missingResults && <p className="text-mu text-xs px-1">Los resultados por workout estarán disponibles muy pronto.</p>}

        <div className="grid grid-cols-3 gap-3 lg:gap-1 lg:rounded-2xl lg:overflow-hidden stagger">
          <Stat label="Competencias" value={past.length} />
          <Stat label="Podios" value={podiums} tone="text-ac" />
          <Stat label="Mejor puesto" value={best?.place ?? null} prefix="#" />
        </div>

        {series.length >= 2 && (
          <Reveal>
            <Card>
              <div className="flex items-start justify-between mb-1">
                <div>
                  <h2 className="font-semibold">Tu progreso</h2>
                  <p className="text-mu text-sm">Qué tan arriba terminaste en cada competencia (100 = primero).</p>
                </div>
                {trend !== null && (
                  <span className={cn('inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold', trend >= 0 ? 'bg-gr/15 text-gr' : 'bg-rd/15 text-rd')}>
                    {trend >= 0 ? <TrendUp size={14} weight="bold" /> : <TrendDown size={14} weight="bold" />}{trend >= 0 ? '+' : ''}{trend}
                  </span>
                )}
              </div>
              <ProgressChart series={series} />
            </Card>
          </Reveal>
        )}

        {entries.length > 0 && (
          <section className="hidden lg:flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar competencia o lugar" aria-label="Buscar competencia o lugar"
                className="flex-1 h-11 rounded-xl bg-p px-4 text-sm outline-none placeholder:text-fa focus:bg-p2" />
              <select value={year} onChange={e => setYear(e.target.value)} aria-label="Año" className="h-11 rounded-xl bg-p px-3 text-sm outline-none">
                <option value="">Todos los años</option>
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
              <button type="button" onClick={() => setEditing('new')} className="h-11 px-5 rounded-full bg-t text-bg text-sm font-semibold">Agregar competencia</button>
            </div>
            <div className="rounded-2xl bg-p overflow-hidden">
              <table className="w-full text-sm">
                <caption className="sr-only">Competencias</caption>
                <thead>
                  <tr className="text-xs text-mu text-left">
                    <th scope="col" className="font-medium px-4 py-3">Competencia</th>
                    <th scope="col" className="font-medium px-4 py-3">Fecha</th>
                    <th scope="col" className="font-medium px-4 py-3">Lugar</th>
                    <th scope="col" className="font-medium px-4 py-3">División</th>
                    <th scope="col" className="font-medium px-4 py-3 text-right">Puesto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ln)]">
                  {tableRows.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-mu">Nada con este filtro.</td></tr>}
                  {tableRows.map(e => (
                    <tr key={e.id} className="hover:bg-p2 transition-colors">
                      <td className="px-4 py-3 font-medium">
                        {e.personal
                          ? <button type="button" onClick={() => setEditing(e)} className="text-left hover:underline">{e.name}</button>
                          : <Link href={`/calendar/event/${e.id}`} className="hover:underline">{e.name}</Link>}
                      </td>
                      <td className="px-4 py-3 text-mu tabular-nums">{formatDateOnly(e.date, { day: 'numeric', month: 'short', year: 'numeric' })}{e.date > today ? ' · próxima' : ''}</td>
                      <td className="px-4 py-3 text-mu">{e.location ?? '—'}</td>
                      <td className="px-4 py-3 text-mu">{DIV_LABEL[e.division] ?? e.division.toUpperCase()} {e.category === 'f' ? 'F' : 'M'}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{e.place ? `#${e.place}${e.field ? ` de ${e.field}` : ''}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {upcoming.length > 0 && (
          <section className="lg:hidden">
            <h2 className="text-[13px] text-mu font-medium px-1 mb-2">Próximas</h2>
            <ul className="flex flex-col gap-2 stagger">
              {upcoming.map(e => <EntryRow key={e.id} e={e} onEdit={setEditing} />)}
            </ul>
          </section>
        )}

        <section className={entries.length > 0 ? 'lg:hidden' : undefined}>
          <h2 className="text-[13px] text-mu font-medium px-1 mb-2">Historial</h2>
          {past.length === 0 ? (
            <Card className="text-center py-10 flex flex-col items-center gap-3">
              <span className="size-14 rounded-2xl bg-rd/15 text-rd grid place-items-center"><Trophy size={26} weight="duotone" /></span>
              <div className="font-semibold">Aún no tienes competencias registradas</div>
              <p className="text-mu text-sm max-w-xs">Agrega un torneo con su fecha, tu categoría, cada evento con su resultado y tu puesto final.</p>
              <button type="button" onClick={() => setEditing('new')} className="h-11 px-5 rounded-full bg-t text-bg font-semibold text-sm">Agregar competencia</button>
            </Card>
          ) : (
            <ul className="flex flex-col gap-2 stagger">
              {past.map(e => <EntryRow key={e.id} e={e} expanded onEdit={setEditing} />)}
            </ul>
          )}
        </section>
      </div>
      {editing && <CompetitionEditor key={editing === 'new' ? 'new' : editing.id} entry={editing === 'new' ? null : editing} userId={profile.id} today={today} onClose={() => setEditing(null)} />}
    </>
  )
}

function Stat({ label, value, tone, prefix = '' }: { label: string; value: number | null; tone?: string; prefix?: string }) {
  return (
    <Card padding={false} className="p-4">
      <div className={cn('font-display text-3xl font-bold tabular-nums leading-none tracking-tight', tone)}>
        {value === null ? '—' : <>{prefix}<AnimatedNumber value={value} /></>}
      </div>
      <div className="text-xs text-mu mt-1.5">{label}</div>
    </Card>
  )
}

const DIV_LABEL: Record<string, string> = { rx: 'RX', scaled: 'Scaled', masters: 'Master', teens: 'Teens' }

function EntryRow({ e, expanded, onEdit }: { e: CompEntry; expanded?: boolean; onEdit: (e: CompEntry) => void }) {
  const body = (
    <>
      <div className="flex items-center gap-3">
        <span className={cn('size-12 rounded-2xl grid place-items-center flex-shrink-0',
          e.place && e.place <= 3 ? 'bg-ac/15 text-ac' : 'bg-p2 text-mu')}>
          {e.place ? <span className="font-display font-bold text-lg">#{e.place}</span> : <Medal size={22} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold truncate">{e.name}</span>
          <span className="block text-mu text-xs truncate">
            {formatDateOnly(e.date, { day: 'numeric', month: 'short', year: 'numeric' })}{e.location ? ` · ${e.location}` : ''} · {DIV_LABEL[e.division] ?? e.division.toUpperCase()} {e.category === 'f' ? 'F' : 'M'}
            {e.place && e.field ? ` · ${e.place} de ${e.field}` : ''}
          </span>
        </span>
        {e.personal ? <Pencil size={16} className="text-fa" aria-hidden /> : <CaretRight size={16} className="text-fa" />}
      </div>
      {expanded && e.workouts.some(w => w.value) && (
        <div className="flex gap-1.5 overflow-x-auto scrollbar-none mt-3 -mx-1 px-1">
          {e.workouts.filter(w => w.value).map((w, i) => (
            <span key={i} className="flex-shrink-0 px-3 py-2 rounded-xl bg-p2 text-xs">
              <span className="block text-mu truncate max-w-[120px]">{w.title}</span>
              <span className="block font-display font-bold text-sm">{w.value}{w.place ? <span className="text-mu font-normal"> · #{w.place}</span> : null}</span>
            </span>
          ))}
        </div>
      )}
    </>
  )
  return (
    <li>
      {e.personal
        ? <button type="button" onClick={() => onEdit(e)} aria-label={`Editar ${e.name}`} className="tap-card block w-full text-left p-4 rounded-[20px] bg-p hover:bg-p2">{body}</button>
        : <Link href={`/calendar/event/${e.id}`} className="tap-card block p-4 rounded-[20px] bg-p hover:bg-p2">{body}</Link>}
    </li>
  )
}

interface Row { id?: string; title: string; value: string; place: string }
const DIVISIONS: [string, string][] = [['rx', 'RX'], ['scaled', 'Scaled'], ['masters', 'Master'], ['teens', 'Teens']]
const numOrNull = (t: string) => { const n = parseInt(t, 10); return Number.isFinite(n) && n > 0 ? n : null }

/** Add, edit or delete a personal competition: events with box_id null, my participation and my results per event. */
function CompetitionEditor({ entry, userId, today, onClose }: { entry: CompEntry | null; userId: string; today: string; onClose: () => void }) {
  const router = useRouter()
  const { fire } = useToast()
  const [supabase] = useState(() => createClient())
  const [name, setName] = useState(entry?.name ?? '')
  const [date, setDate] = useState(entry?.date ?? today)
  const [location, setLocation] = useState(entry?.location ?? '')
  const [division, setDivision] = useState(entry?.division ?? 'rx')
  const [category, setCategory] = useState<'m' | 'f'>(entry?.category ?? 'm')
  const [place, setPlace] = useState(entry?.place ? String(entry.place) : '')
  const [field, setField] = useState(entry?.field ? String(entry.field) : '')
  const [rows, setRows] = useState<Row[]>(() => (entry?.workouts ?? []).map(w => ({ id: w.id, title: w.title, value: w.value ?? '', place: w.place ? String(w.place) : '' })))
  const [busy, setBusy] = useState(false)
  const [askDelete, setAskDelete] = useState(false)

  const setRow = (i: number, patch: Partial<Row>) => setRows(r => r.map((x, k) => (k === i ? { ...x, ...patch } : x)))

  async function save() {
    if (!name.trim()) { fire('Escribe el nombre del torneo.', 'error'); return }
    if (!date) { fire('Elige la fecha.', 'error'); return }
    setBusy(true)
    try {
      let eventId = entry?.id ?? ''
      const base = { name: name.trim().slice(0, 120), starts_on: date, location: location.trim() || null }
      if (entry) {
        const { error } = await supabase.from('events').update(base).eq('id', entry.id)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('events').insert({ ...base, kind: 'competencia', box_id: null }).select('id').single()
        if (error || !data) throw error ?? new Error('no id')
        eventId = (data as { id: string }).id
      }
      const part = { event_id: eventId, user_id: userId, category, division, final_place: numOrNull(place), field_size: numOrNull(field) }
      let pe = (await supabase.from('event_participants').upsert(part, { onConflict: 'event_id,user_id' })).error
      if (pe) {
        const { final_place: _fp, field_size: _fs, ...lite } = part
        void _fp; void _fs
        pe = (await supabase.from('event_participants').upsert(lite, { onConflict: 'event_id,user_id' })).error
      }
      if (pe) throw pe

      // Events of the tournament: drop the ones removed, update or add the rest, then my result in each.
      const keep = rows.filter(r => r.title.trim() || r.value.trim())
      const gone = (entry?.workouts ?? []).filter(w => !keep.some(r => r.id === w.id))
      for (const w of gone) await supabase.from('event_workouts').delete().eq('id', w.id)
      let failedResults = false
      for (let i = 0; i < keep.length; i++) {
        const r = keep[i]
        const title = (r.title.trim() || `Evento ${i + 1}`).slice(0, 120)
        let wid = r.id
        if (wid) {
          const { error } = await supabase.from('event_workouts').update({ title, position: i }).eq('id', wid)
          if (error) throw error
        } else {
          const { data, error } = await supabase.from('event_workouts').insert({ event_id: eventId, title, position: i }).select('id').single()
          if (error || !data) throw error ?? new Error('no id')
          wid = (data as { id: string }).id
        }
        if (r.value.trim()) {
          const { error } = await supabase.from('event_results')
            .upsert({ workout_id: wid, event_id: eventId, user_id: userId, result_value: r.value.trim().slice(0, 60), place: numOrNull(r.place) }, { onConflict: 'workout_id,user_id' })
          if (error) failedResults = true
        } else {
          await supabase.from('event_results').delete().eq('workout_id', wid).eq('user_id', userId)
        }
      }
      fire(failedResults ? 'Guardado, pero no se pudieron guardar algunos resultados.' : entry ? 'Competencia actualizada' : 'Competencia agregada', failedResults ? 'info' : 'ok')
      router.refresh()
      onClose()
    } catch {
      fire('No se pudo guardar. Inténtalo de nuevo.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!entry) return
    setBusy(true)
    const { error } = await supabase.from('events').delete().eq('id', entry.id)
    setBusy(false)
    if (error) { fire('No se pudo eliminar. Inténtalo de nuevo.', 'error'); return }
    fire('Competencia eliminada', 'ok')
    setAskDelete(false)
    router.refresh()
    onClose()
  }

  const chip = (on: boolean) => cn('min-h-[44px] px-4 rounded-full text-sm font-semibold', on ? 'bg-ac text-onac' : 'bg-p2 text-mu hover:text-t')

  return (
    <>
      <Modal open onClose={onClose} title={entry ? 'Editar competencia' : 'Agregar competencia'}>
        <div className="flex flex-col gap-4 mt-2 max-h-[65vh] overflow-y-auto overflow-x-hidden -mx-1 px-1">
          <div>
            <label htmlFor="cmp-name" className={labelCls}>Nombre del torneo</label>
            <input id="cmp-name" value={name} onChange={e => setName(e.target.value)} maxLength={120} placeholder="Ej: Sudamericano de Cross" className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label htmlFor="cmp-date" className={labelCls}>Fecha</label>
              <input id="cmp-date" type="date" value={date} onChange={e => setDate(e.target.value)} className={inputCls} />
            </div>
            <div className="min-w-0">
              <label htmlFor="cmp-loc" className={labelCls}>Lugar o ciudad</label>
              <input id="cmp-loc" value={location} onChange={e => setLocation(e.target.value)} maxLength={160} placeholder="Santiago" className={inputCls} />
            </div>
          </div>
          <div>
            <span className={labelCls}>Categoría</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Categoría">
              {DIVISIONS.map(([v, l]) => <button key={v} type="button" aria-pressed={division === v} onClick={() => setDivision(v)} className={chip(division === v)}>{l}</button>)}
            </div>
            <div className="flex gap-1.5 mt-2" role="group" aria-label="Rama">
              {([['m', 'Masculino'], ['f', 'Femenino']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={category === v} onClick={() => setCategory(v)} className={chip(category === v)}>{l}</button>)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label htmlFor="cmp-place" className={labelCls}>Puesto final</label>
              <input id="cmp-place" inputMode="numeric" value={place} onChange={e => setPlace(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="Ej: 4" className={inputCls} />
            </div>
            <div className="min-w-0">
              <label htmlFor="cmp-field" className={labelCls}>Participantes</label>
              <input id="cmp-field" inputMode="numeric" value={field} onChange={e => setField(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="Ej: 60" className={inputCls} />
            </div>
          </div>
          <div>
            <span className={labelCls}>Eventos y tu resultado</span>
            <ul className="flex flex-col gap-2">
              {rows.map((r, i) => (
                <li key={r.id ?? `n${i}`} className="rounded-2xl bg-p2 p-3 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <input value={r.title} onChange={e => setRow(i, { title: e.target.value })} maxLength={120} placeholder={`Evento ${i + 1}`} aria-label={`Nombre del evento ${i + 1}`}
                      className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-p3 text-base sm:text-sm outline-none" />
                    <button type="button" onClick={() => setRows(x => x.filter((_, k) => k !== i))} aria-label={`Quitar evento ${i + 1}`}
                      className="size-11 flex-shrink-0 rounded-full grid place-items-center text-mu hover:text-rd"><Trash2 size={18} aria-hidden /></button>
                  </div>
                  <div className="grid grid-cols-[1fr_88px] gap-2">
                    <input value={r.value} onChange={e => setRow(i, { value: e.target.value })} maxLength={60} placeholder="Resultado (ej: 4:32 o 120 kg)" aria-label={`Resultado del evento ${i + 1}`}
                      className="min-w-0 h-11 px-3 rounded-xl bg-p3 text-base sm:text-sm outline-none" />
                    <input inputMode="numeric" value={r.place} onChange={e => setRow(i, { place: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="Puesto" aria-label={`Puesto en el evento ${i + 1}`}
                      className="min-w-0 h-11 px-3 rounded-xl bg-p3 text-base sm:text-sm outline-none" />
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setRows(r => [...r, { title: '', value: '', place: '' }])}
              className="mt-2 w-full min-h-[44px] rounded-full bg-p2 text-sm font-semibold inline-flex items-center justify-center gap-1.5">
              <Plus size={16} weight="bold" aria-hidden /> Agregar evento
            </button>
          </div>
          {entry && (
            <button type="button" onClick={() => setAskDelete(true)} className="min-h-[44px] rounded-full text-rd text-sm font-semibold inline-flex items-center justify-center gap-1.5">
              <Trash2 size={16} aria-hidden /> Eliminar competencia
            </button>
          )}
        </div>
        <ModalActions secondary="Cancelar" primary="Guardar" onSecondary={onClose} onPrimary={save} busy={busy} />
      </Modal>
      <ConfirmDialog open={askDelete} danger busy={busy} title="¿Eliminar esta competencia?" body="Se borran también sus eventos y tus resultados. No se puede deshacer."
        confirmLabel="Eliminar" onConfirm={remove} onClose={() => setAskDelete(false)} />
    </>
  )
}

function ProgressChart({ series }: { series: { date: string; name: string; pct: number }[] }) {
  const W = 320, H = 140, P = 14
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, series.length - 1)
  const y = (v: number) => H - P - (v / 100) * (H - 2 * P)
  const d = series.map((s, i) => `${i ? 'L' : 'M'}${x(i)},${y(s.pct)}`).join(' ')
  const area = `${d} L${x(series.length - 1)},${H - P} L${x(0)},${H - P} Z`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto mt-3" role="img" aria-label="Progreso entre competencias">
      <defs>
        <linearGradient id="cmp-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" className="[stop-color:rgb(var(--c-ac))]" stopOpacity="0.35" />
          <stop offset="1" className="[stop-color:rgb(var(--c-ac))]" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[25, 50, 75].map(v => <line key={v} x1={P} x2={W - P} y1={y(v)} y2={y(v)} className="stroke-t/10" strokeDasharray="3 4" />)}
      <motion.path d={area} fill="url(#cmp-fill)" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.8 }} />
      <motion.path d={d} fill="none" className="stroke-ac" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.1, ease: EASE_OUT }} />
      {series.map((s, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(s.pct)} r="5" className="fill-p stroke-ac" strokeWidth="3" />
          <text x={x(i)} y={y(s.pct) - 10} textAnchor="middle" className="fill-t text-[10px] font-bold">{s.pct}</text>
        </g>
      ))}
    </svg>
  )
}
