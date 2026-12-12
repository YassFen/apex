import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { ACTIVE_BOX_COOKIE } from '@/lib/constants/cookies'
import { todayISO } from '@/lib/utils/dates'
import { loadChallenges } from '@/lib/utils/challenges'
import { LeagueView } from '@/components/league/LeagueView'
import { EMPTY_STATS, bestMonthCount, isMonthlyChallenge, type AchievementStats, type Progress, type RankRow } from '@/lib/utils/progress'

/** Liga: level path, medals, box + app challenges (#retos), rankings and the XP table. */
export default async function LeaguePage({ searchParams }: { searchParams: Promise<{ reto?: string }> }) {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const today = todayISO()

  const [profile, { data: prog, error }, { data: owned }, { data: members }, { reto }] = await Promise.all([
    getProfile(user.id),
    supabase.rpc('my_progress'),
    supabase.from('boxes').select('id, name').eq('owner_id', user.id),
    supabase.from('box_members').select('role, boxes(id, name)').eq('user_id', user.id).eq('is_active', true),
    searchParams,
  ])
  if (!profile) redirect('/auth/login')

  const boxMap = new Map<string, { id: string; name: string }>()
  const staff = new Set<string>()
  for (const b of (owned ?? []) as any[]) { boxMap.set(b.id, { id: b.id, name: b.name }); staff.add(b.id) }
  for (const m of (members ?? []) as any[]) {
    if (!m.boxes?.id) continue
    boxMap.set(m.boxes.id, { id: m.boxes.id, name: m.boxes.name })
    if (m.role === 'coach' || m.role === 'admin') staff.add(m.boxes.id)
  }
  const boxes = [...boxMap.values()]
  const picked = (await cookies()).get(ACTIVE_BOX_COOKIE)?.value
  const box = boxes.find(b => b.id === picked) ?? boxes[0] ?? null
  const progress = (error || !prog ? null : prog) as Progress | null

  // After my_progress (the demo builds its XP ledger there): ranking, box challenges and the medal inputs.
  const n = (r: { count?: number | null; error?: unknown }) => (r.error ? 0 : Number(r.count ?? 0))
  const [rank, challenges, wods, records, newPrs, benches, classes, entries] = await Promise.all([
    progress
      ? (box
        ? supabase.rpc('xp_ranking', { p_scope: 'box', p_id: box.id, p_period: 'week' })
        : supabase.rpc('xp_ranking', { p_scope: 'global', p_id: null, p_period: 'week' }))
      : Promise.resolve({ data: [] as RankRow[] }),
    loadChallenges(supabase, user.id, boxes.map(b => b.id)),
    supabase.from('wod_results').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase.from('pr_records').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase.from('xp_events').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('kind', 'pr'),
    supabase.from('benchmarks').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase.from('class_bookings').select('class_date').eq('user_id', user.id).in('status', ['attended', 'booked']).lt('class_date', today).limit(2000),
    supabase.from('challenge_entries').select('challenge_id, amount').eq('user_id', user.id).limit(5000),
  ])
  const ranking = (Array.isArray(rank.data) ? rank.data : []) as RankRow[]

  // Box challenges completed (all time): my total per challenge vs its target.
  const mine = new Map<string, number>()
  for (const e of (entries.error ? [] : entries.data ?? []) as any[]) mine.set(e.challenge_id, (mine.get(e.challenge_id) ?? 0) + Number(e.amount))
  let boxChallenges = 0, monthlyChallenges = 0
  if (mine.size) {
    const { data: chs } = await supabase.from('challenges').select('id, target, starts_on, ends_on').in('id', [...mine.keys()])
    for (const c of (chs ?? []) as any[]) {
      if ((mine.get(c.id) ?? 0) < Number(c.target)) continue
      boxChallenges++
      if (isMonthlyChallenge(String(c.starts_on), String(c.ends_on))) monthlyChallenges++
    }
  }

  const stats: AchievementStats = {
    ...EMPTY_STATS,
    wods: n(wods), records: n(records), newPrs: n(newPrs), benchmarks: n(benches),
    bestStreak: progress?.best_streak ?? 0,
    bestMonthClasses: classes.error ? 0 : bestMonthCount(((classes.data ?? []) as any[]).map(c => String(c.class_date))),
    boxChallenges, monthlyChallenges,
  }

  return (
    <LeagueView profile={profile} progress={progress} box={box} ranking={ranking} today={today} stats={stats}
      boxes={boxes} staffBoxIds={[...staff]} challenges={challenges} openReto={reto ?? null} />
  )
}
