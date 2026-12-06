/* Shared types and loaders for the wellness features (check-in, feedback, coach alerts). Works with the server or browser client. */

export const AREA_LABEL: Record<string, string> = {
  cuello: 'Cuello', hombro: 'Hombro', codo: 'Codo', muneca: 'Muñeca', espalda_alta: 'Espalda alta',
  espalda_baja: 'Espalda baja', cadera: 'Cadera', rodilla: 'Rodilla', tobillo: 'Tobillo', otro: 'Otro',
}
export const areaLabel = (k: string) => AREA_LABEL[k] ?? 'Otro'

export type WellnessPerson = { id: string; name: string }
export interface Wellness {
  pain: { area: string; count: number; people: (WellnessPerson & { level: string; last: string | null })[] }[]
  effort: { day: string; avg: number; n: number }[]
  hardStreak: (WellnessPerson & { n: number })[]
  today: { n: number; lowEnergy: number; poorSleep: number; people: (WellnessPerson & { sleep: number | null; energy: number | null; soreness: number | null })[] }
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : [])

/** Normalizes the box_wellness JSON; anything unexpected becomes empty. */
export function parseWellness(raw: any): Wellness | null {
  if (!raw || typeof raw !== 'object') return null
  const t = raw.today ?? {}
  return {
    pain: arr(raw.pain).map(p => ({
      area: String(p.area ?? 'otro'), count: Number(p.count) || arr(p.people).length,
      people: arr(p.people).map(x => ({ id: String(x.id), name: String(x.name ?? 'Atleta'), level: String(x.level ?? 'tension'), last: x.last ?? null })),
    })).filter(p => p.count > 0),
    effort: arr(raw.effort).map(e => ({ day: String(e.day).slice(0, 10), avg: Number(e.avg) || 0, n: Number(e.n) || 0 })),
    hardStreak: arr(raw.hard_streak).map(h => ({ id: String(h.id), name: String(h.name ?? 'Atleta'), n: Number(h.n) || 0 })).filter(h => h.n > 0),
    today: {
      n: Number(t.n) || 0, lowEnergy: Number(t.low_energy) || 0, poorSleep: Number(t.poor_sleep) || 0,
      people: arr(t.people).map(x => ({ id: String(x.id), name: String(x.name ?? 'Atleta'), sleep: x.sleep ?? null, energy: x.energy ?? null, soreness: x.soreness ?? null })),
    },
  }
}

/** box_wellness for a box; null when the function isn't there yet or the person isn't staff. */
export async function loadWellness(supabase: any, boxId: string, days = 7): Promise<Wellness | null> {
  try {
    const { data, error } = await supabase.rpc('box_wellness', { p_box: boxId, p_days: days })
    if (error) return null
    return parseWellness(Array.isArray(data) ? data[0] : data)
  } catch { return null }
}

/** True when today's check-in card should be offered: switched on and not answered yet. Any error hides it. */
export async function shouldAskCheckin(supabase: any, profile: { id: string; checkin_enabled?: boolean | null }, today: string): Promise<boolean> {
  if (profile.checkin_enabled === false) return false
  try {
    const { data, error } = await supabase.from('daily_checkins').select('day').eq('user_id', profile.id).eq('day', today).limit(1)
    if (error) return false
    return ((data ?? []) as any[]).length === 0
  } catch { return false }
}
