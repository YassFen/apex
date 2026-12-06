import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { redirect } from 'next/navigation'
import { RMCalcView, type CalcLift } from '@/components/athlete/RMCalcView'
import { epley1RM } from '@/lib/utils/rm-calculator'
import type { Profile } from '@/lib/types/database'

export default async function CalcPage() {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const p = await getProfile(user.id)
  const profile = p as Profile | null
  if (!profile) redirect('/auth/login')
  const { data: rawPrs } = await supabase
    .from('pr_records')
    .select('movement_id, metric, value_lb, movements(name, category)')
    .eq('user_id', user.id)
    .eq('is_pr', true)

  // Best 1RM per movement: a real 1RM wins; otherwise estimate from the best nRM (Epley).
  const best = new Map<string, CalcLift>()
  for (const r of (rawPrs ?? []) as any[]) {
    const m = /^(\d+)rm$/.exec(String(r.metric))
    const value = Number(r.value_lb)
    if (!m || !r.movements?.name || !(value > 0)) continue
    const n = Number(m[1])
    if (n < 1 || n > 10) continue
    const id = String(r.movement_id)
    const est = epley1RM(value, n)
    const prev = best.get(id)
    if (prev && prev.oneRmLb >= est) continue
    best.set(id, { movementId: id, name: r.movements.name as string, category: (r.movements.category ?? 'weightlifting') as string, oneRmLb: est, exact: n === 1 })
  }
  const lifts = [...best.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))

  return <RMCalcView profile={profile} lifts={lifts} />
}
