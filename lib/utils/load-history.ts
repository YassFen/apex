import { calcOneRM } from '@/lib/utils/rm-calculator'
import { kgToLb, lbToKg } from '@/lib/utils/units'
import type { Unit } from '@/lib/types/database'

/* Pure helpers for "La última vez" and the suggested load of a WOD. All weights are kept in lb. */

export const normName = (s: string) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
const sameLift = (a: string, b: string) => { const x = normName(a), y = normName(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)) }
const isLiftCategory = (c: unknown) => c === 'weightlifting' || c === 'olympic'

/** A weight result the athlete logged on a past WOD (lb), with the movements of that WOD. */
export interface PastLift {
  date: string
  valueLb: number
  movements: { name: string; reps: string; lift: boolean }[]
}
/** A pr_records entry with a load (1rm / 2rm / 3rm), in lb. */
export interface PrEntry { name: string; metric: string; valueLb: number; date: string }
export interface LoadHistory { wods: PastLift[]; prs: PrEntry[] }

export interface LoadSuggestion {
  movement: string
  last: { date: string; loadLb: number; pct: number | null; estimated: boolean } | null
  today: { loadLb: number; pct: number | null } | null
  diff: { loadLb: number; pct: number | null } | null
}

/** "100 kg" / "225 lb" → lb. Without a unit it takes the athlete's. */
export function parseLoadLb(raw: unknown, fallback: Unit): number | null {
  const m = String(raw ?? '').replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(kgs?|lbs?)?/i)
  if (!m) return null
  const n = Number(m[1])
  if (!(n > 0)) return null
  const u = m[2] ? (m[2].toLowerCase().startsWith('k') ? 'kg' : 'lb') : fallback
  return u === 'kg' ? kgToLb(n) : n
}

/** What a coach wrote in a movement's load: "75%", "70-80% RM", "100 kg", "225 lb". */
export function parsePrescription(raw: unknown): { pct: number } | { lb: number } | null {
  const s = String(raw ?? '').replace(/,/g, '.')
  const range = s.match(/(\d+(?:\.\d+)?)\s*(?:-|–|a)\s*(\d+(?:\.\d+)?)\s*%/)
  if (range) return { pct: (Number(range[1]) + Number(range[2])) / 2 }
  const pct = s.match(/(\d+(?:\.\d+)?)\s*%/)
  if (pct && Number(pct[1]) > 0) return { pct: Number(pct[1]) }
  const w = s.match(/(\d+(?:\.\d+)?)\s*(kgs?|lbs?)\b/i)
  if (w && Number(w[1]) > 0) return { lb: w[2].toLowerCase().startsWith('k') ? kgToLb(Number(w[1])) : Number(w[1]) }
  return null
}

/** Rounds to what fits on the bar: 2.5 kg or 5 lb. */
export function roundLoadLb(lb: number, unit: Unit): number {
  if (unit === 'kg') return kgToLb(Math.round((lb * 0.453592) / 2.5) * 2.5)
  return Math.round(lb / 5) * 5
}

const toUnitNum = (lb: number, unit: Unit) => unit === 'kg' ? Math.round(lbToKg(lb) * 2) / 2 : Math.round(lb)
const es = (n: number) => String(n).replace('.', ',')

export function formatLoad(lb: number, unit: Unit): string {
  return `${es(toUnitNum(lb, unit))} ${unit}`
}

/** "+2,5 kg · +5%" (or "Igual"). */
export function formatDiff(d: { loadLb: number; pct: number | null }, unit: Unit): string {
  const step = unit === 'kg' ? Math.round((lbToKg(d.loadLb)) * 2) / 2 : Math.round(d.loadLb)
  const pct = d.pct === null ? null : Math.round(d.pct)
  if (step === 0 && (pct === null || pct === 0)) return 'Igual que la última vez'
  const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '')
  const parts = [`${sign(step)}${es(Math.abs(step))} ${unit}`]
  if (pct !== null) parts.push(`${sign(pct)}${Math.abs(pct)}%`)
  return parts.join(' · ')
}

/** The athlete's best 1RM up to a date; otherwise an Epley estimate from heavier-rep records up to it. */
function oneRmAt(name: string, date: string, prs: PrEntry[]): { lb: number; estimated: boolean } | null {
  const upTo = prs.filter(p => p.date <= date && sameLift(p.name, name))
  const ones = upTo.filter(p => p.metric === '1rm')
  if (ones.length) return { lb: Math.max(...ones.map(p => p.valueLb)), estimated: false }
  const est = upTo.map(p => { const n = Number(p.metric.replace('rm', '')); return n > 1 ? calcOneRM(p.valueLb, n) : 0 }).filter(v => v > 0)
  return est.length ? { lb: Math.max(...est), estimated: true } : null
}

function lastTimeOf(movement: string, before: string, h: LoadHistory): { date: string; loadLb: number; pct: number | null; estimated: boolean } | null {
  // 1) The most recent past WOD with this movement and a logged weight.
  const wod = h.wods
    .filter(w => w.date < before && w.valueLb > 0)
    .filter(w => {
      const mine = w.movements.filter(m => sameLift(m.name, movement))
      if (mine.length === 0) return false
      // A WOD with several lifts has one weight for all of them: we can't tell which it was.
      return w.movements.filter(m => m.lift).length <= 1
    })
    .sort((a, b) => b.date.localeCompare(a.date))[0]
  if (wod) {
    const rm = oneRmAt(movement, wod.date, h.prs)
    if (rm && !rm.estimated) return { date: wod.date, loadLb: wod.valueLb, pct: (wod.valueLb / rm.lb) * 100, estimated: false }
    const reps = Number(wod.movements.find(m => sameLift(m.name, movement))?.reps)
    if (reps > 1 && reps <= 12) {
      const est = rm?.lb ?? calcOneRM(wod.valueLb, reps)
      return { date: wod.date, loadLb: wod.valueLb, pct: (wod.valueLb / Math.max(est, wod.valueLb)) * 100, estimated: true }
    }
    return { date: wod.date, loadLb: wod.valueLb, pct: rm ? (wod.valueLb / rm.lb) * 100 : null, estimated: !!rm }
  }
  // 2) The most recent personal record with a load.
  const pr = h.prs.filter(p => p.date < before && sameLift(p.name, movement)).sort((a, b) => b.date.localeCompare(a.date))[0]
  if (!pr) return null
  const n = Number(pr.metric.replace('rm', ''))
  const rm = oneRmAt(movement, pr.date, h.prs)
  if (pr.metric === '1rm') return { date: pr.date, loadLb: pr.valueLb, pct: 100, estimated: false }
  const est = rm?.lb ?? (n > 1 ? calcOneRM(pr.valueLb, n) : null)
  return { date: pr.date, loadLb: pr.valueLb, pct: est ? (pr.valueLb / Math.max(est, pr.valueLb)) * 100 : null, estimated: !rm || rm.estimated }
}

/**
 * For one movement of a WOD: what the athlete lifted last time, what today's prescription means, and the difference.
 * `date` is the WOD's day, `currentRmLb` the athlete's 1RM today (null if unknown).
 */
export function suggestLoad(opts: { movement: string; prescribed?: unknown; date: string; unit: Unit; currentRmLb: number | null; history: LoadHistory }): LoadSuggestion {
  const { movement, prescribed, date, unit, currentRmLb, history } = opts
  const last = lastTimeOf(movement, date, history)
  const rx = parsePrescription(prescribed)
  let today: LoadSuggestion['today'] = null
  if (rx && 'pct' in rx && currentRmLb) {
    const lb = roundLoadLb(currentRmLb * rx.pct / 100, unit)
    today = { loadLb: lb, pct: (lb / currentRmLb) * 100 }
  } else if (rx && 'lb' in rx) {
    const lb = roundLoadLb(rx.lb, unit)
    today = { loadLb: lb, pct: currentRmLb ? (lb / currentRmLb) * 100 : null }
  }
  const diff = last && today
    ? { loadLb: today.loadLb - last.loadLb, pct: last.pct !== null && today.pct !== null ? today.pct - last.pct : null }
    : null
  return { movement, last, today, diff }
}

/* ── Raw rows → pure inputs (used by the pages) ─────────────────────────── */

/** wod_results rows (weight type) with their daily_wods embed → past lifts of one box before a date. */
export function toPastLifts(rows: any[], unit: Unit, opts?: { boxId?: string; before?: string }): PastLift[] {
  const out: PastLift[] = []
  for (const r of rows ?? []) {
    const w = r?.daily_wods
    if (!w || !Array.isArray(w.movements)) continue
    if (opts?.boxId && w.box_id !== opts.boxId) continue
    if (opts?.before && !(String(w.scheduled_for) < opts.before)) continue
    const lb = parseLoadLb(r.result_value, unit)
    if (!lb) continue
    out.push({
      date: String(w.scheduled_for),
      valueLb: lb,
      movements: (w.movements as any[]).map(m => ({
        name: String(m?.name ?? ''), reps: String(m?.reps ?? ''),
        // Older WODs have no category: a prescribed load marks the lift.
        lift: m?.category ? isLiftCategory(m.category) : !!parsePrescription(m?.weight),
      })).filter(m => m.name),
    })
  }
  return out
}

/** pr_records rows (with movements(name)) → entries with a load. */
export function toPrEntries(rows: any[]): PrEntry[] {
  return (rows ?? [])
    .filter(r => r?.movements?.name && /^[123]rm$/.test(String(r.metric)) && Number(r.value_lb) > 0)
    .map(r => ({ name: String(r.movements.name), metric: String(r.metric), valueLb: Number(r.value_lb), date: String(r.recorded_at).slice(0, 10) }))
}
