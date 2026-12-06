// Numbers behind the athlete home (hero band, insight cards, habit dots). Pure functions, no fetching.
import { addDaysISO, toDateInput, todayISO } from '@/lib/utils/dates'

export const XP_GOAL_DAY = 25
export const WEEK_TARGET_DAYS = 4
const XP_WOD = 25, XP_CLASS = 15, XP_PR = 40, XP_LOG = 5
const WEEK_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

export interface DayStat {
  date: string; label: string; today: boolean; future: boolean
  wod: number; cls: number; rec: number; log: number; xp: number; train: boolean
}
export interface HomeStats {
  today: string
  week: DayStat[]                                   // Monday .. Sunday of this week
  days30: { date: string; wod: boolean; cls: boolean }[] // oldest -> newest
  last7: { wod: number[]; xp: number[] }
  weekly: { cls: number[]; rec: number[]; train: number[] } // 4 rolling blocks of 7 days, oldest -> newest
}

const tally = (xs: string[]) => {
  const m = new Map<string, number>()
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1)
  return m
}

export function buildHomeStats({ resultDates, classDates, logDates, prDates }: {
  resultDates: string[]; classDates: string[]; logDates: string[]; prDates: string[]
}): HomeStats {
  const today = todayISO()
  const wodM = tally(resultDates.map(x => toDateInput(x)))
  const clsM = tally(classDates)
  const recM = tally(prDates.map(x => toDateInput(x)))
  const logM = tally(logDates)
  const n = (m: Map<string, number>, d: string) => m.get(d) ?? 0

  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = addDaysISO(today, -dow)
  const stat = (date: string, label = ''): DayStat => {
    const wod = n(wodM, date), cls = n(clsM, date), rec = n(recM, date), log = n(logM, date)
    return {
      date, label, today: date === today, future: date > today, wod, cls, rec, log,
      xp: wod * XP_WOD + cls * XP_CLASS + rec * XP_PR + log * XP_LOG, train: wod + cls + rec + log > 0,
    }
  }
  const week = WEEK_LABELS.map((l, i) => stat(addDaysISO(monday, i), l))
  const days30 = Array.from({ length: 30 }, (_, k) => {
    const d = addDaysISO(today, k - 29)
    return { date: d, wod: n(wodM, d) > 0, cls: n(clsM, d) > 0 }
  })
  const last7 = Array.from({ length: 7 }, (_, k) => stat(addDaysISO(today, k - 6)))
  const block = (b: number) => Array.from({ length: 7 }, (_, k) => stat(addDaysISO(today, -6 - 7 * (3 - b) + k)))
  const blocks = [0, 1, 2, 3].map(block)
  return {
    today, week, days30,
    last7: { wod: last7.map(d => (d.wod > 0 ? 1 : 0)), xp: last7.map(d => d.xp) },
    weekly: {
      cls: blocks.map(b => b.filter(d => d.cls > 0).length),
      rec: blocks.map(b => b.reduce((s, d) => s + d.rec, 0)),
      train: blocks.map(b => b.filter(d => d.train).length),
    },
  }
}
