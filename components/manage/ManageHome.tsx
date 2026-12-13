'use client'
import Link from 'next/link'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { Avatar, BoxTabs, MigrationNotice, Stat, shareInvite } from '@/components/manage/ui'
import { Board, DeskAction, DeskHeader, KpiStrip, Module, deskPage } from '@/components/manage/desk-kit'
import { Bars, CompareBars, Delta, LineChart, RankBars, type Datum } from '@/components/manage/charts'
import { Warning, CaretRight, CheckCircle, UserPlus, Plus, Megaphone, QrCode } from '@/components/ui/icons'
import { money } from '@/lib/utils/membership'
import { cn } from '@/lib/utils/cn'
import type { Profile, Box } from '@/lib/types/database'

export interface ManageSummary {
  monthLabel: string
  activeNow: number; totalAthletes: number; coaches: number
  attNow: number; attPrev: number; attPrevFull: number
  joinedNow: number; joinedPrev: number; leftNow: number; leftPrev: number
  frozen: number; expiring: number; expired: number
  occupancy: number | null; waitlisted: number; noCoach: number; issues: number
  /** Active athletes without a valid apto médico (null = feature not set up). */
  medicalPending?: number | null
  lowSlots: string[]
  away: { id: string; name: string; avatar: string | null; days: number }[]; awayCount: number
  cumLabels: string[]; cumNow: number[]; cumPrev: number[]
  byDow: { label: string; now: number; before: number }[]
  byHour: Datum[]; perCoach: Datum[]; plans: Datum[]
  evolution: { label: string; members: number; joined: number }[]
  hasSchedule: boolean
  /** Desktop extras: plans sold this month at their plan price (null = no prices), pending purchase requests (null = not available), this week's attendance, open coach notices. */
  revenue: number | null; revenuePrev: number | null; currency: string; pendingRequests: number | null
  attWeek: number; attWeekPrev: number
  issueItems: { id: string; coach: string; when: string; reason: string | null }[]
}

type Alert = { tone: 'red' | 'orange' | 'muted'; text: string; href: string }

function Panel({ title, sub, children, className }: { title: string; sub?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn('flex flex-col gap-4 min-w-0', className)}>
      <div>
        <h2 className="font-display text-base font-bold tracking-tight">{title}</h2>
        {sub && <p className="text-xs text-mu mt-0.5">{sub}</p>}
      </div>
      {children}
    </Card>
  )
}

export function ManageHome({ profile, box, boxes, s, missing }: { profile: Profile; box: Box; boxes: Box[]; s: ManageSummary; missing: boolean }) {
  const { fire } = useToast()
  // Keeps the chosen box when an administrator has several.
  const withBox = (href: string) => (boxes.length > 1 ? `${href}${href.includes('?') ? '&' : '?'}box=${box.id}` : href)
  // What needs a decision, most pressing first.
  const alerts: Alert[] = []
  if (s.issues) alerts.push({ tone: 'red', text: s.issues === 1 ? 'Un coach no puede dar una clase. Asigna reemplazo.' : `${s.issues} avisos de coaches que no pueden dar clase.`, href: '/manage/coaches' })
  if (s.noCoach) alerts.push({ tone: 'red', text: `${s.noCoach} ${s.noCoach === 1 ? 'clase' : 'clases'} de los próximos 7 días sin coach asignado.`, href: '/manage/schedule' })
  if (s.waitlisted) alerts.push({ tone: 'orange', text: `${s.waitlisted} ${s.waitlisted === 1 ? 'clase llena' : 'clases llenas'} con lista de espera.`, href: '/manage/schedule' })
  if (s.expired) alerts.push({ tone: 'orange', text: `${s.expired} ${s.expired === 1 ? 'atleta con el plan vencido o sin clases' : 'atletas con el plan vencido o sin clases'}.`, href: '/manage/members?f=expiring' })
  if (s.expiring) alerts.push({ tone: 'orange', text: `${s.expiring} ${s.expiring === 1 ? 'plan vence' : 'planes vencen'} en los próximos 7 días.`, href: '/manage/members?f=expiring' })
  if (s.awayCount) alerts.push({ tone: 'orange', text: `${s.awayCount} ${s.awayCount === 1 ? 'atleta lleva' : 'atletas llevan'} 14 días o más sin venir.`, href: '/manage/members?f=inactive' })
  if (s.medicalPending) alerts.push({ tone: 'orange', text: `${s.medicalPending} ${s.medicalPending === 1 ? 'atleta sin apto médico vigente' : 'atletas sin apto médico vigente'} (o por vencer en 30 días).`, href: '/manage/members?f=medical' })
  if (s.lowSlots.length) alerts.push({ tone: 'muted', text: `Poca demanda en ${s.lowSlots.slice(0, 4).join(', ')}${s.lowSlots.length > 4 ? '…' : ''}.`, href: '/manage/schedule' })
  const month = s.monthLabel.charAt(0).toUpperCase() + s.monthLabel.slice(1)

  return (
    <>
      <Topbar pageHeader title={box.name.length > 18 ? 'Resumen' : box.name} profile={profile} backHref={null} />

      {/* Desktop: header with actions, KPI strip and a 12-column board */}
      <div className={deskPage}>
        <DeskHeader eyebrow={`${box.name} · ${month}`} title="Resumen" sub="Cómo va el box este mes y lo que necesita una decisión."
          actions={<>
            <DeskAction icon={<QrCode size={16} aria-hidden />} href={withBox('/checkin')}>Recepción</DeskAction>
            <DeskAction icon={<UserPlus size={16} aria-hidden />} onClick={() => shareInvite(box, fire)}>Agregar persona</DeskAction>
            <DeskAction icon={<Plus size={16} weight="bold" aria-hidden />} href={withBox('/manage/plans?new=1')} disabled={missing}>Nuevo plan</DeskAction>
            <DeskAction tone="primary" icon={<Megaphone size={16} aria-hidden />} href="/announcements">Publicar aviso</DeskAction>
          </>} />
        <BoxTabs boxes={boxes} current={box.id} base="/manage" />
        {missing && <MigrationNotice />}
        <KpiStrip items={[
          { label: 'Atletas activos', value: s.activeNow, hint: `de ${s.totalAthletes} inscritos · ${s.coaches} coaches`, href: withBox('/manage/members?f=active') },
          { label: `Ingresos de ${s.monthLabel}`, value: s.revenue === null ? '—' : money(s.revenue, s.currency), href: withBox('/manage/plans'),
            hint: s.revenue === null ? 'Ponle precio a tus planes' : s.revenuePrev ? <Delta now={s.revenue} before={s.revenuePrev} /> : 'planes vendidos este mes' },
          { label: 'Planes por vencer', value: s.expiring, tone: s.expiring ? 'text-or' : undefined, hint: s.expired ? `${s.expired} ya vencidos` : 'próximos 7 días', href: withBox('/manage/members?f=expiring') },
          { label: 'Ocupación promedio', value: s.occupancy === null ? '—' : `${s.occupancy}%`, hint: s.hasSchedule ? 'clases del mes' : 'Crea la grilla en Horarios', href: withBox('/manage/schedule') },
          { label: 'Asistencia esta semana', value: s.attWeek, hint: <Delta now={s.attWeek} before={s.attWeekPrev} suffix="vs. semana pasada" /> },
          { label: 'Solicitudes de compra', value: s.pendingRequests ?? '—', tone: s.pendingRequests ? 'text-or' : undefined, hint: s.pendingRequests === null ? 'Aún no disponible' : 'por revisar', href: withBox('/manage/plans') },
        ]} />
        <Board>
          <Module span={8} title="Asistencia acumulada" sub={<>Este mes contra el anterior, día a día. Mes anterior completo: {s.attPrevFull}.</>}>
            <LineChart height={240} labels={s.cumLabels.map(d => `Día ${d}`)} series={s.cumNow} compare={s.cumPrev} nowLabel="Este mes" beforeLabel="Mes anterior" />
          </Module>
          <Module span={4} title="Alertas" sub={alerts.length ? `${alerts.length} ${alerts.length === 1 ? 'tema necesita' : 'temas necesitan'} una decisión.` : undefined}>
            <div className="flex flex-col gap-2"><AlertList alerts={alerts} withBox={withBox} /></div>
          </Module>
          <Module span={4} title="Días de mayor asistencia" sub="Por día de la semana, a la misma fecha de cada mes.">
            <CompareBars height={180} data={s.byDow} nowLabel="Este mes" beforeLabel="Mes anterior" />
          </Module>
          <Module span={4} title="Horarios más concurridos" sub="Promedio de inscritos por clase en cada horario.">
            {s.byHour.length ? <Bars height={200} data={s.byHour} unit=" personas" /> : <p className="text-sm text-mu">Aparece cuando haya reservas en la grilla de horarios.</p>}
          </Module>
          <Module span={4} title="Asistencia por coach" sub={`Personas que pasaron por sus clases en ${s.monthLabel}.`}>
            <RankBars data={s.perCoach} empty="Aparece cuando las clases tengan coach y reservas." />
          </Module>
          <Module span={6} title="Evolución de atletas" sub={`Inscritos al cierre de cada mes. Este mes: ${s.joinedNow} ${s.joinedNow === 1 ? 'ingreso' : 'ingresos'} y ${s.leftNow} ${s.leftNow === 1 ? 'baja' : 'bajas'}.`}>
            <LineChart height={200} labels={s.evolution.map(e => e.label)} series={s.evolution.map(e => e.members)} nowLabel="Atletas" />
          </Module>
          <Module span={6} title="Nuevas inscripciones" sub="Personas que se sumaron cada mes.">
            <Bars height={200} data={s.evolution.map((e, i) => ({ label: e.label, value: e.joined, highlight: i === s.evolution.length - 1 }))} />
          </Module>
          <Module span={3} title="Avisos de coaches" sub="No pueden dar una clase."
            action={s.issueItems.length ? <Link href={withBox('/manage/coaches')} className="text-xs font-semibold text-ac flex-shrink-0">Resolver</Link> : undefined}>
            {s.issueItems.length === 0 ? <p className="text-sm text-mu">Ninguno abierto.</p> : (
              <ul className="flex flex-col gap-2">
                {s.issueItems.map(i => (
                  <li key={i.id} className="p-3 rounded-xl bg-rd/10 text-sm">
                    <div className="font-semibold text-rd">{i.coach}</div>
                    <div className="text-xs text-mu mt-0.5 text-pretty">{i.when}{i.reason ? ` · ${i.reason}` : ''}</div>
                  </li>
                ))}
              </ul>
            )}
          </Module>
          <Module span={3} title="Clases con poca demanda" sub="Bajo el 30% del cupo en promedio."
            action={s.lowSlots.length ? <Link href={withBox('/manage/schedule')} className="text-xs font-semibold text-ac flex-shrink-0">Horarios</Link> : undefined}>
            {s.lowSlots.length === 0 ? <p className="text-sm text-mu">Ninguna por ahora.</p> : (
              <ul className="flex flex-wrap gap-1.5">
                {s.lowSlots.map(l => <li key={l} className="h-8 px-3 rounded-full bg-p2 text-xs font-semibold grid place-items-center tabular-nums">{l}</li>)}
              </ul>
            )}
          </Module>
          <Module span={3} title="Atletas por plan" sub="Solo planes vigentes.">
            <RankBars data={s.plans} empty="Crea planes y asígnalos desde la ficha de cada atleta." />
          </Module>
          <Module span={3} title="Están dejando de venir" sub="14 días o más sin entrenar.">
            <AwayList s={s} withBox={withBox} />
          </Module>
        </Board>
      </div>

      {/* Phones */}
      <div className="p-4 lg:p-6 grid grid-cols-1 gap-4 w-full max-w-5xl lg:hidden">
        <BoxTabs boxes={boxes} current={box.id} base="/manage" />
        {missing && <MigrationNotice />}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger">
          <Stat label="Atletas activos" value={s.activeNow} hint={`de ${s.totalAthletes} inscritos · ${s.coaches} coaches`} />
          <Stat label={`Asistencias en ${s.monthLabel}`} value={s.attNow} hint={<Delta now={s.attNow} before={s.attPrev} suffix="a la misma fecha" />} />
          <Stat label="Nuevos ingresos" value={s.joinedNow} hint={<Delta now={s.joinedNow} before={s.joinedPrev} />} />
          <Stat label="Bajas" value={s.leftNow} tone={s.leftNow ? 'text-rd' : undefined} hint={`${s.leftPrev} el mes anterior`} />
          <Stat label="Planes congelados" value={s.frozen} tone={s.frozen ? 'text-bl' : undefined} />
          <Stat label="Planes por vencer" value={s.expiring} tone={s.expiring ? 'text-or' : undefined} hint={s.expired ? `${s.expired} ya vencidos` : undefined} />
          <Stat label="Ocupación de clases" value={s.occupancy === null ? '—' : `${s.occupancy}%`} hint={s.hasSchedule ? 'promedio del mes' : 'Crea la grilla en Horarios'} />
          <Stat label="Con lista de espera" value={s.waitlisted} tone={s.waitlisted ? 'text-or' : undefined} hint="próximos 7 días" />
        </div>

        {/* Alerts */}
        <section aria-label="Alertas" className="flex flex-col gap-2">
          <AlertList alerts={alerts} withBox={withBox} />
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Panel title="Asistencia acumulada" sub={<>Este mes contra el anterior, día a día. Mes anterior completo: {s.attPrevFull}.</>}>
            <LineChart labels={s.cumLabels.map(d => `Día ${d}`)} series={s.cumNow} compare={s.cumPrev} nowLabel="Este mes" beforeLabel="Mes anterior" />
          </Panel>
          <Panel title="Días de mayor asistencia" sub="Asistencias por día de la semana, a la misma fecha de cada mes.">
            <CompareBars data={s.byDow} nowLabel="Este mes" beforeLabel="Mes anterior" />
          </Panel>
          <Panel title="Horarios más concurridos" sub="Promedio de inscritos por clase en cada horario.">
            {s.byHour.length ? <Bars data={s.byHour} unit=" personas" /> : <p className="text-sm text-mu">Aparece cuando haya reservas en la grilla de horarios.</p>}
          </Panel>
          <Panel title="Asistencia por coach" sub={`Personas que pasaron por sus clases en ${s.monthLabel}.`}>
            <RankBars data={s.perCoach} empty="Aparece cuando las clases tengan coach y reservas." />
          </Panel>
          <Panel title="Evolución de atletas" sub="Inscritos al cierre de cada mes.">
            <LineChart labels={s.evolution.map(e => e.label)} series={s.evolution.map(e => e.members)} nowLabel="Atletas" />
          </Panel>
          <Panel title="Nuevas inscripciones" sub="Personas que se sumaron cada mes.">
            <Bars data={s.evolution.map((e, i) => ({ label: e.label, value: e.joined, highlight: i === s.evolution.length - 1 }))} />
          </Panel>
          <Panel title="Atletas por plan" sub="Solo planes vigentes.">
            <RankBars data={s.plans} empty="Crea planes y asígnalos desde la ficha de cada atleta." />
          </Panel>
          <Panel title="Están dejando de venir" sub="14 días o más sin entrenar. Escríbeles antes de que se den de baja.">
            <AwayList s={s} withBox={withBox} />
          </Panel>
        </div>
      </div>
    </>
  )
}

function AlertList({ alerts, withBox }: { alerts: Alert[]; withBox: (h: string) => string }) {
  if (alerts.length === 0) return <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-gr/10 text-gr text-sm"><CheckCircle size={18} weight="fill" /> Todo en orden: sin alertas por ahora.</div>
  return (
    <>
      {alerts.map(a => (
        <Link key={a.text} href={withBox(a.href)} className={cn('tap-card flex items-center gap-2.5 p-3.5 rounded-2xl text-sm',
          a.tone === 'red' ? 'bg-rd/10 text-rd' : a.tone === 'orange' ? 'bg-or/10 text-or' : 'bg-p lg:bg-p2 text-mu')}>
          <Warning size={18} className="flex-shrink-0" aria-hidden />
          <span className="flex-1 text-pretty">{a.text}</span>
          <CaretRight size={14} weight="bold" className="flex-shrink-0 opacity-70" aria-hidden />
        </Link>
      ))}
    </>
  )
}

function AwayList({ s, withBox }: { s: ManageSummary; withBox: (h: string) => string }) {
  return (
    <>
      {s.away.length === 0 ? <p className="text-sm text-mu">Nadie por ahora.</p> : (
        <ul className="flex flex-col gap-1.5">
          {s.away.map(p => (
            <li key={p.id}>
              <Link href={withBox(`/manage/members/${p.id}`)} data-track-off className="flex items-center gap-3 p-2 -mx-2 rounded-xl hover:bg-p2">
                <Avatar name={p.name} src={p.avatar} size={36} />
                <span className="flex-1 text-sm font-medium truncate">{p.name}</span>
                <span className="text-sm text-or font-semibold tabular-nums">{p.days} días</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {s.awayCount > s.away.length && <Link href={withBox('/manage/members?f=inactive')} className="text-sm font-semibold text-ac">Ver los {s.awayCount}</Link>}
    </>
  )
}
