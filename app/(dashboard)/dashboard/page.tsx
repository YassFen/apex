import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { addDaysISO, daysBetween, todayISO } from '@/lib/utils/dates'
import type { Hit } from '@/lib/utils/movement-guide'
import type { TodayWod, GoalProgress } from '@/components/athlete/AthleteDashboard'
import { eventReadiness, type EventCategory, type PrLite } from '@/lib/utils/readiness'
import type { NextEvent } from '@/components/calendar/NextEventCard'
import type { CoachActivity } from '@/components/coach/CoachDashboard'
import { loadChallenges } from '@/lib/utils/challenges'
import { buildSessions, hasStarted, weekStart, attended } from '@/lib/utils/schedule'
import type { ClassSlot, ClassOverride, ClassBooking } from '@/lib/types/database'
import { redirect } from 'next/navigation'
import { DashboardDispatcher } from '@/components/layout/DashboardDispatcher'
import { pickCoachBox } from '@/lib/utils/coach-boxes'
import type { Banner } from '@/lib/utils/banners'
import type { Progress } from '@/lib/utils/progress'
import { HomeExtrasProvider } from '@/components/home/HomeExtras'
import type { Profile, Box, Movement } from '@/lib/types/database'

export default async function DashboardPage() {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')

  const p = await getProfile(user.id)
  const profile = p as Profile | null
  if (!profile) redirect('/auth/login')

  // Fetch coach box + stats
  let coachBox: Box | null = null
  let athleteCount = 0
  let todayWod: { id: string; title: string; type: string } | null = null
  let todayResults = 0
  let recentMembers: { id: string; name: string; avatar: string | null; joinedAt: string }[] = []
  let coachActivity: CoachActivity = { days: [], inactive: [] }

  if (profile.role !== 'athlete') {
    coachBox = (await pickCoachBox(supabase, user.id)).box

    if (coachBox) {
      // Count active athletes
      const { count } = await supabase
        .from('box_members')
        .select('*', { count: 'exact', head: true })
        .eq('box_id', coachBox.id)
        .eq('is_active', true)
        .neq('user_id', user.id) // the coach is a member of their own box; don't count them
      athleteCount = count ?? 0

      // Today's WOD, the roster, and the last 30 days of results for activity + retention.
      const today = todayISO()
      const since30 = addDaysISO(today, -30)
      const [wodsRes, { data: members }] = await Promise.all([
        supabase.from('daily_wods').select('id, title, type, scheduled_for')
          .eq('box_id', coachBox.id).eq('is_live', true).gte('scheduled_for', since30).lte('scheduled_for', today),
        supabase.from('box_members').select('user_id, joined_at, profiles(full_name, avatar_url)')
          .eq('box_id', coachBox.id).eq('is_active', true).neq('user_id', user.id).order('joined_at', { ascending: false }),
      ])
      const allMembers = ((members ?? []) as any[]).map(m => ({
        id: m.user_id as string, name: (m.profiles?.full_name as string) ?? 'Atleta', avatar: (m.profiles?.avatar_url as string) ?? null, joinedAt: m.joined_at as string,
      }))
      recentMembers = allMembers.slice(0, 5)
      const wodList = (wodsRes.data ?? []) as any[]
      const ids = wodList.map(w => w.id)
      const { data: res } = ids.length
        ? await supabase.from('wod_results').select('user_id, daily_wod_id, recorded_at').in('daily_wod_id', ids)
        : { data: [] as any[] }
      const results = (res ?? []) as any[]
      const dayOf = new Map(wodList.map(w => [w.id, w.scheduled_for as string]))

      const first = wodList.find(w => w.scheduled_for === today)
      todayWod = first ? { id: first.id, title: first.title, type: first.type } : null
      todayResults = first ? new Set(results.filter(r => r.daily_wod_id === first.id).map(r => r.user_id)).size : 0

      // Athletes per day, last 14 days.
      coachActivity.days = Array.from({ length: 14 }, (_, k) => {
        const d = addDaysISO(today, k - 13)
        return { date: d, athletes: new Set(results.filter(r => dayOf.get(r.daily_wod_id) === d).map(r => r.user_id)).size }
      })
      // Athletes who haven't logged a WOD in 14+ days (or ever, if they joined over two weeks ago).
      const last = new Map<string, string>()
      for (const r of results) { const d = dayOf.get(r.daily_wod_id) ?? ''; if (d > (last.get(r.user_id) ?? '')) last.set(r.user_id, d) }
      coachActivity.inactive = allMembers
        .map(m => ({ ...m, last: last.get(m.id) ?? null }))
        .filter(m => m.last ? daysBetween(m.last, today) >= 14 : daysBetween(m.joinedAt.slice(0, 10), today) >= 14)
        .map(m => ({ id: m.id, name: m.name, avatar: m.avatar, days: m.last ? daysBetween(m.last, today) : null }))
        .sort((a, b) => (b.days ?? 99) - (a.days ?? 99))

      // Home extras: published-WOD habit, this week's classes and attendance, records logged by the box.
      const wkStart = weekStart(today), wkEnd = addDaysISO(wkStart, 6)
      const wodDates = new Set(wodList.map(w => w.scheduled_for as string))
      coachActivity.wodDays = Array.from({ length: 30 }, (_, k) => wodDates.has(addDaysISO(today, k - 29)))
      const weekIds = new Set<string>()
      for (const r of results) { const d = dayOf.get(r.daily_wod_id) ?? ''; if (d >= wkStart && d <= today) weekIds.add(r.user_id) }
      const memberIds = allMembers.map(m => m.id)
      const [slotsRes, ovRes, bkRes, recRes] = await Promise.all([
        supabase.from('class_slots').select('*').eq('box_id', coachBox.id),
        supabase.from('class_overrides').select('*').eq('box_id', coachBox.id).gte('class_date', wkStart).lte('class_date', wkEnd),
        supabase.from('class_bookings').select('slot_id, class_date, user_id, status').eq('box_id', coachBox.id).gte('class_date', wkStart).lte('class_date', wkEnd).neq('status', 'cancelled'),
        memberIds.length
          ? supabase.from('pr_records').select('user_id, recorded_at').in('user_id', memberIds).gte('recorded_at', `${addDaysISO(today, -41)}T00:00:00`)
          : Promise.resolve({ data: [] as any[], error: null }),
      ])
      coachActivity.weekAthletes = weekIds.size
      if (!slotsRes.error) {
        const bookings = (bkRes.error ? [] : bkRes.data ?? []) as Pick<ClassBooking, 'slot_id' | 'class_date' | 'status'>[]
        const sessions = buildSessions((slotsRes.data ?? []) as ClassSlot[], (ovRes.error ? [] : ovRes.data ?? []) as ClassOverride[], bookings, wkStart, wkEnd, today)
          .filter(s => !s.cancelled)
        const todays = sessions.filter(s => s.date === today)
        const came = new Set(((bkRes.error ? [] : bkRes.data ?? []) as any[]).filter(b => attended(b, today) && memberIds.includes(b.user_id)).map(b => b.user_id as string))
        coachActivity.classes = {
          todayTotal: todays.length, todayDone: todays.filter(s => hasStarted(s, today)).length,
          weekTotal: sessions.length, weekDone: sessions.filter(s => hasStarted(s, today)).length, weekAttended: came.size,
        }
      }
      if (!recRes.error) {
        const rows = (recRes.data ?? []) as any[]
        const weekly = Array.from({ length: 6 }, () => 0)
        let last30 = 0
        for (const r of rows) {
          const ago = daysBetween(String(r.recorded_at).slice(0, 10), today)
          if (ago < 0 || ago > 41) continue
          weekly[5 - Math.floor(ago / 7)]++
          if (ago <= 29) last30++
        }
        coachActivity.records = { last30, weekly }
      }
    }
  }

  // Fetch athlete PRs (for athlete mode — even coaches have their own PRs)
  const { data: rawPrs } = await supabase
    .from('pr_records')
    .select('*, movements(name, category)')
    .eq('user_id', user.id)
    .order('recorded_at', { ascending: false })
    .limit(50)

  // Athlete home: today's WOD in any of my boxes, and whether I already logged it.
  const { data: myBoxes } = await supabase
    .from('box_members').select('box_id').eq('user_id', user.id).eq('is_active', true)
  const myBoxIds = ((myBoxes ?? []) as any[]).map(m => m.box_id as string)
  let athleteToday: TodayWod | null = null
  if (myBoxIds.length > 0) {
    // One WOD per box and day. With several boxes, the one I already logged wins, else the first.
    const { data: ws } = await supabase.from('daily_wods').select('id, box_id, title, type, duration_mins')
      .in('box_id', myBoxIds).eq('scheduled_for', todayISO()).eq('is_live', true).limit(20)
    const list = (ws ?? []) as any[]
    const { data: mineToday } = list.length
      ? await supabase.from('wod_results').select('daily_wod_id, result_value').eq('user_id', user.id).in('daily_wod_id', list.map(x => x.id))
      : { data: [] as any[] }
    const mine = (mineToday ?? []) as any[]
    const w = list.find(x => mine.some(r => r.daily_wod_id === x.id)) ?? list[0]
    if (w) {
      athleteToday = {
        title: w.title, type: w.type, durationMins: w.duration_mins,
        myResult: mine.find(r => r.daily_wod_id === w.id)?.result_value ?? null, boxId: w.box_id,
      }
    }
  }

  // Muscle recovery inputs (last 10 days): WOD movements I did, my own logs and lifts.
  const since10 = new Date(Date.now() - 10 * 86_400_000).toISOString()
  const [{ data: recentRes }, logsRes, goalsRes, bookingsRes, progRes] = await Promise.all([
    supabase.from('wod_results').select('recorded_at, daily_wods(movements)').eq('user_id', user.id).gte('recorded_at', since10),
    supabase.from('personal_logs').select('id, logged_on, movement, sets, reps, distance_m, load_lb, created_at')
      .eq('user_id', user.id).gte('logged_on', addDaysISO(todayISO(), -120)).order('logged_on', { ascending: false }),
    supabase.from('goals').select('id, movement, target, unit, period, starts_on').eq('user_id', user.id).eq('archived', false),
    // Classes I booked or attended in the last ~5 weeks (hero, attendance card, habits). Hidden until 010 exists.
    supabase.from('class_bookings').select('class_date').eq('user_id', user.id).in('status', ['booked', 'attended'])
      .gte('class_date', addDaysISO(todayISO(), -34)).lte('class_date', todayISO()).limit(200),
    // XP, streak and league in one round trip; may be missing on the real DB.
    supabase.rpc('my_progress'),
  ])
  const classDates = bookingsRes.error ? [] : ((bookingsRes.data ?? []) as any[]).map(b => b.class_date as string)
  const progress = progRes.error || !progRes.data ? null : (progRes.data as Progress)
  const logs = (logsRes.error ? [] : logsRes.data ?? []) as any[]
  const hits: Hit[] = [
    ...((recentRes ?? []) as any[]).flatMap(r => ((r.daily_wods?.movements ?? []) as any[]).map(m => ({ at: r.recorded_at, movement: String(m.name ?? '') }))),
    ...logs.map(l => ({ at: `${l.logged_on}T12:00:00`, movement: l.movement })),
    ...((rawPrs ?? []) as any[]).filter(p => p.recorded_at >= since10).map(p => ({ at: p.recorded_at, movement: p.movements?.name ?? '' })),
  ]
  const goals: GoalProgress[] = ((goalsRes.error ? [] : goalsRes.data ?? []) as any[]).map(g => {
    const from = g.period === 'today' || g.period === 'daily' ? todayISO()
      : g.period === 'week' || g.period === 'weekly' ? addDaysISO(todayISO(), -((new Date(`${todayISO()}T12:00:00Z`).getUTCDay() + 6) % 7)) : g.starts_on
    const done = logs.filter(l => l.logged_on >= from && l.movement.toLowerCase() === String(g.movement).toLowerCase())
      .reduce((s, l) => s + (l.sets ?? 1) * (l.reps ?? l.distance_m ?? 0), 0)
    return { id: g.id, movement: g.movement, target: g.target, unit: g.unit, period: g.period, done }
  })

  // Days with a logged WOD result (last 60), for the streak and the week strip.
  const { data: rawResultDays } = await supabase
    .from('wod_results')
    .select('recorded_at')
    .eq('user_id', user.id)
    .gte('recorded_at', new Date(Date.now() - 60 * 86_400_000).toISOString())
  const resultDates = ((rawResultDays ?? []) as any[]).map(r => r.recorded_at as string)

  // Next competition the athlete is going to (or their box's), with readiness from their records.
  const today = todayISO()
  let nextEvent: NextEvent | null = null
  const { data: rawEvents, error: evErr } = await supabase
    .from('events')
    .select('id, name, kind, starts_on, ends_on, box_id, created_by, event_workouts(position, title, type, time_cap_mins, description, movements), event_participants(user_id, category)')
    .gte('starts_on', today)
    .order('starts_on')
    .limit(10)
  if (!evErr) {
    const evs = (rawEvents ?? []) as any[]
    const mineOf = (e: any) => (e.event_participants ?? []).find((x: any) => x.user_id === user.id)
    const pick = evs.find(e => mineOf(e)) ?? evs.find(e => e.box_id) ?? evs[0]
    if (pick) {
      const me = mineOf(pick)
      const prLite: PrLite[] = ((rawPrs ?? []) as any[])
        .filter(r => r.is_pr && r.movements?.name)
        .map(r => ({ movement: r.movements.name, metric: r.metric, valueLb: Number(r.value_lb) }))
      const workouts = ((pick.event_workouts ?? []) as any[]).map(w => ({ ...w, movements: Array.isArray(w.movements) ? w.movements : [] }))
      const rd = workouts.length ? eventReadiness(workouts, (me?.category ?? profile.sex ?? 'm') as EventCategory, prLite) : null
      nextEvent = {
        id: pick.id, name: pick.name, kind: pick.kind, startsOn: pick.starts_on,
        days: daysBetween(today, pick.starts_on), readiness: rd?.score ?? null, going: !!me,
      }
    }
  }

  // Box challenges (008) for both homes.
  const challengeBoxes = [...new Set([...myBoxIds, ...(coachBox ? [coachBox.id] : [])])]
  const challenges = await loadChallenges(supabase, user.id, challengeBoxes)

  // All movements — used by AthleteDashboard for KPI customization picker
  // so the user can choose any movement, not just ones they've already PR'd.
  // Home banners of the person's boxes plus the app-wide ones (012). Hidden until the table exists.
  const bannersRes = await supabase.from('banners').select('*').eq('is_active', true).lte('starts_on', todayISO()).order('position')
  const banners = ((bannersRes.error ? [] : bannersRes.data ?? []) as Banner[])
    .filter(b => (!b.ends_on || b.ends_on >= todayISO()) && (b.box_id === null || myBoxIds.includes(b.box_id) || b.box_id === coachBox?.id))

  const { data: rawMovs } = await supabase
    .from('movements')
    .select('*')
    .order('category')
    .order('name')
  const allMovements = (rawMovs ?? []) as Movement[]

  return (
    <HomeExtrasProvider value={{ classDates, progress }}>
    <DashboardDispatcher
      profile={profile}
      coachBox={coachBox}
      prs={(rawPrs ?? []) as any[]}
      movements={allMovements}
      athleteCount={athleteCount}
      todayWod={todayWod}
      todayResults={todayResults}
      recentMembers={recentMembers}
      athleteToday={athleteToday}
      hasBox={myBoxIds.length > 0}
      resultDates={resultDates}
      nextEvent={nextEvent}
      coachActivity={coachActivity}
      challenges={challenges}
      hits={hits}
      goals={goals}
      logDates={logs.map(l => l.logged_on as string)}
      goalsMissing={!!goalsRes.error}
      banners={banners}
    />
    </HomeExtrasProvider>
  )
}
