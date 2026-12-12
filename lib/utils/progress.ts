// Leagues, XP rules, streaks and medals. The database (migrations 014/017) awards the XP; this file names it.
// Medals ("medallones") are display-only: computed from data the athlete already has, they don't add XP.

export interface League { key: string; name: string; min: number; tone: string; ring: string }

// Tones use the app's tokens only.
export const LEAGUES: League[] = [
  { key: 'bronce',   name: 'Bronce',   min: 0,     tone: 'text-or',  ring: 'bg-or/15' },
  { key: 'plata',    name: 'Plata',    min: 600,   tone: 'text-mu',  ring: 'bg-mu/15' },
  { key: 'oro',      name: 'Oro',      min: 1800,  tone: 'text-ac',  ring: 'bg-ac/15' },
  { key: 'platino',  name: 'Platino',  min: 4000,  tone: 'text-bl',  ring: 'bg-bl/15' },
  { key: 'diamante', name: 'Diamante', min: 8000,  tone: 'text-pu',  ring: 'bg-pu/15' },
  { key: 'elite',    name: 'Élite',    min: 15000, tone: 'text-rd',  ring: 'bg-rd/15' },
]

export function leagueFor(total: number): { league: League; next: League | null; pct: number; toNext: number } {
  let i = 0
  while (i + 1 < LEAGUES.length && total >= LEAGUES[i + 1].min) i++
  const league = LEAGUES[i], next = LEAGUES[i + 1] ?? null
  const pct = next ? Math.min(100, Math.round(((total - league.min) / (next.min - league.min)) * 100)) : 100
  return { league, next, pct, toNext: next ? next.min - total : 0 }
}

/** The formal XP table shown in Liga. Same numbers as award_xp() and its triggers. */
export const XP_RULES: { kind: string; label: string; detail?: string; points: string }[] = [
  { kind: 'class',       label: 'Asistencia a clase',      points: '+15' },
  { kind: 'wod',         label: 'WOD del día',             points: '+25' },
  { kind: 'pr',          label: 'Nuevo RM',                detail: 'Hasta 3 por día', points: '+40' },
  { kind: 'benchmark',   label: 'Benchmark',               detail: 'Hasta 2 por día', points: '+20' },
  { kind: 'lift',        label: 'Otro levantamiento',      detail: 'Sin récord nuevo, hasta 3 por día', points: '+10' },
  { kind: 'log',         label: 'Entreno propio',          points: '+5' },
  { kind: 'streak',      label: 'Rachas',                  detail: '3, 7, 14, 30, 60, 100, 200 y 365 días', points: '+30 a +2000' },
  { kind: 'competition', label: 'Competencia del box',     detail: 'Participar +40. Podio confirmado por tu coach: 1° +200, 2° +120, 3° +80', points: '+40 a +200' },
  { kind: 'challenge',   label: 'Reto completado',         detail: 'Retos de APEX: cada uno dice cuánto da', points: 'Según el reto' },
]

/** Streak bonuses (same numbers as award_xp). */
export const STREAK_BONUS: [number, number][] = [[3, 30], [7, 70], [14, 150], [30, 300], [60, 600], [100, 1000], [200, 1500], [365, 2000]]

export const KIND_LABEL: Record<string, string> = {
  wod: 'WOD del día', class: 'Clase', pr: 'Nuevo récord', lift: 'Levantamiento', benchmark: 'Benchmark', log: 'Entreno propio',
  streak: 'Bonus de racha', squad: 'Entreno en equipo', competition: 'Competencia', challenge: 'Reto completado',
}

export const METRIC_LABEL: Record<string, (n: number) => string> = {
  days: n => `${n} ${n === 1 ? 'día' : 'días'} entrenando`,
  wods: n => `${n} ${n === 1 ? 'WOD' : 'WODs'}`,
  classes: n => `${n} ${n === 1 ? 'clase' : 'clases'}`,
  prs: n => `${n} ${n === 1 ? 'récord' : 'récords'}`,
  xp: n => `${n} XP`,
}

export interface ChallengeInfo {
  id: string; title: string; description: string | null; metric: string; target: number; reward: number
  starts_on: string; ends_on: string; progress: number; done: boolean
}
export interface Progress {
  total: number; week: number; today: number; trained_today: boolean; streak: number; best_streak: number
  last_day: string | null; public: boolean; recent: { kind: string; points: number; day: string; created_at: string }[]
  days: string[]; challenges: ChallengeInfo[]
  /** Still returned by my_progress(); duplas/cuartetos are no longer shown. */
  squads?: unknown[]
}
export interface RankRow { user_id: string; full_name: string; avatar_url: string | null; xp: number; total: number }

/** Current and best streak of a set of training days: one rest day in between is fine, two break it. */
export function streakOf(days: string[], today: string): { current: number; best: number; start: string | null } {
  const sorted = [...new Set(days)].sort()
  const diff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
  let run = 0, best = 0, start: string | null = null, prev: string | null = null
  for (const d of sorted) {
    if (!prev || diff(prev, d) > 2) { run = 1; start = d } else run++
    best = Math.max(best, run); prev = d
  }
  if (!prev || diff(prev, today) > 2) return { current: 0, best, start: null }
  return { current: run, best, start }
}

/* ── Medals ("medallones") ──────────────────────────────────────────────── */

/** What the medals are computed from. Built server-side in app/(dashboard)/league/page.tsx. */
export interface AchievementStats {
  wods: number              // WOD results logged
  bestStreak: number        // best streak, in days
  records: number           // lifts logged (pr_records)
  newPrs: number            // new records that earned XP
  bestMonthClasses: number  // most classes attended in one calendar month
  benchmarks: number        // benchmarks logged
  boxChallenges: number     // box challenges completed
  monthlyChallenges: number // box challenges lasting a month or more, completed
}
export const EMPTY_STATS: AchievementStats = { wods: 0, bestStreak: 0, records: 0, newPrs: 0, bestMonthClasses: 0, benchmarks: 0, boxChallenges: 0, monthlyChallenges: 0 }

export type MedalIcon = 'wod' | 'streak' | 'rm' | 'class' | 'benchmark' | 'challenge' | 'month'
export interface Achievement {
  key: string; name: string; detail: string; icon: MedalIcon
  /** The league whose stretch of the path this medal belongs to. */
  tier: string
  stat: keyof AchievementStats; goal: number
  /** "Te falta…" text for a locked medal, given how much is missing. */
  left: (n: number) => string
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const faltan = (n: number) => (n === 1 ? 'Te falta' : 'Te faltan')

export const ACHIEVEMENTS: Achievement[] = [
  { key: 'wod-1',       name: 'Primer WOD',          detail: 'Registra tu primer WOD del día',       icon: 'wod',       tier: 'bronce',   stat: 'wods',              goal: 1,   left: () => 'Te falta registrar un WOD' },
  { key: 'rm-1',        name: 'Primer RM',           detail: 'Anota tu primer levantamiento',        icon: 'rm',        tier: 'bronce',   stat: 'records',           goal: 1,   left: () => 'Te falta anotar un levantamiento' },
  { key: 'bench-1',     name: 'Primer benchmark',    detail: 'Registra un benchmark (Fran, Grace…)', icon: 'benchmark', tier: 'bronce',   stat: 'benchmarks',        goal: 1,   left: () => 'Te falta registrar un benchmark' },
  { key: 'wod-10',      name: '10 WODs',             detail: 'Registra 10 WODs del día',             icon: 'wod',       tier: 'plata',    stat: 'wods',              goal: 10,  left: n => `${faltan(n)} ${plural(n, 'WOD', 'WODs')}` },
  { key: 'streak-7',    name: 'Racha de 7 días',     detail: 'Entrena 7 días sin dos descansos seguidos', icon: 'streak', tier: 'plata', stat: 'bestStreak',       goal: 7,   left: n => `${faltan(n)} ${plural(n, 'día', 'días')} de racha` },
  { key: 'challenge-1', name: 'Reto del box',        detail: 'Completa un reto de tu box',           icon: 'challenge', tier: 'plata',    stat: 'boxChallenges',     goal: 1,   left: () => 'Te falta completar un reto del box' },
  { key: 'wod-50',      name: '50 WODs',             detail: 'Registra 50 WODs del día',             icon: 'wod',       tier: 'oro',      stat: 'wods',              goal: 50,  left: n => `${faltan(n)} ${plural(n, 'WOD', 'WODs')}` },
  { key: 'rm-5',        name: '5 RMs nuevos',        detail: 'Rompe 5 récords personales',           icon: 'rm',        tier: 'oro',      stat: 'newPrs',            goal: 5,   left: n => `${faltan(n)} ${plural(n, 'récord', 'récords')}` },
  { key: 'class-10',    name: '10 clases en un mes', detail: 'Asiste a 10 clases en el mismo mes',   icon: 'class',     tier: 'oro',      stat: 'bestMonthClasses',  goal: 10,  left: n => `${faltan(n)} ${plural(n, 'clase', 'clases')} en un mes` },
  { key: 'streak-30',   name: 'Racha de 30 días',    detail: 'Sostén una racha de 30 días',          icon: 'streak',    tier: 'platino',  stat: 'bestStreak',        goal: 30,  left: n => `${faltan(n)} ${plural(n, 'día', 'días')} de racha` },
  { key: 'month-1',     name: 'Reto mensual',        detail: 'Completa un reto del box de un mes',   icon: 'month',     tier: 'platino',  stat: 'monthlyChallenges', goal: 1,   left: () => 'Te falta completar un reto mensual' },
  { key: 'wod-100',     name: '100 WODs',            detail: 'Registra 100 WODs del día',            icon: 'wod',       tier: 'diamante', stat: 'wods',              goal: 100, left: n => `${faltan(n)} ${plural(n, 'WOD', 'WODs')}` },
]

export interface MedalState { a: Achievement; earned: boolean; value: number; pct: number; missing: string }

export function medalsFor(stats: AchievementStats): MedalState[] {
  return ACHIEVEMENTS.map(a => {
    const value = Math.max(0, Number(stats[a.stat]) || 0)
    const earned = value >= a.goal
    return { a, earned, value, pct: Math.min(100, Math.round((value / a.goal) * 100)), missing: earned ? '' : a.left(a.goal - value) }
  })
}

/** Most dates that fall in one calendar month (YYYY-MM-DD strings). */
export function bestMonthCount(dates: string[]): number {
  const by = new Map<string, number>()
  for (const d of dates) by.set(d.slice(0, 7), (by.get(d.slice(0, 7)) ?? 0) + 1)
  return Math.max(0, ...by.values())
}

/** A box challenge that lasts a calendar month or more counts as a monthly challenge. */
export const isMonthlyChallenge = (startsOn: string, endsOn: string) =>
  Math.round((Date.parse(endsOn) - Date.parse(startsOn)) / 86_400_000) + 1 >= 28
