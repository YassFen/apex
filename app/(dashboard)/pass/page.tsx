import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { todayISO } from '@/lib/utils/dates'
import { pickMemberBox } from '@/components/store/data'
import { currentMembership } from '@/lib/utils/membership'
import { PassView } from '@/components/access/PassView'
import type { Membership } from '@/lib/types/database'

export const metadata = { title: 'Mi pase' }

export default async function PassPage({ searchParams }: { searchParams: Promise<{ box?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const profile = await getProfile(user.id)
  if (!profile) redirect('/auth/login')

  const { box, boxes } = await pickMemberBox(supabase, user.id, sp.box)
  const today = todayISO()
  const h = await headers()
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'}`
  if (!box) return <PassView profile={profile} box={null} boxes={[]} today={today} origin={origin} code={null} missing={false} membership={null} medicalUntil={null} lastCheckin={null} />

  // my_pass() creates the code the first time (idempotent).
  const [passRes, msRes, medRes, ciRes] = await Promise.all([
    supabase.rpc('my_pass', { p_box: box.id }),
    supabase.from('memberships').select('*').eq('box_id', box.id).eq('user_id', user.id).order('starts_on', { ascending: false }).limit(20),
    supabase.from('medical_clearances').select('valid_until').eq('box_id', box.id).eq('user_id', user.id).maybeSingle(),
    supabase.from('checkins').select('checked_at').eq('box_id', box.id).eq('user_id', user.id).order('checked_at', { ascending: false }).limit(1),
  ])

  return (
    <PassView profile={profile} box={box} boxes={boxes} today={today} origin={origin}
      code={passRes.error ? null : (passRes.data as string | null)}
      missing={!!passRes.error}
      membership={currentMembership((msRes.error ? [] : msRes.data ?? []) as Membership[], today)}
      medicalUntil={medRes.error ? null : ((medRes.data as any)?.valid_until ?? null)}
      lastCheckin={ciRes.error ? null : ((ciRes.data as any[] | null)?.[0]?.checked_at ?? null)} />
  )
}
