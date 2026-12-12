import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { redirect } from 'next/navigation'
import { AthletesView, type AthleteRow } from '@/components/coach/AthletesView'
import type { Profile } from '@/lib/types/database'
import { loadWellness } from '@/components/wellness/data'
import { pickCoachBox } from '@/lib/utils/coach-boxes'
import { todayISO, toDateInput } from '@/lib/utils/dates'
import { streakOf } from '@/lib/utils/progress'
import { currentMembership, planState } from '@/lib/utils/membership'
import type { Membership } from '@/lib/types/database'

const WINDOW_DAYS = 30

export default async function AthletesPage() {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')

  const p = await getProfile(user.id)
  const profile = p as Profile | null
  if (!profile) redirect('/dashboard')

  const { box } = await pickCoachBox(supabase, user.id)
  if (!box) redirect('/coach/create-box')

  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10)

  const [{ data: rawMembers }, { data: rawWods }] = await Promise.all([
    supabase
      .from('box_members')
      .select('user_id, role, joined_at, profiles(full_name, email, city, avatar_url)')
      .eq('box_id', box.id)
      .eq('is_active', true)
      .order('joined_at', { ascending: false }),
    supabase
      .from('daily_wods')
      .select('id, scheduled_for')
      .eq('box_id', box.id)
      .eq('is_live', true)
      .gte('scheduled_for', since),
  ])

  const wodIds = ((rawWods ?? []) as any[]).map(w => w.id as string)
  const { data: rawResults } = wodIds.length > 0
    ? await supabase.from('wod_results').select('user_id, recorded_at, daily_wod_id').in('daily_wod_id', wodIds)
    : { data: [] as any[] }

  const wodDay = new Map(((rawWods ?? []) as any[]).map(w => [w.id as string, w.scheduled_for as string]))
  const activity = new Map<string, { count: number; last: string; days: string[] }>()
  for (const r of (rawResults ?? []) as any[]) {
    const a = activity.get(r.user_id) ?? { count: 0, last: '', days: [] }
    a.count++
    if (r.recorded_at > a.last) a.last = r.recorded_at
    a.days.push(wodDay.get(r.daily_wod_id) ?? toDateInput(r.recorded_at))
    activity.set(r.user_id, a)
  }
  const today = todayISO()

  // Plans are readable only by the box administrators (owner or admin member): shown on PC.
  const myRole = ((rawMembers ?? []) as any[]).find(m => m.user_id === user.id)?.role
  const canSeePlans = box.owner_id === user.id || myRole === 'admin'
  const plans = new Map<string, Membership[]>()
  if (canSeePlans) {
    const { data: ms, error: msErr } = await supabase.from('memberships').select('*').eq('box_id', box.id).limit(5000)
    if (!msErr) for (const m of (ms ?? []) as Membership[]) plans.set(m.user_id, [...(plans.get(m.user_id) ?? []), m])
  }

  const wellness = await loadWellness(supabase, box.id, 7)
  const pain: Record<string, string> = {}
  for (const a of wellness?.pain ?? []) for (const x of a.people) if (pain[x.id] !== 'pain') pain[x.id] = x.level === 'pain' ? 'pain' : 'tension'

  const rows: AthleteRow[] = ((rawMembers ?? []) as any[]).map(m => ({
    id: m.user_id,
    name: m.profiles?.full_name ?? 'Atleta',
    email: m.profiles?.email ?? '',
    city: m.profiles?.city ?? null,
    avatar: m.profiles?.avatar_url ?? null,
    role: m.role,
    joinedAt: m.joined_at,
    wods30: activity.get(m.user_id)?.count ?? 0,
    lastResultAt: activity.get(m.user_id)?.last || null,
    isMe: m.user_id === user.id,
    pain: pain[m.user_id] === 'pain' ? 'pain' : pain[m.user_id] === 'tension' ? 'tension' : null,
    streak: streakOf(activity.get(m.user_id)?.days ?? [], today).current,
    ...(canSeePlans ? (() => {
      const cur = currentMembership(plans.get(m.user_id) ?? [], today)
      return { plan: cur?.plan_name ?? null, planState: planState(cur, today), planEnds: cur?.ends_on ?? null }
    })() : {}),
  }))

  return <AthletesView profile={profile} box={box} rows={rows} wodsPublished={wodIds.length} wellness={wellness} plansKnown={canSeePlans} />
}
