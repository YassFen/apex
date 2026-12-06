// DEMO MODE — the box_wellness() RPC of migration 018, computed on the in-memory store.
import { addDaysISO, todayISO } from '@/lib/utils/dates'
import type { Row, Store } from './engine'

export function demoWellnessRpc(store: Store, fn: string, args: Row, me: string): { data: any; error: any } | null {
  if (fn !== 'box_wellness') return null
  const box = args.p_box
  const staff = (store.boxes ?? []).some(b => b.id === box && b.owner_id === me)
    || (store.box_members ?? []).some(m => m.box_id === box && m.user_id === me && m.is_active !== false && (m.role === 'coach' || m.role === 'admin'))
  if (!staff) return { data: null, error: { message: 'not_allowed' } }

  const days = Math.max(1, Math.min(30, Math.round(Number(args.p_days ?? 7)) || 7))
  const today = todayISO()
  const from = addDaysISO(today, -(days - 1))
  const name = (id: string) => (store.profiles ?? []).find(p => p.id === id)?.full_name ?? 'Atleta'
  const wodDay = new Map((store.daily_wods ?? []).map(w => [w.id, w.scheduled_for as string]))
  const fb: Row[] = (store.wod_feedback ?? [])
    .filter(f => f.box_id === box && wodDay.has(f.daily_wod_id))
    .map(f => ({ ...f, day: wodDay.get(f.daily_wod_id) ?? '' }))
    .filter(f => f.day && f.day <= today)
  const inWindow = fb.filter(f => f.day >= from)

  // Pain: per area, the people who reported it (worst level, last day).
  const areas = new Map<string, Map<string, { level: 'pain' | 'tension'; last: string }>>()
  for (const f of inWindow) {
    if (!f.pain || f.pain === 'none') continue
    const list: string[] = f.pain_areas?.length ? f.pain_areas : ['otro']
    for (const a of list) {
      const people = areas.get(a) ?? new Map()
      const prev = people.get(f.user_id)
      people.set(f.user_id, {
        level: prev?.level === 'pain' || f.pain === 'pain' ? 'pain' : 'tension',
        last: prev && prev.last > f.day ? prev.last : f.day,
      })
      areas.set(a, people)
    }
  }
  const pain = [...areas.entries()].map(([area, people]) => ({
    area, count: people.size,
    people: [...people.entries()].map(([id, p]) => ({ id, name: name(id), level: p.level, last: p.last })).sort((x, y) => (x.last < y.last ? 1 : x.last > y.last ? -1 : x.name.localeCompare(y.name))),
  })).sort((a, b) => b.count - a.count || a.area.localeCompare(b.area))

  // Average effort per WOD day (only days with feedback, oldest first).
  const byDay = new Map<string, number[]>()
  for (const f of inWindow) byDay.set(f.day, [...(byDay.get(f.day) ?? []), f.effort])
  const effort = [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([d, e]) => ({ day: d, avg: Math.round((e.reduce((s, x) => s + x, 0) / e.length) * 10) / 10, n: e.length }))

  // Effort 4+ on 3 or more of the last 4 feedbacks.
  const byUser = new Map<string, typeof fb>()
  for (const f of fb) byUser.set(f.user_id, [...(byUser.get(f.user_id) ?? []), f])
  const hard_streak = [...byUser.entries()].map(([id, list]) => {
    const last4 = [...list].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.created_at < b.created_at ? 1 : -1)).slice(0, 4)
    return { id, name: name(id), n: last4.filter(f => f.effort >= 4).length, latest: last4[0]?.day ?? '' }
  }).filter(h => h.n >= 3 && h.latest >= from).map(({ latest: _l, ...h }) => h).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))

  // Today's check-ins of active members.
  const members = new Set((store.box_members ?? []).filter(m => m.box_id === box && m.is_active !== false).map(m => m.user_id))
  const checks = (store.daily_checkins ?? []).filter(c => c.day === today && members.has(c.user_id))
  const people = checks.map(c => ({ id: c.user_id, name: name(c.user_id), sleep: c.sleep, energy: c.energy, soreness: c.soreness ?? null }))
    .sort((a, b) => a.sleep + a.energy - (b.sleep + b.energy) || a.name.localeCompare(b.name))

  return { error: null, data: {
    pain, effort, hard_streak,
    today: { n: checks.length, low_energy: checks.filter(c => c.energy === 1).length, poor_sleep: checks.filter(c => c.sleep === 1).length, people },
  } }
}
