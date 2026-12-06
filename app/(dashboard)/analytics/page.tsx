import { pickCoachBox } from '@/lib/utils/coach-boxes'
import { WOD_TYPE_META } from '@/lib/utils/wod-types'
import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/session'
import { redirect } from 'next/navigation'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { ListGroup, SectionHeader } from '@/components/ui/kit'
import { AnalyticsView, type AnalyticsMetric } from '@/components/analytics/AnalyticsView'
import { selectAll } from '@/lib/utils/admin-box'
import type { Profile } from '@/lib/types/database'
import { formatDateOnly, todayISO, addDaysISO, toDateInput } from '@/lib/utils/dates'

const CAT_LABELS: Record<string, string> = {
  weightlifting: 'Halterofilia', olympic: 'Olímpicos',
  gymnastics: 'Gimnásticos', cardio: 'Cardio', benchmark: 'Benchmarks',
}

export default async function AnalyticsPage() {
  const supabase = await createClient()
  const user = await getUser()
  if (!user) redirect('/auth/login')

  const profileData = await getProfile(user.id)
  const profile = profileData as Profile | null
  if (!profile) redirect('/auth/login')

  // ── Coach analytics ─────────────────────────────────────────────────────────
  const { box: coachBox } = await pickCoachBox(supabase, user.id)
  // Staff = owner of a box or coach/admin member of one (not the profile's own role).
  if (coachBox || profile.role === 'coach') {
    const box = coachBox

    if (!box) {
      return (
        <>
          <Topbar title="Estadísticas" profile={profile} />
          <div className="p-4 lg:p-6">
            <Card className="text-center py-12">
              <div className="text-mu text-sm">Crea tu box primero para ver estadísticas.</div>
            </Card>
          </div>
        </>
      )
    }

    // Published WODs from the last 120 days (no future ones), and the results logged on them.
    const today = todayISO()
    const DAYS = 120
    const since = addDaysISO(today, -(DAYS - 1))
    const [{ data: members }, { data: wods }] = await Promise.all([
      supabase.from('box_members').select('user_id, role').eq('box_id', box.id).eq('is_active', true),
      supabase.from('daily_wods').select('id, scheduled_for, type, title')
        .eq('box_id', box.id).eq('is_live', true)
        .gte('scheduled_for', since).lte('scheduled_for', today)
        .order('scheduled_for', { ascending: false }).limit(400),
    ])
    const wodList = (wods ?? []) as any[]
    // Long id lists in .in() overflow the request URL: ask in chunks, and page the rows.
    const wodIds = wodList.map(w => w.id as string)
    const chunks: string[][] = []
    for (let i = 0; i < wodIds.length; i += 40) chunks.push(wodIds.slice(i, i + 40))
    const results = (await Promise.all(chunks.map(async ids =>
      (await selectAll(() => supabase.from('wod_results').select('id, daily_wod_id, user_id, rx_level').in('daily_wod_id', ids).order('id'))).data as any[]
    ))).flat()
    const athleteIds = ((members ?? []) as any[]).filter(m => m.role === 'athlete').map(m => m.user_id as string)
    const recRes = athleteIds.length
      ? await supabase.from('pr_records').select('user_id, recorded_at').in('user_id', athleteIds).gte('recorded_at', `${since}T00:00:00`)
      : { data: [] as any[], error: null }

    const dateOf = new Map(wodList.map(w => [w.id as string, w.scheduled_for as string]))
    const dates = Array.from({ length: DAYS }, (_, k) => addDaysISO(since, k))
    const resPerDay = new Map<string, number>(), rxPerDay = new Map<string, number>(), wodsPerDay = new Map<string, number>(), recPerDay = new Map<string, number>()
    const whoPerDay = new Map<string, Set<string>>()
    for (const w of wodList) wodsPerDay.set(w.scheduled_for, (wodsPerDay.get(w.scheduled_for) ?? 0) + 1)
    for (const r of results) {
      const d = dateOf.get(r.daily_wod_id)
      if (!d) continue
      resPerDay.set(d, (resPerDay.get(d) ?? 0) + 1)
      if (r.rx_level === 'rx' || r.rx_level === 'rx+') rxPerDay.set(d, (rxPerDay.get(d) ?? 0) + 1)
      const set = whoPerDay.get(d) ?? new Set<string>(); set.add(r.user_id); whoPerDay.set(d, set)
    }
    for (const r of ((recRes.error ? [] : recRes.data ?? []) as any[])) { const d = toDateInput(r.recorded_at); recPerDay.set(d, (recPerDay.get(d) ?? 0) + 1) }
    const daily = (m: Map<string, number>) => dates.map(d => ({ date: d, value: m.get(d) ?? 0 }))
    const last14 = (m: Map<string, number>) => dates.slice(-14).map(d => m.get(d) ?? 0)
    const sum = (m: Map<string, number>, n: number) => dates.slice(-n).reduce((s, d) => s + (m.get(d) ?? 0), 0)

    const athletes = athleteIds.length
    const totalResults = results.length
    const rxCount = results.filter(r => r.rx_level === 'rx' || r.rx_level === 'rx+').length
    const rxPct = totalResults > 0 ? Math.round((rxCount / totalResults) * 100) : 0
    const wodsByType: Record<string, number> = {}
    wodList.forEach(w => { wodsByType[w.type] = (wodsByType[w.type] ?? 0) + 1 })
    const whoCount = new Map(dates.map(d => [d, whoPerDay.get(d)?.size ?? 0]))
    const rxSeries = dates.filter(d => (resPerDay.get(d) ?? 0) > 0).map(d => ({ date: d, value: Math.round(((rxPerDay.get(d) ?? 0) / (resPerDay.get(d) ?? 1)) * 100) }))

    const metrics: AnalyticsMetric[] = [
      { key: 'activity', group: 'Actividad', title: 'Asistencia', period: 'Atletas por día', value: String(sum(whoCount, 14) ? Math.round(sum(whoCount, 14) / 14) : 0), unit: 'atletas/día',
        spark: last14(whoCount), bars: true, tone: 'text-ac',
        detail: { kind: 'chart', info: { title: '¿Qué es la asistencia?', body: 'Cuenta cuántos atletas distintos registraron el WOD cada día. Si baja varias semanas seguidas, es buen momento para escribirles.' },
          tabs: [{ key: 'athletes', label: 'Atletas', icon: 'users', unit: 'atletas', points: daily(whoCount), mode: 'bars', tone: 'text-ac', value: 'num', stats: 'avg-max', legend: 'Atletas que registraron (por día)' }] } },
      { key: 'results', group: 'Actividad', title: 'Resultados WOD', period: 'Últimos 30 días', value: String(sum(resPerDay, 30)), unit: 'resultados',
        spark: last14(resPerDay), bars: true, tone: 'text-bl',
        detail: { kind: 'chart', info: { title: '¿Qué son los resultados?', body: 'Cada vez que un atleta guarda su marca de un WOD cuenta como un resultado. Más resultados por WOD significa más participación.' },
          tabs: [{ key: 'results', label: 'Resultados', icon: 'chart', unit: 'resultados', points: daily(resPerDay), mode: 'bars', tone: 'text-bl', value: 'num', stats: 'avg-total', legend: 'Resultados registrados (por día)' }] } },
      { key: 'wods', group: 'Actividad', title: 'WODs publicados', period: 'Últimos 30 días', value: String(sum(wodsPerDay, 30)), unit: 'WODs',
        spark: last14(wodsPerDay), bars: true, tone: 'text-pu',
        detail: { kind: 'chart', info: { title: '¿Qué mide esto?', body: 'Los WODs que publicaste y dejaste en vivo. Un WOD cada día de clase ayuda a que tus atletas tomen el hábito de registrar.' },
          tabs: [{ key: 'wods', label: 'WODs', icon: 'flame', unit: 'WODs', points: daily(wodsPerDay), mode: 'bars', tone: 'text-pu', value: 'num', stats: 'avg-total', legend: 'WODs publicados (por día)' }] } },
      { key: 'rx', group: 'Calidad', title: '% RX', period: `Últimos ${DAYS} días`, value: String(rxPct), unit: '%',
        spark: rxSeries.slice(-14).map(p => p.value), tone: 'text-gr',
        detail: { kind: 'chart', info: { title: '¿Qué es RX?', body: 'RX significa que el atleta hizo el WOD tal como está escrito, sin escalar. Un porcentaje bajo puede indicar WODs muy pesados para tu grupo.' },
          tabs: [{ key: 'rx', label: '% RX', icon: 'trophy', unit: '%', points: rxSeries, mode: 'line', tone: 'text-gr', value: 'pct', stats: 'avg-max', legend: 'Resultados RX (% por día)' }] } },
      { key: 'types', group: 'Calidad', title: 'WODs por tipo', period: `Últimos ${DAYS} días`, value: String(wodList.length), unit: 'WODs', tone: 'text-or',
        detail: { kind: 'breakdown', rows: Object.entries(wodsByType).sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ label: WOD_TYPE_META[t]?.label ?? t, value: n })),
          info: { title: '¿Por qué importa el tipo?', body: 'Mezclar For Time, AMRAP, EMOM y fuerza mantiene variado el estímulo. Si un tipo domina, tus atletas se acostumbran.' } } },
      { key: 'athletes', group: 'Comunidad', title: 'Atletas activos', period: 'En tu box', value: String(athletes), unit: athletes === 1 ? 'atleta' : 'atletas', tone: 'text-ac', href: '/coach/athletes' },
      { key: 'records', group: 'Comunidad', title: 'Récords del box', period: 'Últimos 30 días', value: String(sum(recPerDay, 30)), unit: 'récords',
        spark: last14(recPerDay), bars: true, tone: 'text-gr',
        detail: { kind: 'chart', info: { title: '¿Qué son los récords del box?', body: 'Marcas personales (RM, repeticiones o tiempo) que tus atletas registraron. Es una buena señal de progreso para felicitarlos.' },
          tabs: [{ key: 'records', label: 'Récords', icon: 'barbell', unit: 'récords', points: daily(recPerDay), mode: 'bars', tone: 'text-gr', value: 'num', stats: 'avg-total', legend: 'Récords registrados (por día)' }] } },
    ]

    const footer = (
      <section className="flex flex-col gap-3">
        <SectionHeader title="Últimos WODs" />
        {wodList.length === 0 ? <Card className="text-mu text-sm">Sin WODs todavía.</Card> : (
          <ListGroup>
            {wodList.slice(0, 10).map(w => (
              <div key={w.id} className="flex items-center justify-between gap-3 px-4 min-h-[60px]">
                <div className="min-w-0">
                  <div className="text-[16px] truncate">{w.title}</div>
                  <div className="text-[13px] text-mu">{formatDateOnly(w.scheduled_for, { day: '2-digit', month: 'short' })}</div>
                </div>
                <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full flex-shrink-0 ${WOD_TYPE_META[w.type]?.cls ?? 'bg-p3 text-mu'}`}>{WOD_TYPE_META[w.type]?.label ?? w.type}</span>
              </div>
            ))}
          </ListGroup>
        )}
      </section>
    )
    return <AnalyticsView profile={profile} metrics={metrics} today={today} footer={footer} />
  }

  // ── Athlete analytics ────────────────────────────────────────────────────────
  const { data: rawPrs } = await supabase
    .from('pr_records')
    .select('id, value_lb, metric, is_pr, recorded_at, movements(name, category)')
    .eq('user_id', user.id)

  const prs = (rawPrs ?? []) as any[]
  const prBests = prs.filter((p: any) => p.is_pr)
  const today = todayISO()
  const DAYS = 180
  const since = addDaysISO(today, -(DAYS - 1))
  const dates = Array.from({ length: DAYS }, (_, k) => addDaysISO(since, k))
  const perDay = new Map<string, number>()
  for (const p of prs) { const d = toDateInput(p.recorded_at); perDay.set(d, (perDay.get(d) ?? 0) + 1) }
  const weekly = Array.from({ length: 8 }, (_, k) => dates.slice(DAYS - 56 + k * 7, DAYS - 49 + k * 7).reduce((s, d) => s + (perDay.get(d) ?? 0), 0))
  const byCategory: Record<string, number> = {}
  prBests.forEach((p: any) => { const cat = p.movements?.category ?? 'other'; byCategory[cat] = (byCategory[cat] ?? 0) + 1 })
  const thisMonth = prs.filter((p: any) => toDateInput(p.recorded_at).startsWith(today.slice(0, 7))).length

  const metrics: AnalyticsMetric[] = prs.length === 0 ? [] : [
    { key: 'records', group: 'Mis récords', title: 'Registros', period: 'Últimas 8 semanas', value: String(prs.length), unit: 'en total',
      spark: weekly, bars: true, tone: 'text-ac',
      detail: { kind: 'chart', info: { title: '¿Qué son los registros?', body: 'Cada vez que guardas una marca (RM, repeticiones o tiempo) suma un registro. Constancia al anotar significa que ves tu progreso con claridad.' },
        tabs: [{ key: 'records', label: 'Registros', icon: 'barbell', unit: 'registros', points: dates.map(d => ({ date: d, value: perDay.get(d) ?? 0 })), mode: 'bars', tone: 'text-ac', value: 'num', stats: 'avg-total', legend: 'Registros guardados (por día)' }] } },
    { key: 'rms', group: 'Mis récords', title: 'RMs actuales', period: 'Tus mejores marcas', value: String(prBests.length), unit: 'récords', tone: 'text-gr', href: '/prs' },
    { key: 'categories', group: 'Detalle', title: 'Categorías', period: 'Récords por tipo', value: String(Object.keys(byCategory).length), unit: 'categorías', tone: 'text-bl',
      detail: { kind: 'breakdown', rows: Object.entries(byCategory).sort((a, b) => b[1] - a[1]).map(([cat, n]) => ({ label: CAT_LABELS[cat] ?? cat, value: n })),
        info: { title: '¿Para qué sirve?', body: 'Muestra en qué tipos de movimiento tienes más récords. Si una categoría está vacía, puede ser tu próximo foco de entrenamiento.' } } },
    { key: 'month', group: 'Detalle', title: 'Este mes', period: 'Registros guardados', value: String(thisMonth), unit: 'registros', tone: 'text-or', href: '/prs' },
  ]
  return <AnalyticsView profile={profile} metrics={metrics} today={today} emptyText="Registra tu primer RM para ver estadísticas." />
}
