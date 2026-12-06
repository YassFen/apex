import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { addDaysISO, todayISO } from '@/lib/utils/dates'
import { WEEKDAYS_SHORT } from '@/lib/utils/schedule'
import { redirect } from 'next/navigation'
import { WodView } from '@/components/wod/WodView'
import { toPastLifts, toPrEntries, type LoadHistory } from '@/lib/utils/load-history'
import { shouldAskCheckin } from '@/components/wellness/data'
import type { Profile } from '@/lib/types/database'

export default async function WodPage({ searchParams }: { searchParams: Promise<{ box?: string; time?: string; rounds?: string; date?: string }> }) {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')

  const p = await getProfile(user.id)
  const profile = p as Profile | null
  if (!profile) redirect('/auth/login')

  const { data: memberships } = await supabase
    .from('box_members')
    .select('*, boxes(id, name, slug)')
    .eq('user_id', user.id)
    .eq('is_active', true)

  const boxIds = ((memberships ?? []) as any[]).map((m: any) => m.box_id as string)
  const today = todayISO()

  // One WOD per box and day. With several boxes: ?box= picks one, else the one I logged, else the first.
  const { box: boxParam, time: timeParam, rounds: roundsParam, date: dateParam } = await searchParams
  // ?date= shows a past day (never a future one). The strip always shows that day's Mon-Sun week.
  const selected = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && dateParam <= today ? dateParam : today
  const dow = new Date(`${selected}T12:00:00Z`).getUTCDay()
  const weekStart = addDaysISO(selected, -((dow + 6) % 7))
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i))
  const { data: dailyWods } = boxIds.length > 0
    ? await supabase
        .from('daily_wods')
        .select('*, boxes(name)')
        .in('box_id', boxIds)
        .eq('scheduled_for', selected)
        .eq('is_live', true)
        .order('published_at', { ascending: false })
        .limit(20)
    : { data: [] as any[] }
  const todays = ((dailyWods ?? []) as any[])
  const wanted = boxParam ? todays.filter(w => w.box_id === boxParam) : todays
  const { data: myToday } = wanted.length > 1
    ? await supabase.from('wod_results').select('daily_wod_id').eq('user_id', user.id).in('daily_wod_id', wanted.map(w => w.id))
    : { data: [] as any[] }
  const logged = new Set(((myToday ?? []) as any[]).map(r => r.daily_wod_id as string))
  const wod = wanted.find(w => logged.has(w.id)) ?? wanted[0] ?? todays[0] ?? null

  // Week strip: one ring per day = did I log that day's WOD(s).
  const { data: weekWods } = boxIds.length > 0
    ? await supabase.from('daily_wods').select('id, scheduled_for').in('box_id', boxIds).eq('is_live', true)
        .gte('scheduled_for', weekStart).lte('scheduled_for', weekDates[6] < today ? weekDates[6] : today).limit(60)
    : { data: [] as any[] }
  const weekList = (weekWods ?? []) as any[]
  const { data: weekMine } = weekList.length > 0
    ? await supabase.from('wod_results').select('daily_wod_id').eq('user_id', user.id).in('daily_wod_id', weekList.map(w => w.id))
    : { data: [] as any[] }
  const doneIds = new Set(((weekMine ?? []) as any[]).map(r => r.daily_wod_id as string))
  const week = weekDates.map(d => {
    const day = weekList.filter(w => w.scheduled_for === d)
    const done = day.filter(w => doneIds.has(w.id)).length
    return {
      date: d, num: Number(d.slice(8)), label: WEEKDAYS_SHORT[new Date(`${d}T12:00:00Z`).getUTCDay()],
      progress: day.length ? done / day.length : 0, dot: day.length > 0, disabled: d > today,
    }
  })

  // The timer links here with the finished time or rounds, to prefill the result.
  const prefill = {
    time: timeParam && /^\d{1,3}:[0-5]\d$/.test(timeParam) ? timeParam : undefined,
    rounds: roundsParam && /^\d{1,4}$/.test(roundsParam) ? roundsParam : undefined,
  }

  let results: any[] = []
  if (wod) {
    const { data } = await supabase
      .from('wod_results')
      .select('*, profiles(full_name, avatar_url)')
      .eq('daily_wod_id', wod.id)
    results = (data ?? []) as any[]
  }

  const myResult = results.find((r: any) => r.user_id === user.id) ?? null

  // "Fuego" reactions. null = table not created yet (migration 005), so the UI hides them.
  let bumps: { result_id: string; user_id: string }[] | null = []
  if (results.length > 0) {
    const { data, error } = await supabase
      .from('wod_result_bumps')
      .select('result_id, user_id')
      .in('result_id', results.map((r: any) => r.id))
    bumps = error ? null : ((data ?? []) as any[])
  }

  // Current 1RMs, so the WOD can show "your numbers" for today's lifts.
  const { data: rawMaxes } = wod
    ? await supabase
        .from('pr_records')
        .select('value_lb, movements(name)')
        .eq('user_id', user.id)
        .eq('metric', '1rm')
        .eq('is_pr', true)
    : { data: [] as any[] }
  const maxes = ((rawMaxes ?? []) as any[])
    .filter(r => r.movements?.name)
    .map(r => ({ name: r.movements.name as string, valueLb: Number(r.value_lb) }))

  // How-to for each of today's movements (tap a movement in the WOD).
  const names = ((wod?.movements ?? []) as any[]).map(m => String(m.name ?? '')).filter(Boolean)
  const { data: library } = names.length ? await supabase.from('movements').select('*').in('name', names) : { data: [] as any[] }

  // "La última vez": past weight results of this box and the athlete's lifts with a load (bounded). Empty when a table is missing.
  let loadHistory: LoadHistory | undefined
  if (wod && names.length > 0) {
    const [pastRes, prRes] = await Promise.all([
      supabase.from('wod_results').select('result_value, recorded_at, daily_wods(id, box_id, scheduled_for, movements)')
        .eq('user_id', user.id).eq('result_type', 'weight').gte('recorded_at', `${addDaysISO(wod.scheduled_for ?? selected, -120)}T00:00:00Z`)
        .order('recorded_at', { ascending: false }).limit(60),
      supabase.from('pr_records').select('value_lb, metric, recorded_at, movements(name)')
        .eq('user_id', user.id).in('metric', ['1rm', '2rm', '3rm']).order('recorded_at', { ascending: false }).limit(400),
    ])
    loadHistory = {
      wods: pastRes.error ? [] : toPastLifts((pastRes.data ?? []) as any[], profile.preferred_unit ?? 'kg', { boxId: wod.box_id, before: wod.scheduled_for ?? selected }),
      prs: prRes.error ? [] : toPrEntries((prRes.data ?? []) as any[]),
    }
  }
  const askCheckin = await shouldAskCheckin(supabase, profile as any, today)

  return (
    <WodView
      loadHistory={loadHistory}
      askCheckin={askCheckin}
      library={(library ?? []) as any[]}
      key={wod?.id ?? 'none'}
      profile={profile}
      prefill={prefill}
      week={week}
      selectedDate={selected}
      today={today}
      boxParam={boxParam}
      wod={wod}
      results={results}
      myResult={myResult}
      maxes={maxes}
      bumps={bumps}
      memberships={(memberships ?? []) as any[]}
    />
  )
}
