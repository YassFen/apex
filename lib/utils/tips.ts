import { calcOneRM } from '@/lib/utils/rm-calculator'
import { addDaysISO, daysBetween } from '@/lib/utils/dates'
import { formatLoad, normName } from '@/lib/utils/load-history'
import type { Unit } from '@/lib/types/database'

/** Rules for the "Consejos" widget. Pure: everything comes in as arguments. */
export interface Tip { id: string; title: string; text: string; cta: string; href: string }

export interface TipInput {
  today: string
  unit: Unit
  /** pr_records with a load (1rm, 2rm, 3rm), lb. */
  prs: { name: string; metric: string; valueLb: number; date: string }[]
  /** Weight results of the last weeks (lb), with the lift they belong to. */
  recentLifts: { name: string; valueLb: number; date: string }[]
  /** wod_feedback rows, newest first. */
  feedback: { effort: number; pain: string; date: string }[]
  /** Days (YYYY-MM-DD) with any activity. */
  activeDays: string[]
  todayWod: { logged: boolean; boxId?: string } | null
}

const same = (a: string, b: string) => normName(a) === normName(b)

function rmTip(i: TipInput): Tip | null {
  const since = addDaysISO(i.today, -21)
  const names = [...new Set(i.prs.map(p => p.name))]
  for (const name of names) {
    const ones = i.prs.filter(p => same(p.name, name) && p.metric === '1rm')
    if (ones.length === 0) continue
    const rm = Math.max(...ones.map(p => p.valueLb))
    // A heavy lift logged in a WOD that isn't a record yet.
    const heavy = i.recentLifts.filter(l => same(l.name, name) && l.date >= since && l.valueLb >= rm * 0.95)
      .filter(l => !ones.some(o => o.date >= l.date && o.valueLb >= l.valueLb))
      .sort((a, b) => b.valueLb - a.valueLb)[0]
    if (heavy) {
      return { id: `rm-${name}`, title: `Listo para un nuevo RM de ${name}`, cta: 'Registrar RM', href: '/prs',
        text: `Levantaste ${formatLoad(heavy.valueLb, i.unit)}, muy cerca de tu RM de ${formatLoad(rm, i.unit)}. Anótalo si fue tu máximo.` }
    }
    // A recent 2RM/3RM whose Epley estimate beats the 1RM.
    const est = i.prs.filter(p => same(p.name, name) && /^[23]rm$/.test(p.metric) && p.date >= since)
      .map(p => ({ p, e: calcOneRM(p.valueLb, Number(p.metric[0])) })).sort((a, b) => b.e - a.e)[0]
    if (est && est.e > rm) {
      return { id: `rm-${name}`, title: `Listo para un nuevo RM de ${name}`, cta: 'Registrar RM', href: '/prs',
        text: `Tu ${est.p.metric.toUpperCase()} de ${formatLoad(est.p.valueLb, i.unit)} equivale a unos ${formatLoad(est.e, i.unit)}, más que tu RM de ${formatLoad(rm, i.unit)}.` }
    }
  }
  return null
}

function heavyWeekTip(i: TipInput): { tip: Tip; pain: boolean } | null {
  const weekAgo = addDaysISO(i.today, -7)
  const pain = i.feedback.some(f => f.date >= weekAgo && f.pain !== 'none' && f.pain)
  const last3 = i.feedback.slice(0, 3)
  const hard = last3.length === 3 && last3.reduce((s, f) => s + f.effort, 0) / 3 >= 4
  if (!pain && !hard) return null
  return {
    pain,
    tip: {
      id: 'heavy-week', title: 'Semana pesada', cta: 'Ver el WOD', href: '/wod',
      text: pain ? 'Marcaste molestias esta semana. Hoy te conviene la versión escalada.' : 'Tus últimos entrenos fueron muy exigentes. Hoy te conviene la versión escalada.',
    },
  }
}

function streakTip(i: TipInput): Tip | null {
  if (!i.todayWod || i.todayWod.logged) return null
  const days = new Set(i.activeDays)
  if (days.has(i.today)) return null
  const start = days.has(addDaysISO(i.today, -1)) ? addDaysISO(i.today, -1) : days.has(addDaysISO(i.today, -2)) ? addDaysISO(i.today, -2) : null
  if (!start) return null
  let n = 0
  for (let d = start; days.has(d); d = addDaysISO(d, -1)) n++
  if (n < 2) return null
  return {
    id: 'streak', title: 'Tu racha está en juego', cta: 'Registrar resultado',
    href: i.todayWod.boxId ? `/wod?box=${i.todayWod.boxId}` : '/wod',
    text: `Llevas ${n} días seguidos. Entrena hoy y regístralo para no cortarla.`,
  }
}

function comebackTip(i: TipInput): Tip | null {
  const last = [...i.activeDays].sort().pop()
  if (!last) return null
  const gap = daysBetween(last, i.today)
  if (gap < 7) return null
  return {
    id: 'comeback', title: 'Vuelve de a poco', cta: i.todayWod ? 'Ver el WOD' : 'Abrir timer', href: i.todayWod ? '/wod' : '/timer',
    text: `Llevas ${gap} días sin entrenar. Empieza suave: baja la carga y cuida la técnica.`,
  }
}

/** At most two tips, safety first. */
export function computeTips(i: TipInput): Tip[] {
  const heavy = heavyWeekTip(i)
  const list = [heavy?.tip ?? null, heavy?.pain ? null : rmTip(i), streakTip(i), comebackTip(i)]
  return list.filter((t): t is Tip => !!t).slice(0, 2)
}
