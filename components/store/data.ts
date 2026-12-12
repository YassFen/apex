// Server-side loaders shared by /plan and /store (athlete side of the plans store).
import { cookies } from 'next/headers'
import { ACTIVE_BOX_COOKIE } from '@/lib/constants/cookies'
import { currentMembership, upcomingMembership, planSnapshot, type PlanRequest, type PlanSnapshot } from '@/lib/utils/membership'
import type { Membership } from '@/lib/types/database'

export type BoxLite = { id: string; name: string }

/** Boxes where the person is an active member, and the one to show: ?box=, else the box picked in the app, else the first. */
export async function pickMemberBox(supabase: any, userId: string, wanted?: string | null): Promise<{ box: BoxLite | null; boxes: BoxLite[] }> {
  const { data } = await supabase.from('box_members').select('box_id, boxes(id, name)').eq('user_id', userId).eq('is_active', true).limit(20)
  const boxes: BoxLite[] = []
  for (const m of (data ?? []) as any[]) {
    const id = (m.boxes?.id ?? m.box_id) as string | undefined
    if (id && !boxes.some(b => b.id === id)) boxes.push({ id, name: (m.boxes?.name as string) ?? 'Mi box' })
  }
  let picked = wanted ?? null
  if (!picked) { try { picked = (await cookies()).get(ACTIVE_BOX_COOKIE)?.value ?? null } catch { /* outside a request */ } }
  return { box: boxes.find(b => b.id === picked) ?? boxes[0] ?? null, boxes }
}

/** The person's purchase requests in a box. `missing` when 020 hasn't run. */
export async function loadMyRequests(supabase: any, boxId: string, userId: string): Promise<{ requests: PlanRequest[]; missing: boolean }> {
  const res = await supabase.from('plan_requests').select('*').eq('box_id', boxId).eq('user_id', userId).order('created_at', { ascending: false }).limit(20)
  // Any error (usually the table not existing yet) hides requests instead of breaking the screen.
  if (res.error) return { requests: [], missing: true }
  return { requests: (res.data ?? []) as PlanRequest[], missing: false }
}

/** What the "Tu plan" home widget shows. Null = no plan; undefined = plans not available (hide). */
export type HomePlan = PlanSnapshot & { boxId: string; boxName: string | null; upcoming: { name: string; startsOn: string } | null }

/**
 * The plan for the home widget: in the box picked in the app if it has one, else the first
 * box with a plan in force (bounded: the latest 60 periods across the person's boxes).
 */
export async function loadHomePlan(supabase: any, userId: string, boxIds: string[], today: string): Promise<HomePlan | null | undefined> {
  if (!boxIds.length) return undefined
  const res = await supabase.from('memberships').select('*, boxes(name)').eq('user_id', userId).in('box_id', boxIds)
    .order('starts_on', { ascending: false }).limit(60)
  if (res.error) return undefined
  const rows = (res.data ?? []) as (Membership & { boxes?: { name?: string } | null })[]
  let picked: string | null = null
  try { picked = (await cookies()).get(ACTIVE_BOX_COOKIE)?.value ?? null } catch { /* outside a request */ }
  const order = [...(picked && boxIds.includes(picked) ? [picked] : []), ...boxIds.filter(b => b !== picked)]
  const pick = (withCurrent: boolean) => {
    for (const id of order) {
      const mine = rows.filter(r => r.box_id === id)
      const cur = currentMembership(mine, today)
      const next = upcomingMembership(mine, today)
      if (withCurrent ? cur : next) return { id, mine, cur, next }
    }
    return null
  }
  const hit = pick(true) ?? pick(false)
  if (!hit) return null
  const name = (hit.mine[0]?.boxes?.name as string | undefined) ?? null
  if (!hit.cur) {
    const n = hit.next as Membership
    return { ...planSnapshot(n, today), boxId: hit.id, boxName: boxIds.length > 1 ? name : null, upcoming: { name: n.plan_name, startsOn: n.starts_on } }
  }
  return {
    ...planSnapshot(hit.cur, today), boxId: hit.id, boxName: boxIds.length > 1 ? name : null,
    upcoming: hit.next ? { name: hit.next.plan_name, startsOn: hit.next.starts_on } : null,
  }
}
