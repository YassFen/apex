'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import { systemNotice } from '@/components/classes/system-notice'
import { PROMOTED_BODY, promotedNoticeId, promotedNoticeTitle } from '@/lib/utils/notifications'
import { todayISO } from '@/lib/utils/dates'

/**
 * Listens to the person's own bookings while the app is open. When a freed spot moves them
 * from the waiting list into a class (promote_waitlist sets promoted_at), it tells them at once:
 * toast + system notification. The bell keeps the same notice afterwards.
 */
export function BookingWatcher({ userId }: { userId: string }) {
  const router = useRouter()
  const { fire } = useToast()
  useEffect(() => {
    const supabase = createClient()
    const ch = supabase.channel(`my-bookings-${userId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'class_bookings', filter: `user_id=eq.${userId}` }, async (payload: any) => {
        const b = payload?.new
        if (!b || b.status !== 'booked' || !b.promoted_at) return
        if (Date.now() - new Date(b.promoted_at).getTime() > 5 * 60_000) return
        const { data: slot } = await supabase.from('class_slots').select('name, start_time').eq('id', b.slot_id).maybeSingle()
        const s = slot as { name: string; start_time: string } | null
        const title = promotedNoticeTitle({ name: s?.name ?? 'tu clase', date: b.class_date, time: String(s?.start_time ?? '00:00').slice(0, 5) }, todayISO())
        fire(title, 'pr')
        systemNotice(promotedNoticeId(b.slot_id, b.class_date), title, PROMOTED_BODY)
        router.refresh()
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])
  return null
}
