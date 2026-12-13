import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { pickCoachBox } from '@/lib/utils/coach-boxes'
import { todayISO, toDateInput } from '@/lib/utils/dates'
import { isMissingTable } from '@/lib/utils/errors'
import { CheckinView, type CheckinRow } from '@/components/access/CheckinView'

export const metadata = { title: 'Recepción' }

export default async function CheckinPage({ searchParams }: { searchParams: Promise<{ box?: string; c?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const profile = await getProfile(user.id)
  if (!profile) redirect('/auth/login')

  const { box, boxes } = await pickCoachBox(supabase, user.id, sp.box)
  const today = todayISO()
  let rows: CheckinRow[] = []
  let missing = false
  if (box) {
    // checkins points at profiles twice (person and staff), so names come in a second query.
    const { data, error } = await supabase.from('checkins').select('id, user_id, checked_at, booking_id')
      .eq('box_id', box.id).gte('checked_at', new Date(Date.now() - 26 * 3_600_000).toISOString()).order('checked_at', { ascending: false }).limit(300)
    missing = isMissingTable(error)
    const list = ((error ? [] : data ?? []) as any[]).filter(r => toDateInput(r.checked_at) === today)
    const ids = [...new Set(list.map(r => r.user_id as string))]
    const { data: ps } = ids.length ? await supabase.from('profiles').select('id, full_name, avatar_url').in('id', ids) : { data: [] }
    const byId = new Map(((ps ?? []) as any[]).map(p => [p.id as string, p]))
    rows = list.map(r => ({ id: r.id, at: r.checked_at, name: byId.get(r.user_id)?.full_name ?? 'Persona', avatar: byId.get(r.user_id)?.avatar_url ?? null, withClass: !!r.booking_id }))
  }

  return <CheckinView profile={profile} box={box} boxes={boxes} today={today} rows={rows} missing={missing} initialCode={sp.c ?? null} />
}
