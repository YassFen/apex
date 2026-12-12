import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { addDaysISO, daysBetween, todayISO } from '@/lib/utils/dates'
import type { Hit } from '@/lib/utils/movement-guide'
import type { TodayWod, GoalProgress } from '@/components/athlete/AthleteDashboard'
import { eventReadiness, type EventCategory, type PrLite } from '@/lib/utils/readiness'
import type { NextEvent } from '@/components/calendar/NextEventCard'
import type { CoachActivity } from '@/components/coach/CoachDashboard'
import { loadChallenges } from '@/lib/utils/challenges'
import { redirect } from 'next/navigation'
import { DashboardDispatcher } from '@/components/layout/DashboardDispatcher'
import { pickCoachBox } from '@/lib/utils/coach-boxes'
import type { Banner } from '@/lib/utils/banners'
import { toPastLifts, toPrEntries } from '@/lib/utils/load-history'
import { loadWellness, type Wellness } from '@/components/wellness/data'
import type { TipsData } from '@/components/athlete/AthleteDashboard'
import { loadHomePlan } from '@/components/store/data'
import type { Profile, Box, Movement, ClassSlot, ClassOverride, ClassBooking } from '@/lib/types/database'
import { buildSessions, hasStarted, nowHM, weekStart } from '@/lib/utils/schedule'
import type { CoachTodayWod, LiveResult, TodayClass } from '@/components/coach/CoachDashboard'
import type { WodMove } from '@/components/athlete/AthleteDashboard'

/** daily_wods.movements (jsonb) → name / reps / load lines for the home cards. */
function wodMovements(raw: unknown): WodMove[] {
  if (!Array.isArray(raw)) return []
  return (raw as any[]).filter(m => m && m.name).slice(0, 12).map(m => ({
    name: String(m.name), reps: m.reps ? String(m.reps) : '', weight: m.weight ? String(m.weight) : '',
  }))
}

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
  let todayWod: CoachTodayWod | null = null
  let todayResults = 0
  let liveResults: LiveResult[] = []
  let todayClasses: TodayClass[] = []
  let weekAttendance: number | null = null
  let recentMembers: { id: string; name: string; avatar: string | null; joinedAt: string }[] = []
  let coachActivity: CoachActivity = { days: [], inactive: [] }
  let wellness: Wellness | null = null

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

      wellness = await loadWellness(supabase, coachBox.id, 7)
      // Today's WOD, the roster, and the last 30 days of results for activity + retention.
      const today = todayISO()
      const since30 = addDaysISO(today, -30)
      const wkStart = weekStart(today)
      const [wodsRes, { data: members }, slotsRes, ovRes, bkRes] = await Promise.all([
        supabase.from('daily_wods').select('id, title, type, scheduled_for, movements')
          .eq('box_id', coachBox.id).eq('is_live', true).gte('scheduled_for', since30).lte('scheduled_for', today),
        supabase.from('box_members').select('user_id, joined_at, profiles(full_name, avatar_url)')
          .eq('box_id', coachBox.id).eq('is_active', true).neq('user_id', user.id).order('joined_at', { ascending: false }),
        // This week's classes (today's list + weekly attendance). Missing tables just hide them.
        supabase.from('class_slots').select('*').eq('box_id', coachBox.id),
        supabase.from('class_overrides').select('*').eq('box_id', coachBox.id).gte('class_date', wkStart).lte('class_date', today),
        supabase.from('class_bookings').select('slot_id, class_date, status').eq('box_id', coachBox.id).gte('class_date', wkStart).lte('class_date', today).neq('status', 'cancelled').limit(5000),
      ])
      if (!slotsRes.error && !bkRes.error) {
        const sessions = buildSessions((slotsRes.data ?? []) as ClassSlot[], (ovRes.error ? [] : ovRes.data ?? []) as ClassOverride[],
          (bkRes.data ?? []) as Pick<ClassBooking, 'slot_id' | 'class_date' | 'status'>[], wkStart, today, today)
        const now = nowHM()
        todayClasses = sessions.filter(s => s.date === today).sort((a, b) => a.time.localeCompare(b.time)).map(s => ({
          key: s.key, time: s.time, name: s.name, booked: s.booked, capacity: s.capacity, waitlist: s.waitlist,
          cancelled: s.cancelled, started: hasStarted(s, today, now), mine: s.coachId === user.id,
        }))
        weekAttendance = sessions.filter(s => !s.cancelled && hasStarted(s, today, now)).reduce((n, s) => n + s.attended, 0)
      }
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
      todayWod = first ? { id: first.id, title: first.title, type: first.type, movements: wodMovements(first.movements) } : null
      todayResults = first ? new Set(results.filter(r => r.daily_wod_id === first.id).map(r => r.user_id)).size : 0
      if (first) {
        // Latest results of today's WOD for the "En vivo" module (names only; ranking stays in /coach/wod-live).
        const { data: live } = await supabase.from('wod_results').select('user_id, result_value, rx_level, recorded_at, profiles(full_name, avatar_url)')
          .eq('daily_wod_id', first.id).order('recorded_at', { ascending: false }).limit(8)
        liveResults = ((live ?? []) as any[]).map(r => ({
          id: String(r.user_id), name: (r.profiles?.full_name as string) ?? 'Atleta', avatar: (r.profiles?.avatar_url as string) ?? null,
          result: String(r.result_value ?? ''), rx: String(r.rx_level ?? ''), at: String(r.recorded_at ?? ''),
        }))
      }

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
  // "Tu plan" widget (bounded query, runs while the rest of the home loads).
  const myPlanPromise = loadHomePlan(supabase, user.id, myBoxIds, todayISO())
  let athleteToday: TodayWod | null = null
  if (myBoxIds.length > 0) {
    // One WOD per box and day. With several boxes, the one I already logged wins, else the first.
    const { data: ws } = await supabase.from('daily_wods').select('id, box_id, title, type, duration_mins, movements')
      .in('box_id', myBoxIds).eq('scheduled_for', todayISO()).eq('is_live', true).limit(20)
    const list = (ws ?? []) as any[]
    const { data: mineToday } = list.length
      ? await supabase.from('wod_results').select('daily_wod_id, result_value').eq('user_id', user.id).in('daily_wod_id', list.map(x => x.id))
      : { data: [] as any[] }
    const mine = (mineToday ?? []) as any[]
    const w = list.find(x => mine.some(r => r.daily_wod_id === x.id)) ?? list[0]
    if (w) {
      athleteToday = {
        title: w.title, type: w.type, durationMins: w.duration_mins, movements: wodMovements(w.movements),
        myResult: mine.find(r => r.daily_wod_id === w.id)?.result_value ?? null, boxId: w.box_id,
      }
    }
  }

  // Muscle recovery inputs (last 10 days): WOD movements I did, my own logs and lifts.
  const since10 = new Date(Date.now() - 10 * 86_400_000).toISOString()
  const [{ data: recentRes }, logsRes, goalsRes] = await Promise.all([
    supabase.from('wod_results').select('recorded_at, daily_wods(movements)').eq('user_id', user.id).gte('recorded_at', since10),
    supabase.from('personal_logs').select('id, logged_on, movement, sets, reps, distance_m, load_lb, created_at')
      .eq('user_id', user.id).gte('logged_on', addDaysISO(todayISO(), -120)).order('logged_on', { ascending: false }),
    supabase.from('goals').select('id, movement, target, unit, period, starts_on').eq('user_id', user.id).eq('archived', false),
  ])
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

  // Inputs for the "Consejos" widget (bounded; a missing table just yields no tip).
  const [fbRes, liftRes] = await Promise.all([
    supabase.from('wod_feedback').select('effort, pain, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
    supabase.from('wod_results').select('result_value, recorded_at, daily_wods(id, box_id, scheduled_for, movements)')
      .eq('user_id', user.id).eq('result_type', 'weight').gte('recorded_at', new Date(Date.now() - 21 * 86_400_000).toISOString())
      .order('recorded_at', { ascending: false }).limit(20),
  ])
  const tipsData: TipsData = {
    feedback: fbRes.error ? [] : ((fbRes.data ?? []) as any[]).map(f => ({ effort: Number(f.effort) || 0, pain: String(f.pain ?? 'none'), date: String(f.created_at).slice(0, 10) })),
    // Only past results with a single lift in the WOD tell us which lift the weight was.
    recentLifts: liftRes.error ? [] : toPastLifts((liftRes.data ?? []) as any[], profile.preferred_unit ?? 'kg')
      .filter(w => w.movements.filter(m => m.lift).length === 1)
      .map(w => ({ name: w.movements.find(m => m.lift)?.name ?? '', valueLb: w.valueLb, date: w.date })).filter(l => l.name),
    prs: toPrEntries(((rawPrs ?? []) as any[])),
  }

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
  const myPlan = await myPlanPromise
  // XP of the week + total (league), for the KPI strip and the league gadget. Hidden if progress isn't there.
  const { data: prog, error: progErr } = await supabase.rpc('my_progress')
  const xp = progErr || !prog || typeof prog !== 'object' ? null
    : { week: Number((prog as any).week) || 0, total: Number((prog as any).total) || 0 }

  return (
    <DashboardDispatcher
      profile={profile}
      coachBox={coachBox}
      prs={(rawPrs ?? []) as any[]}
      movements={allMovements}
      athleteCount={athleteCount}
      todayWod={todayWod}
      todayResults={todayResults}
      liveResults={liveResults}
      todayClasses={todayClasses}
      weekAttendance={weekAttendance}
      xp={xp}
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
      tipsData={tipsData}
      wellness={wellness}
      myPlan={myPlan}
    />
  )
}
