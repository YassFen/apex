import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { todayISO } from '@/lib/utils/dates'
import { isMissingTable } from '@/lib/utils/errors'
import { pickMemberBox, loadMyRequests } from '@/components/store/data'
import { MyPlanView } from '@/components/store/MyPlanView'
import type { Membership, MembershipEvent, MembershipPlan } from '@/lib/types/database'

export const metadata = { title: 'Mi plan' }

export default async function MyPlanPage({ searchParams }: { searchParams: Promise<{ box?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const profile = await getProfile(user.id)
  if (!profile) redirect('/auth/login')

  const { box, boxes } = await pickMemberBox(supabase, user.id, sp.box)
  const today = todayISO()
  if (!box) {
    return <MyPlanView profile={profile} box={null} boxes={[]} today={today} memberships={[]} events={[]} plans={[]} requests={[]} missing={false} requestsMissing />
  }

  const [msRes, evRes, plansRes, reqs] = await Promise.all([
    supabase.from('memberships').select('*').eq('box_id', box.id).eq('user_id', user.id).order('starts_on', { ascending: false }).limit(60),
    supabase.from('membership_events').select('*').eq('box_id', box.id).eq('user_id', user.id).order('created_at', { ascending: false }).limit(60),
    supabase.from('membership_plans').select('*').eq('box_id', box.id).limit(100),
    loadMyRequests(supabase, box.id, user.id),
  ])

  return (
    <MyPlanView profile={profile} box={box} boxes={boxes} today={today}
      memberships={(msRes.error ? [] : msRes.data ?? []) as Membership[]}
      events={(evRes.error ? [] : evRes.data ?? []) as MembershipEvent[]}
      plans={(plansRes.error ? [] : plansRes.data ?? []) as MembershipPlan[]}
      requests={reqs.requests} requestsMissing={reqs.missing}
      missing={isMissingTable(msRes.error)} />
  )
}
