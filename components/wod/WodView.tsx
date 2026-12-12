'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarClock, Users, Timer, Pencil, History, Dumbbell, Info } from '@/components/ui/icons'
import { DayStrip, SectionHeader, type StripDay } from '@/components/ui/kit'
import { BodyFigure } from '@/components/home/BodyFigure'
import { MUSCLE_LABEL, guideFor, youtubeThumb, type MuscleGroup } from '@/lib/utils/movement-guide'
import { formatDateOnly } from '@/lib/utils/dates'
import { createClient } from '@/lib/supabase/client'
import { rankResults } from '@/lib/utils/wod-ranking'
import { todayISO } from '@/lib/utils/dates'
import { WOD_TYPE_META } from '@/lib/utils/wod-types'

import { Topbar } from '@/components/layout/Topbar'
import { WodResultModal } from './WodResultModal'
import { WodLeaderboard } from './WodLeaderboard'
import { useToast } from '@/components/ui/Toast'
import type { Profile, DailyWod, Movement } from '@/lib/types/database'
import { MovementDetail } from '@/components/movements/MovementsView'
import { CheckinCard } from '@/components/wellness/CheckinCard'
import { LastTimeCard } from '@/components/wellness/LastTimeCard'
import type { LoadHistory } from '@/lib/utils/load-history'

interface Props {
  profile: Profile
  wod: any | null
  results: any[]
  myResult: any | null
  memberships: any[]
  maxes?: { name: string; valueLb: number }[]
  bumps?: Bump[] | null
  prefill?: { time?: string; rounds?: string }
  library?: Movement[]
  week?: StripDay[]
  selectedDate?: string
  today?: string
  boxParam?: string
  loadHistory?: LoadHistory
  askCheckin?: boolean
}

type Bump = { result_id: string; user_id: string }


const MAX_EDITS = 2

export function WodView({ profile, wod: initialWod, results: initialResults, memberships, maxes = [], bumps: initialBumps = [], prefill, library = [], week = [], selectedDate, today: todayProp, boxParam, loadHistory, askCheckin = false }: Props) {
  const [info, setInfo] = useState<Movement | null>(null)
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [wod, setWod]           = useState(initialWod)
  const [results, setResults]   = useState<any[]>(initialResults)
  const [resultModalOpen, setResultModalOpen] = useState(() => !!(prefill?.time || prefill?.rounds) && !initialResults.some(r => r.user_id === profile.id))
  const [justPublished, setJustPublished]     = useState(false)
  const [bumps, setBumps] = useState<Bump[] | null>(initialBumps)
  const { fire } = useToast()

  const ranked = useMemo(() => rankResults(results, wod?.type), [results, wod?.type])
  const myResult = results.find(r => r.user_id === profile.id) ?? null
  // Ids of the results on screen, so the realtime handler can ignore other WODs' reactions.
  const resultIds = useRef<Set<string>>(new Set())
  resultIds.current = new Set(results.map(r => r.id as string))

  async function reloadResults(wodId: string) {
    const { data } = await supabase
      .from('wod_results')
      .select('*, profiles(full_name, avatar_url)')
      .eq('daily_wod_id', wodId)
    setResults(data ?? [])
    const ids = (data ?? []).map((r: any) => r.id)
    if (ids.length === 0) { setBumps(prev => (prev === null ? null : [])); return }
    const { data: b, error } = await supabase.from('wod_result_bumps').select('result_id, user_id').in('result_id', ids)
    setBumps(error ? null : ((b ?? []) as Bump[]))
  }

  async function toggleBump(resultId: string) {
    if (!bumps) return
    const mine = bumps.some(b => b.result_id === resultId && b.user_id === profile.id)
    const prev = bumps
    // Optimistic: the tap feels instant, and we roll back if the server says no.
    setBumps(mine
      ? bumps.filter(b => !(b.result_id === resultId && b.user_id === profile.id))
      : [...bumps, { result_id: resultId, user_id: profile.id }])
    const { error } = mine
      ? await supabase.from('wod_result_bumps').delete().eq('result_id', resultId).eq('user_id', profile.id)
      : await supabase.from('wod_result_bumps').insert({ result_id: resultId, user_id: profile.id })
    if (error) { setBumps(prev); fire('No se pudo enviar. Inténtalo de nuevo.', 'error') }
  }

  useEffect(() => {
    const boxIds = memberships.map(m => m.box_id)
    if (boxIds.length === 0) return

    const channel = supabase.channel(`wod-realtime-${profile.id}`)

    channel.on('postgres_changes', {
      event: '*', schema: 'public', table: 'daily_wods',
      filter: `box_id=in.(${boxIds.join(',')})`,
    }, payload => {
      if (payload.eventType === 'DELETE') {
        // The coach removed the WOD that is on screen.
        if (wod?.id && (payload.old as any)?.id === wod.id) { setWod(null); setResults([]); router.refresh() }
        return
      }
      const next = payload.new as DailyWod
      // The coach hid the WOD that is on screen.
      if (wod?.id && next.id === wod.id && !next.is_live) { setWod(null); setResults([]); router.refresh(); return }
      // Ignore WODs programmed for other days and other boxes' WODs when one is already shown.
      if (selectedDate && selectedDate !== todayISO()) return
      if (!next.is_live || next.scheduled_for !== todayISO()) return
      if (wod?.id && next.id !== wod.id) return
      setWod((prev: any) => ({ ...prev, ...next }))
      setJustPublished(true)
      setTimeout(() => setJustPublished(false), 4000)
      reloadResults(next.id)
    })

    if (wod?.id) {
      channel.on('postgres_changes', {
        event: '*', schema: 'public', table: 'wod_results',
        filter: `daily_wod_id=eq.${wod.id}`,
      }, () => reloadResults(wod.id))
      channel.on('postgres_changes', {
        event: '*', schema: 'public', table: 'wod_result_bumps',
      }, payload => {
        const rid = ((payload.new as any)?.result_id ?? (payload.old as any)?.result_id) as string | undefined
        if (rid && !resultIds.current.has(rid)) return
        reloadResults(wod.id)
      })
    }

    channel.subscribe()
    return () => { supabase.removeChannel(channel) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberships, wod?.id])

  const movements = useMemo<any[]>(() => wod?.movements ?? [], [wod?.movements])
  const meta = wod ? WOD_TYPE_META[wod.type] : null
  const editsLeft = MAX_EDITS - (myResult?.edit_count ?? 0)
  const isToday = !selectedDate || selectedDate === (todayProp ?? todayISO())
  const timerHref = wod && wod.type !== 'strength'
    ? `/timer?mode=${wod.type}${wod.duration_mins ? `&mins=${wod.duration_mins}` : ''}&wod=${encodeURIComponent(wod.title)}`
    : null

  const parts = useMemo(() => splitParts(wod?.description ?? '', movements, wod?.type), [wod?.description, movements, wod?.type])
  const libraryOf = (name: string) => library.find(x => x.name.toLowerCase() === String(name ?? '').toLowerCase())
  // Muscle groups this WOD works, most frequent first.
  const muscles = useMemo(() => {
    const count = new Map<MuscleGroup, number>()
    for (const m of movements) for (const g of guideFor(String(m.name ?? ''), library.find(x => x.name.toLowerCase() === String(m.name ?? '').toLowerCase())?.category).muscles) count.set(g, (count.get(g) ?? 0) + 1)
    return Array.from(count.entries()).sort((x, y) => y[1] - x[1])
  }, [movements, library])

  const goDay = (d: string) => {
    const q = new URLSearchParams()
    if (d !== (todayProp ?? todayISO())) q.set('date', d)
    if (boxParam) q.set('box', boxParam)
    router.push(`/wod${q.toString() ? `?${q}` : ''}`)
  }
  const dayTitle = isToday ? 'Hoy' : (() => { const t = formatDateOnly(selectedDate ?? '', { weekday: 'long', day: 'numeric', month: 'short' }); return t.charAt(0).toUpperCase() + t.slice(1) })()

  return (
    <>
      <Topbar title="WOD" profile={profile} actions={
        <Link href="/wod/history" aria-label="Historial de WODs" title="Historial de WODs"
          className="size-10 grid place-items-center rounded-xl text-mu hover:text-t hover:bg-p2 transition-colors">
          <History size={18} aria-hidden />
        </Link>
      } />

      {justPublished && (
        <div className="fixed top-[70px] inset-x-0 flex justify-center z-50 px-4 animate-fade-up pointer-events-none" role="status">
          <div className="bg-t text-bg font-medium text-sm px-4 py-2 rounded-full">
            Tu coach actualizó el WOD
          </div>
        </div>
      )}

      <div className="p-4 lg:p-6 pb-[calc(60px+env(safe-area-inset-bottom)+24px)] lg:pb-6 flex flex-col gap-5 max-w-2xl lg:max-w-none 2xl:max-w-[1600px] lg:px-8 xl:px-10 mx-auto w-full">
        {askCheckin && isToday && <CheckinCard userId={profile.id} today={todayProp ?? todayISO()} />}
        {week.length > 0 && <DayStrip days={week} selected={selectedDate ?? week[0].date} onSelect={goDay} />}

        {!wod ? (
          <div className="rounded-2xl bg-p text-center py-14 px-5 flex flex-col items-center gap-3">
            <div className="size-14 rounded-2xl bg-p2 grid place-items-center text-mu">
              {memberships.length === 0 ? <Users size={26} aria-hidden /> : <CalendarClock size={26} aria-hidden />}
            </div>
            <h2 className="text-[22px] font-semibold tracking-tight">
              {memberships.length === 0 ? 'Aún no estás en un box' : isToday ? 'Sin WOD por ahora' : 'Sin WOD ese día'}
            </h2>
            <p className="text-mu text-sm max-w-xs text-pretty">
              {memberships.length === 0
                ? 'Pídele el código de invitación a tu coach para ver el WOD y competir en el leaderboard.'
                : isToday ? 'Tu coach aún no publica el WOD de hoy. Aparecerá aquí apenas lo haga, sin recargar.'
                : 'Tu box no publicó un WOD para este día.'}
            </p>
            {memberships.length === 0 ? (
              <Link href="/settings" className="mt-2 h-11 px-5 rounded-full bg-t text-bg font-medium text-sm grid place-items-center active:scale-[0.96] transition-transform">
                Ingresar código de box
              </Link>
            ) : isToday ? (
              <Link href="/timer" className="mt-2 h-11 px-5 rounded-full bg-p2 text-t font-medium text-sm grid place-items-center active:scale-[0.96] transition-transform">
                Abrir timer libre
              </Link>
            ) : (
              <button type="button" onClick={() => goDay(todayProp ?? todayISO())} className="mt-2 h-11 px-5 rounded-full bg-t text-bg font-medium text-sm active:scale-[0.96] transition-transform">
                Volver a hoy
              </button>
            )}
          </div>
        ) : (
          <div className="contents lg:grid lg:grid-cols-12 lg:gap-6 xl:gap-8 lg:items-start">
            <div className="contents lg:flex lg:flex-col lg:gap-5 lg:col-span-7">
            <section className="px-1">
              <div className="text-sm text-mu">{dayTitle}{wod.boxes?.name ? ` · ${wod.boxes.name}` : ''}</div>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                {meta && <span className="px-2 py-1 rounded-md bg-p2 text-xs">{meta.label}</span>}
                {wod.duration_mins && <span className="px-2 py-1 rounded-md bg-p2 text-xs tabular-nums">{wod.duration_mins} min</span>}
                {movements.length > 0 && <span className="px-2 py-1 rounded-md bg-p2 text-xs tabular-nums">{movements.length} {movements.length === 1 ? 'movimiento' : 'movimientos'}</span>}
              </div>
              <h2 className="text-[28px] lg:text-[40px] leading-tight font-semibold tracking-tight text-balance mt-3">{wod.title}</h2>
            </section>

            {parts.map(part => (
              <section key={part.key} className="flex flex-col gap-3">
                <SectionHeader title={part.label} />
                {part.text && <p className="text-mu text-sm leading-relaxed whitespace-pre-line px-1 text-pretty">{part.text}</p>}
                {part.movs.length > 0 && (
                  <ol className="rounded-2xl bg-p overflow-hidden divide-y divide-[var(--ln)]" aria-label={part.label}>
                    {part.movs.map(({ m, i }) => (
                      <MovRow key={i} m={m} i={i} lib={libraryOf(m.name)} onInfo={setInfo} />
                    ))}
                  </ol>
                )}
              </section>
            ))}

            {loadHistory && (
              <LastTimeCard movements={movements} categoryOf={n => libraryOf(n)?.category} maxes={maxes} history={loadHistory}
                unit={profile.preferred_unit ?? 'kg'} date={wod.scheduled_for ?? selectedDate ?? todayISO()} />
            )}

            <YourNumbers movements={movements} maxes={maxes} unit={profile.preferred_unit ?? 'kg'} />

            {muscles.length > 0 && (
              <section className="flex flex-col gap-3">
                <SectionHeader title="Músculos" />
                <div className="-mx-4 px-4 lg:mx-0 lg:px-0 flex gap-3 overflow-x-auto lg:overflow-visible lg:grid lg:grid-cols-4 xl:grid-cols-5 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {muscles.map(([g, n]) => (
                    <div key={g} className="snap-start flex-shrink-0 w-[132px] lg:w-auto rounded-2xl bg-p p-3 flex flex-col items-center">
                      <BodyFigure group={g} className="h-24 w-auto text-bl" />
                      <div className="text-[15px] font-medium mt-2">{MUSCLE_LABEL[g]}</div>
                      <div className="text-xs text-mu">{n} {n === 1 ? 'movimiento' : 'movimientos'}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            </div>

            <div className="contents lg:flex lg:flex-col lg:gap-5 lg:col-span-5 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1">
            {myResult && (
              <div className="rounded-2xl bg-p p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-mu">Tu resultado</div>
                  <div className="text-[30px] leading-none tabular-nums mt-1">{myResult.result_value}</div>
                </div>
                <span className="px-2 py-1 rounded-md bg-p2 text-xs uppercase">{myResult.rx_level}</span>
              </div>
            )}

            {isToday && (!myResult || editsLeft > 0) && (
              <div className="sticky z-20 bottom-[calc(72px+env(safe-area-inset-bottom))] lg:static flex gap-2.5">
                {!myResult && timerHref && (
                  <Link href={timerHref} aria-label="Empezar con timer"
                    className="h-14 px-5 rounded-full bg-p2 text-t font-medium grid grid-flow-col place-items-center gap-2 shadow-lg active:scale-[0.96] transition-transform">
                    <Timer size={18} aria-hidden /> Timer
                  </Link>
                )}
                <button type="button" onClick={() => setResultModalOpen(true)}
                  className="flex-1 h-14 rounded-full bg-t text-bg font-semibold text-base shadow-lg flex items-center justify-center gap-2 active:scale-[0.96] transition-transform">
                  {myResult
                    ? <><Pencil size={16} aria-hidden /> Corregir resultado · {editsLeft} {editsLeft === 1 ? 'cambio' : 'cambios'}</>
                    : 'Registrar resultado'}
                </button>
              </div>
            )}

            <WodLeaderboard results={ranked} currentUserId={profile.id} bumps={bumps} onBump={toggleBump} />
            </div>
          </div>
        )}
      </div>

      {resultModalOpen && wod && (
        <WodResultModal
          wod={wod}
          profile={profile}
          existingResult={myResult ?? undefined}
          prefill={prefill}
          onClose={() => setResultModalOpen(false)}
          onSaved={() => {
            setResultModalOpen(false); reloadResults(wod.id); router.refresh()
            fire(myResult ? 'Resultado corregido' : 'Resultado registrado. ¡Bien hecho!', 'pr')
          }}
        />
      )}
      <MovementDetail movement={info} onClose={() => setInfo(null)} unit={profile.preferred_unit ?? 'kg'}
        records={info ? maxes.filter(x => x.name === info.name).map(x => ({ metric: '1rm', valueLb: x.valueLb })) : []} />
    </>
  )
}

const PERCENTS = [60, 70, 80, 90]

/** Today's lifts matched against the athlete's 1RMs, with quick working percentages. */
function YourNumbers({ movements, maxes, unit }: { movements: any[]; maxes: { name: string; valueLb: number }[]; unit: 'kg' | 'lb' }) {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
  const matches = movements
    .map(m => {
      const name = norm(m.name ?? '')
      const max = maxes.find(x => { const n = norm(x.name); return name && (name.includes(n) || n.includes(name)) })
      return max ? { label: max.name, valueLb: max.valueLb } : null
    })
    .filter((m, i, arr): m is { label: string; valueLb: number } => !!m && arr.findIndex(x => x?.label === m.label) === i)

  if (matches.length === 0) return null

  const toUnit = (lb: number) => {
    const v = unit === 'kg' ? lb * 0.453592 : lb
    // Round to what you can actually load: 0.5 kg / 1 lb steps.
    return unit === 'kg' ? Math.round(v * 2) / 2 : Math.round(v)
  }

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader title="Tus números" />
      <ul className="rounded-2xl bg-p p-4 flex flex-col gap-4">
        {matches.map(m => (
          <li key={m.label}>
            <div className="flex items-baseline justify-between gap-3 mb-2">
              <span className="text-[16px] font-medium truncate flex items-center gap-2"><Dumbbell size={16} className="text-mu flex-shrink-0" aria-hidden />{m.label}</span>
              <span className="text-sm text-mu tabular-nums">1RM <span className="text-t">{toUnit(m.valueLb)}</span> {unit}</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {PERCENTS.map(p => (
                <div key={p} className="rounded-xl bg-p2 py-2 text-center">
                  <div className="text-xs text-mu">{p}%</div>
                  <div className="text-[19px] tabular-nums leading-tight">{toUnit(m.valueLb * p / 100)}</div>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

type PartKey = 'focus' | 'skill' | 'wod'
interface WodPart { key: PartKey; label: string; text: string; movs: { m: any; i: number }[] }

const PART_LABEL: Record<PartKey, string> = { focus: 'Enfoque / trabajo inicial', skill: 'Trabajo intermedio / skill', wod: 'WOD del día' }
const HEADER_RE = new RegExp('^\\s*(enfoque|foco|trabajo inicial|fuerza|strength|skill|t[eé]cnica|trabajo intermedio|intermedio|accesorio|wod|metcon|wod del d[ií]a)\\s*[:–-]\\s*(.*)$', 'i')
const keyOf = (h: string): PartKey => {
  const t = h.toLowerCase()
  if (/enfoque|foco|inicial|fuerza|strength/.test(t)) return 'focus'
  if (/skill|t[eé]cnica|intermedio|accesorio/.test(t)) return 'skill'
  return 'wod'
}

/** The coach writes one description and one movement list. Parts are read from "Fuerza: …" style headers in the description and an optional `section` on each movement. */
function splitParts(description: string, movements: any[], type?: string): WodPart[] {
  const text: Record<PartKey, string[]> = { focus: [], skill: [], wod: [] }
  let cur: PartKey = 'wod'
  for (const line of description.split(/\r?\n/)) {
    const h = HEADER_RE.exec(line)
    if (h) { cur = keyOf(h[1]); if (h[2].trim()) text[cur].push(h[2].trim()) } else if (line.trim()) text[cur].push(line.trim())
  }
  const movs: Record<PartKey, { m: any; i: number }[]> = { focus: [], skill: [], wod: [] }
  movements.forEach((m, i) => {
    const s = String(m?.section ?? '').toLowerCase()
    movs[s ? keyOf(s) : 'wod'].push({ m, i })
  })
  const keys = (['focus', 'skill', 'wod'] as PartKey[]).filter(k => text[k].length > 0 || movs[k].length > 0)
  void type
  return keys.map(k => ({ key: k, label: keys.length === 1 ? PART_LABEL.wod : PART_LABEL[k], text: text[k].join('\n'), movs: movs[k] }))
}

function MovRow({ m, i, lib, onInfo }: { m: any; i: number; lib?: Movement; onInfo: (m: Movement) => void }) {
  const thumb = youtubeThumb(lib?.video_url)
  const sets = Math.max(1, Math.min(8, Number(m.sets) || 1))
  const reps = String(m.reps ?? '').trim()
  const line = `${reps}${reps && /^\d+$/.test(reps) ? ' reps' : ''}${m.weight ? `${reps ? ' · ' : ''}${m.weight}` : ''}`
  const initials = String(m.name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()
  return (
    <li key={i}>
      <button type="button" onClick={() => onInfo(lib ?? { id: `wod-${i}`, name: m.name, category: 'weightlifting', description: null, video_url: null })}
        className="w-full text-left flex items-start gap-3.5 p-4 hover:bg-p2 transition-colors" aria-label={`${m.name}: cómo se hace`}>
        {thumb
          ? <img src={thumb} alt="" width={48} height={48} className="size-12 rounded-xl object-cover flex-shrink-0 bg-p2" />
          : <span className="size-12 rounded-xl bg-p2 grid place-items-center text-sm text-mu flex-shrink-0 tracking-wide">{initials}</span>}
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-medium truncate">{m.name}</span>
          {sets > 1 ? (
            <span className="flex flex-col gap-1 mt-1.5">
              {Array.from({ length: sets }, (_, k) => (
                <span key={k} className="flex items-center gap-2 text-sm text-mu">
                  <span className="size-5 rounded-full bg-p2 grid place-items-center text-[11px] tabular-nums text-t/80">{k + 1}</span>
                  <span className="tabular-nums">{line || '—'}</span>
                </span>
              ))}
            </span>
          ) : line ? <span className="block text-sm text-mu mt-0.5 tabular-nums">{line}</span> : null}
        </span>
        <Info size={16} className="text-fa flex-shrink-0 mt-1" aria-hidden />
      </button>
    </li>
  )
}
