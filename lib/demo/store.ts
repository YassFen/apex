// DEMO MODE — the plans store RPCs of migration 020, on the in-memory store.
import { addDaysISO, todayISO } from '@/lib/utils/dates'
import { cleanPaymentInfo } from '@/lib/utils/membership'
import { newId, type Row, type Store } from './engine'

const isAdmin = (store: Store, box: string, me: string) =>
  (store.boxes ?? []).some(b => b.id === box && b.owner_id === me)
  || (store.box_members ?? []).some(m => m.box_id === box && m.user_id === me && m.is_active !== false && m.role === 'admin')

export function demoStoreRpc(store: Store, fn: string, args: Row, me: string): { data: any; error: any } | null {
  if (fn === 'set_box_payment_info') {
    if (!isAdmin(store, args.p_box, me)) return { data: null, error: { message: 'not_allowed' } }
    const b = (store.boxes ?? []).find(x => x.id === args.p_box)
    if (b) b.payment_info = cleanPaymentInfo(args.p_info)
    return { data: { ok: true }, error: null }
  }
  if (fn !== 'approve_plan_request' && fn !== 'reject_plan_request' && fn !== 'cancel_plan_request') return null

  const r = (store.plan_requests ?? []).find(x => x.id === args.p_id)
  if (!r) return { data: null, error: { message: 'not_allowed' } }
  const now = new Date().toISOString()
  if (fn === 'cancel_plan_request') {
    if (r.user_id !== me) return { data: null, error: { message: 'not_allowed' } }
    if (r.status !== 'pending') return { data: { ok: false, reason: 'not_pending' }, error: null }
    Object.assign(r, { status: 'cancelled', decided_at: now, decided_by: me })
    return { data: { ok: true }, error: null }
  }
  if (!isAdmin(store, r.box_id, me)) return { data: null, error: { message: 'not_allowed' } }
  if (r.status !== 'pending') return { data: { ok: false, reason: 'not_pending' }, error: null }
  if (fn === 'reject_plan_request') {
    Object.assign(r, { status: 'rejected', decided_at: now, decided_by: me, reason: String(args.p_reason ?? '').trim().slice(0, 200) || null })
    return { data: { ok: true }, error: null }
  }

  // approve_plan_request: same as assigning from the member file.
  const plan = (store.membership_plans ?? []).find(p => p.id === r.plan_id && p.box_id === r.box_id)
  if (!plan) return { data: { ok: false, reason: 'no_plan' }, error: null }
  if (!(store.box_members ?? []).some(m => m.box_id === r.box_id && m.user_id === r.user_id && m.is_active !== false)) return { data: { ok: false, reason: 'not_member' }, error: null }
  const today = todayISO()
  const mine = (store.memberships ?? []).filter(m => m.box_id === r.box_id && m.user_id === r.user_id && m.status !== 'cancelled')
  const ends = mine.filter(m => m.ends_on >= today).map(m => m.ends_on as string).sort()
  const start = ends.length ? addDaysISO(ends[ends.length - 1], 1) : today
  const m: Row = {
    id: newId(), box_id: r.box_id, user_id: r.user_id, plan_id: plan.id, plan_name: plan.name, kind: plan.kind, starts_on: start,
    ends_on: addDaysISO(start, plan.duration_days - 1), classes_total: plan.kind === 'classes' ? plan.classes_count : null, classes_used: 0,
    status: 'active', frozen_on: null, created_by: me, created_at: now,
  }
  ;(store.memberships ??= []).push(m)
  ;(store.membership_events ??= []).push({ id: newId(), membership_id: m.id, box_id: r.box_id, user_id: r.user_id, type: mine.length ? 'renewed' : 'assigned', happened_on: today, reason: plan.name, days: null, created_by: me, created_at: now })
  Object.assign(r, { status: 'approved', decided_at: now, decided_by: me, membership_id: m.id })
  return { data: { ok: true, membership_id: m.id, starts_on: m.starts_on, ends_on: m.ends_on }, error: null }
}
