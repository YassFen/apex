import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUser } from '@/lib/supabase/session'
import { coachBoxRows } from '@/lib/utils/coach-boxes'

// The live screen is a client page; this server guard keeps athletes out (staff of some box only).
export default async function WodLiveGuard({ children }: { children: React.ReactNode }) {
  const user = await getUser()
  if (!user) redirect('/auth/login')
  const boxes = await coachBoxRows(await createClient(), user.id)
  if (!boxes.length) redirect('/dashboard')
  return <>{children}</>
}
