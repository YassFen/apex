// DEMO MODE — pass codes and check-in of migration 022, on the in-memory store.
import { todayISO } from '@/lib/utils/dates'
import { newId, type Row, type Store } from './engine'

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const code = () => Array.from({ length: 8 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('')
const isStaff = (store: Store, box: string, me: string) =>
  (store.boxes ?? []).some(b => b.id === box && b.owner_id === me)
  || (store.box_members ?? []).some(m => m.box_id === box && m.user_id === me && m.is_active !== false && m.role !== 'athlete')

export function demoAccessRpc(store: Store, fn: string, args: Row, me: string): { data: any; error: any } | null {
  if (fn === 'my_pass') {
    const list = (store.member_passes ??= [])
    let row = list.find(p => p.box_id === args.p_box && p.user_id === me)
    if (!row) { row = { box_id: args.p_box, user_id: me, code: code(), created_at: new Date().toISOString() }; list.push(row) }
    else if (args.p_renew) row.code = code()
    return { data: row.code, error: null }
  }
  if (fn === 'check_in') {
    const c = String(args.p_code ?? '').trim().toUpperCase()
    const pass = (store.member_passes ?? []).find(p => p.code === c)
    if (!pass) return { data: { ok: false, reason: 'unknown_code' }, error: null }
    if (!isStaff(store, pass.box_id, me)) return { data: { ok: false, reason: 'not_staff' }, error: null }
    const today = todayISO()
    const person = (store.profiles ?? []).find(p => p.id === pass.user_id)
    const member = (store.box_members ?? []).find(m => m.box_id === pass.box_id && m.user_id === pass.user_id)
    const plan = (store.memberships ?? []).filter(m => m.box_id === pass.box_id && m.user_id === pass.user_id && m.status !== 'cancelled' && m.starts_on <= today)
      .sort((a, b) => (a.starts_on < b.starts_on ? 1 : -1))[0] ?? null
    const med = (store.medical_clearances ?? []).find(m => m.box_id === pass.box_id && m.user_id === pass.user_id)
    const booking = (store.class_bookings ?? []).find(b => b.box_id === pass.box_id && b.user_id === pass.user_id && b.class_date === today && (b.status === 'booked' || b.status === 'attended'))
    const slot = booking ? (store.class_slots ?? []).find(s => s.id === booking.slot_id) : null
    const recent = (store.checkins ?? []).some(x => x.box_id === pass.box_id && x.user_id === pass.user_id && Date.now() - new Date(x.checked_at).getTime() < 2 * 3_600_000)
    if (!recent) {
      if (booking?.status === 'booked') booking.status = 'attended'
      ;(store.checkins ??= []).push({ id: newId(), box_id: pass.box_id, user_id: pass.user_id, booking_id: booking?.id ?? null, checked_by: me, checked_at: new Date().toISOString() })
    }
    return {
      data: {
        ok: true, member_active: member?.is_active !== false, repeated: recent, user_id: pass.user_id, box_id: pass.box_id,
        name: person?.full_name ?? 'Persona', avatar: person?.avatar_url ?? null,
        plan: plan ? { name: plan.plan_name, kind: plan.kind, status: plan.status, starts_on: plan.starts_on, ends_on: plan.ends_on, classes_total: plan.classes_total, classes_used: plan.classes_used } : null,
        had_plans: (store.memberships ?? []).some(m => m.box_id === pass.box_id && m.user_id === pass.user_id),
        medical_until: med?.valid_until ?? null,
        class: slot ? { name: slot.name, time: String(slot.start_time).slice(0, 5) } : null,
      },
      error: null,
    }
  }
  return null
}
