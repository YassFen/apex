import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { todayISO } from '@/lib/utils/dates'
import { isMissingTable } from '@/lib/utils/errors'
import { cleanPaymentInfo, type StorePlan } from '@/lib/utils/membership'
import { pickMemberBox, loadMyRequests } from '@/components/store/data'
import { StoreView } from '@/components/store/StoreView'
import type { Membership } from '@/lib/types/database'

export const metadata = { title: 'Tienda' }

export default async function StorePage({ searchParams }: { searchParams: Promise<{ box?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const profile = await getProfile(user.id)
  if (!profile) redirect('/auth/login')

  const { box, boxes } = await pickMemberBox(supabase, user.id, sp.box)
  const today = todayISO()
  if (!box) {
    return <StoreView profile={profile} box={null} boxes={[]} today={today} plans={[]} payment={null} memberships={[]} requests={[]} requestsMissing missing={false} />
  }

  const [plansRes, boxRes, msRes, reqs] = await Promise.all([
    supabase.from('membership_plans').select('*').eq('box_id', box.id).eq('is_active', true).order('created_at').limit(50),
    // '*' so it works before 020 adds payment_info.
    supabase.from('boxes').select('*').eq('id', box.id).maybeSingle(),
    supabase.from('memberships').select('*').eq('box_id', box.id).eq('user_id', user.id).order('starts_on', { ascending: false }).limit(20),
    loadMyRequests(supabase, box.id, user.id),
  ])

  return (
    <StoreView profile={profile} box={box} boxes={boxes} today={today}
      plans={(plansRes.error ? [] : plansRes.data ?? []) as StorePlan[]}
      payment={cleanPaymentInfo((boxRes.data as any)?.payment_info)}
      memberships={(msRes.error ? [] : msRes.data ?? []) as Membership[]}
      requests={reqs.requests} requestsMissing={reqs.missing}
      missing={isMissingTable(plansRes.error)} />
  )
}
