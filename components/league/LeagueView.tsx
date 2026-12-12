'use client'
// Liga: one progressive screen. Level path (Bronce → Élite) driven by XP, with the medals of each stretch,
// the medal board, the box's monthly challenges + APEX challenges (#retos), rankings, history and the XP table.
import { useEffect, useState } from 'react'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { Switch } from '@/components/ui/Switch'
import { useToast } from '@/components/ui/Toast'
import { Avatar } from '@/components/manage/ui'
import { SectionHeader } from '@/components/ui/kit'
import { Segmented } from '@/components/ui/motion'
import { BoxChallenges } from '@/components/challenges/ChallengesView'
import {
  Barbell, CalendarCheck, Check, Flag, Flame, Lightning, Lock, ShieldStar, Target, Timer, Trophy, Warning,
  type IconType,
} from '@/components/ui/icons'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/utils/errors'
import { addDaysISO, formatDateOnly } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import {
  KIND_LABEL, LEAGUES, METRIC_LABEL, STREAK_BONUS, XP_RULES, leagueFor, medalsFor,
  type AchievementStats, type ChallengeInfo, type MedalIcon, type MedalState, type Progress, type RankRow,
} from '@/lib/utils/progress'
import type { ChallengeSummary } from '@/lib/utils/challenges'
import type { Profile } from '@/lib/types/database'

type Scope = 'week' | 'all' | 'global'
type Box = { id: string; name: string }

const MEDAL_ICON: Record<MedalIcon, IconType> = {
  wod: Lightning, streak: Flame, rm: Barbell, class: CalendarCheck, benchmark: Timer, challenge: Flag, month: Trophy,
}
const fmt = (n: number) => n.toLocaleString('es-CL')

export function LeagueView(props: {
  profile: Profile; progress: Progress | null; box: Box | null; ranking: RankRow[]; today: string; stats: AchievementStats
  boxes: Box[]; staffBoxIds: string[]; challenges: ChallengeSummary[] | null; openReto: string | null
}) {
  const { profile, progress, today, boxes, staffBoxIds, challenges, openReto } = props

  useEffect(() => {
    if (openReto) document.getElementById('retos')?.scrollIntoView({ block: 'start' })
  }, [openReto])

  const retos = (
    <section id="retos" className="flex flex-col gap-3 mt-2 scroll-mt-24 min-w-0">
      <SectionHeader title="Retos" />
      <p className="text-sm text-mu px-1 -mt-1 text-pretty">Los retos del mes que publica tu coach y los retos de APEX. Súmate, anota lo que haces y sube en el ranking de cada reto.</p>
      <h3 className="text-xs font-semibold text-mu px-1 mt-1">Retos de tu box</h3>
      <BoxChallenges profile={profile} boxes={boxes} staffBoxIds={staffBoxIds} challenges={challenges} today={today} openId={openReto} />
      {progress && progress.challenges.length > 0 && (
        <>
          <h3 className="text-xs font-semibold text-mu px-1 mt-2">Retos de APEX</h3>
          {progress.challenges.map(c => <AppChallengeCard key={c.id} c={c} today={today} />)}
        </>
      )}
    </section>
  )

  if (!progress) {
    return (
      <>
        <Topbar title="Liga" profile={profile} />
        <div className="p-4 lg:p-6 lg:px-8 xl:px-10 grid grid-cols-1 gap-4 max-w-2xl lg:max-w-none 2xl:max-w-[1600px] w-full pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-6">
          <div className="flex gap-2.5 p-3.5 rounded-2xl bg-or/10 text-or text-sm">
            <Warning size={18} className="flex-shrink-0 mt-px" aria-hidden />
            <span className="text-pretty">Las ligas todavía no están disponibles. Muy pronto vas a poder sumar experiencia con cada entreno.</span>
          </div>
          {retos}
        </div>
      </>
    )
  }
  return <Loaded {...props} progress={progress} retos={retos} />
}

function Loaded({ profile, progress, box, ranking, today, stats, retos }: {
  profile: Profile; progress: Progress; box: Box | null; ranking: RankRow[]; today: string; stats: AchievementStats; retos: React.ReactNode
}) {
  const { fire } = useToast()
  const { league, next, pct, toNext } = leagueFor(progress.total)
  const [isPublic, setIsPublic] = useState(progress.public)
  const [scope, setScope] = useState<Scope>(box ? 'week' : 'global')
  const [rows, setRows] = useState<Record<string, RankRow[]>>({ [box ? 'week' : 'global']: ranking })
  const [loadingRank, setLoadingRank] = useState(false)
  const [allMedals, setAllMedals] = useState(false)

  const medals = medalsFor(stats)
  const earned = medals.filter(m => m.earned).length
  // Earned first, then the closest ones to unlock.
  const board = [...medals].sort((a, b) => Number(b.earned) - Number(a.earned) || b.pct - a.pct)
  const shownMedals = allMedals ? board : board.slice(0, 6)
  const days = new Set(progress.days)
  const last28 = Array.from({ length: 28 }, (_, i) => addDaysISO(today, i - 27))

  async function pickScope(s: Scope) {
    setScope(s)
    if (rows[s]) return
    setLoadingRank(true)
    const supabase = createClient()
    const { data } = s === 'global' || !box
      ? await supabase.rpc('xp_ranking', { p_scope: 'global', p_id: null, p_period: 'week' })
      : await supabase.rpc('xp_ranking', { p_scope: 'box', p_id: box.id, p_period: s })
    setRows(r => ({ ...r, [s]: (Array.isArray(data) ? data : []) as RankRow[] }))
    setLoadingRank(false)
  }

  async function togglePublic(v: boolean) {
    setIsPublic(v)
    const { error } = await createClient().from('profiles').update({ league_public: v }).eq('id', profile.id)
    if (error) { setIsPublic(!v); fire(friendlyError(error.message), 'error'); return }
    fire(v ? 'Ahora apareces en los rankings.' : 'Ya no apareces en los rankings. Sigues sumando igual.', 'ok')
  }

  const list = rows[scope] ?? []
  return (
    <>
      <Topbar title="Liga" profile={profile} />
      <div className="p-4 lg:p-6 lg:px-8 xl:px-10 grid grid-cols-1 gap-4 max-w-2xl lg:max-w-none 2xl:max-w-[1600px] lg:mx-auto lg:grid-cols-12 lg:gap-6 lg:items-start w-full min-w-0 pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-6">
        <div className="contents lg:flex lg:flex-col lg:gap-4 lg:min-w-0 lg:col-span-7">
        {/* Hero: current level + XP to the next one */}
        <section className="rounded-2xl bg-p p-4 flex flex-col gap-4 min-w-0">
          <div className="flex items-center gap-4 min-w-0">
            <span className={cn('size-16 rounded-2xl grid place-items-center flex-shrink-0 animate-pop', league.ring, league.tone)}>
              <ShieldStar size={36} weight="fill" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="text-sm text-mu">Tu nivel</div>
              <div className={cn('font-display text-[30px] font-bold tracking-tight leading-none', league.tone)}>{league.name}</div>
              <div className="text-sm text-mu mt-1.5 tabular-nums"><span className="text-t text-[17px]">{fmt(progress.total)}</span> XP · {earned} de {medals.length} medallas</div>
            </div>
          </div>
          <div>
            <div className="h-2 rounded-full bg-p3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance al próximo nivel">
              <div className="h-full rounded-full bg-t transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
            </div>
            <div className="text-sm text-mu mt-2 text-pretty">
              {next ? <>Te faltan <span className="text-t tabular-nums">{fmt(toNext)} XP</span> para {next.name}</> : 'Llegaste al nivel más alto.'}
            </div>
          </div>
        </section>

        {/* The path */}
        <section className="flex flex-col gap-3 mt-2 min-w-0">
          <SectionHeader title="Tu camino" />
          <p className="text-sm text-mu px-1 -mt-1 text-pretty">Subes de nivel con la experiencia (XP) que sumas entrenando. Cada tramo tiene sus medallas para que sepas qué buscar.</p>
          <ol className="rounded-2xl bg-p p-4 flex flex-col">
            {LEAGUES.map((l, i) => {
              const reached = progress.total >= l.min
              const isCurrent = l.key === league.key
              const isNext = next?.key === l.key
              const tierMedals = medals.filter(m => m.a.tier === l.key)
              const got = tierMedals.filter(m => m.earned).length
              const last = i === LEAGUES.length - 1
              return (
                <li key={l.key} className="flex gap-3 min-w-0" aria-current={isCurrent ? 'step' : undefined}>
                  <div className="flex flex-col items-center flex-shrink-0">
                    <span className={cn('size-11 rounded-full grid place-items-center',
                      isCurrent ? cn(l.ring, l.tone, 'ring-2 ring-current') : reached ? cn(l.ring, l.tone) : 'bg-p2 text-fa')}>
                      {reached && !isCurrent ? <Check size={18} weight="bold" aria-hidden /> : <ShieldStar size={22} weight={isCurrent ? 'fill' : 'regular'} aria-hidden />}
                    </span>
                    {!last && <span className={cn('w-0.5 flex-1 min-h-4 my-1 rounded-full', progress.total >= LEAGUES[i + 1].min ? 'bg-t/40' : 'bg-p3')} aria-hidden />}
                  </div>
                  <div className={cn('min-w-0 flex-1', !last && 'pb-4')}>
                    <div className="flex items-baseline justify-between gap-2 min-h-11 pt-2.5">
                      <span className={cn('text-[17px] font-semibold', reached ? l.tone : 'text-mu')}>{l.name}</span>
                      <span className="text-xs text-mu tabular-nums flex-shrink-0">{l.min === 0 ? 'Inicio' : `${fmt(l.min)} XP`}</span>
                    </div>
                    {isCurrent && (
                      <div className="mt-1 inline-flex items-center h-6 px-2.5 rounded-full bg-t text-bg text-[11px] font-bold">Estás aquí</div>
                    )}
                    {isNext && (
                      <div className="mt-1 text-sm text-pretty">Te faltan <span className="tabular-nums font-semibold">{fmt(toNext)} XP</span></div>
                    )}
                    {tierMedals.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {tierMedals.map(m => {
                          const Icon = MEDAL_ICON[m.a.icon]
                          return (
                            <span key={m.a.key} title={m.a.name}
                              className={cn('size-7 rounded-full grid place-items-center', m.earned ? cn(l.ring, l.tone) : 'bg-p2 text-fa')}>
                              <Icon size={14} weight={m.earned ? 'fill' : 'regular'} aria-hidden />
                            </span>
                          )
                        })}
                        <span className="text-xs text-mu">{got} de {tierMedals.length} medallas</span>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        {/* Medals */}
        <section className="flex flex-col gap-3 mt-2 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <SectionHeader title="Medallas" />
            <span className="text-sm text-mu tabular-nums flex-shrink-0">{earned} de {medals.length}</span>
          </div>
          <ul className="grid grid-cols-2 min-[400px]:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {shownMedals.map(m => <MedalTile key={m.a.key} m={m} />)}
          </ul>
          {board.length > 6 && (
            <button type="button" onClick={() => setAllMedals(v => !v)} className="self-center h-10 px-4 rounded-full bg-p2 text-sm font-semibold text-t/90">
              {allMedals ? 'Ver menos' : `Ver las ${board.length} medallas`}
            </button>
          )}
        </section>

        {/* Streak */}
        <section className="rounded-2xl bg-p p-4 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-medium flex items-center gap-1.5"><Flame size={18} weight="fill" className="text-or" aria-hidden />Racha de {progress.streak} {progress.streak === 1 ? 'día' : 'días'}</h2>
            <span className="text-xs text-mu tabular-nums flex-shrink-0">Mejor: {progress.best_streak}</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5" aria-label="Días entrenados en las últimas 4 semanas">
            {last28.map(d => (
              <div key={d} title={formatDateOnly(d, { day: 'numeric', month: 'short' })}
                className={cn('h-7 rounded-md grid place-items-center text-[10px] tabular-nums', days.has(d) ? 'bg-gr text-bg font-medium' : d === today ? 'bg-p3 text-t' : 'bg-p2 text-fa')}>
                {Number(d.slice(8))}
              </div>
            ))}
          </div>
          <p className={cn('text-xs text-pretty', progress.trained_today ? 'text-gr' : 'text-mu')}>
            {progress.trained_today ? `Hoy sumaste ${progress.today} XP. ` : progress.streak > 0 ? 'Entrena hoy o mañana para seguir la racha. ' : 'Entrena hoy y empieza tu racha. '}
            <span className="text-mu">Un día de descanso no corta la racha; dos seguidos, sí.</span>
          </p>
        </section>

        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-4 lg:min-w-0 lg:col-span-5">
        {retos}

        {/* Ranking */}
        <section className="flex flex-col gap-3 mt-2 min-w-0">
          <SectionHeader title="Ranking" />
          <Segmented<Scope> id="rank-scope" size="sm" value={scope} onChange={pickScope}
            options={[...(box ? [['week', 'Box · semana'] as const, ['all', 'Box · total'] as const] : []), ['global', 'Todos · semana'] as const]} />
          <div className="rounded-2xl bg-p overflow-hidden">
            {loadingRank && <div className="p-4 flex flex-col gap-2"><div className="skeleton h-10 rounded-xl" /><div className="skeleton h-10 rounded-xl" /><div className="skeleton h-10 rounded-xl" /></div>}
            {!loadingRank && list.length === 0 && <p className="p-5 text-sm text-mu">Todavía nadie sumó puntos aquí. Registra tu entreno y abre el marcador.</p>}
            {!loadingRank && list.length > 0 && (
              <ol className="divide-y divide-[var(--ln)]">
                {list.map((r, i) => {
                  const mine = r.user_id === profile.id
                  const lg = leagueFor(Number(r.total)).league
                  return (
                    <li key={r.user_id} className={cn('flex items-center gap-3 px-4 py-3 min-w-0', mine && 'bg-p2')}>
                      <span className={cn('w-6 text-center tabular-nums flex-shrink-0', i < 3 ? 'text-t font-semibold' : 'text-fa')}>{i + 1}</span>
                      <Avatar name={r.full_name} src={r.avatar_url} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] truncate">{mine ? 'Tú' : r.full_name}</div>
                        <div className={cn('text-[11px]', lg.tone)}>{lg.name}</div>
                      </div>
                      <span className="tabular-nums text-[17px] flex-shrink-0">{fmt(Number(scope === 'all' ? r.total : r.xp))}<span className="text-xs text-mu"> XP</span></span>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
          <label className="flex items-center gap-3 p-4 rounded-2xl bg-p">
            <div className="min-w-0 flex-1">
              <div className="text-[16px]">Aparecer en los rankings</div>
              <div className="text-xs text-mu text-pretty">{isPublic ? 'Los demás ven tu nivel y tus puntos.' : 'Solo tú ves tu nivel y tus puntos. Sigues sumando igual.'}</div>
            </div>
            <Switch checked={isPublic} onChange={togglePublic} label="Aparecer en los rankings" />
          </label>
        </section>

        {/* Recent */}
        {progress.recent.length > 0 && (
          <section className="flex flex-col gap-3 mt-2 min-w-0">
            <SectionHeader title="Lo último que sumaste" />
            <ul className="rounded-2xl bg-p overflow-hidden divide-y divide-[var(--ln)]">
              {progress.recent.slice(0, 10).map((e, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0 truncate">{KIND_LABEL[e.kind] ?? e.kind}</span>
                  <span className="text-xs text-fa flex-shrink-0">{formatDateOnly(e.day, { day: 'numeric', month: 'short' })}</span>
                  <span className="tabular-nums text-t flex-shrink-0 w-14 text-right">+{e.points}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* XP table */}
        <section className="flex flex-col gap-3 mt-2 min-w-0">
          <SectionHeader title="Tabla de puntos (XP)" />
          <div className="rounded-2xl bg-p overflow-hidden">
            <table className="w-full text-sm">
              <caption className="sr-only">Cuántos puntos de experiencia da cada actividad</caption>
              <thead>
                <tr className="text-xs text-mu">
                  <th scope="col" className="text-left font-semibold px-4 pt-3 pb-2">Actividad</th>
                  <th scope="col" className="text-right font-semibold px-4 pt-3 pb-2">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {XP_RULES.map(r => (
                  <tr key={r.kind}>
                    <td className="px-4 py-3 align-top">
                      <div className="text-t">{r.label}</div>
                      {r.detail && <div className="text-xs text-mu text-pretty mt-0.5">{r.detail}</div>}
                    </td>
                    <td className="px-4 py-3 align-top text-right tabular-nums text-t whitespace-nowrap">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-4 pb-4 pt-1 flex flex-col gap-2">
              <div className="text-xs font-semibold text-mu">Bonus de racha</div>
              <div className="grid grid-cols-4 gap-1.5">
                {STREAK_BONUS.map(([d, xp]) => (
                  <div key={d} className="rounded-xl bg-p2 py-2 text-center">
                    <div className="text-[11px] text-mu tabular-nums">{d} días</div>
                    <div className="text-sm text-t tabular-nums">+{fmt(xp)}</div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-mu text-pretty">Lo que registres con más de 7 días de atraso no suma. Las medallas no dan XP: marcan tu avance.</p>
            </div>
          </div>
        </section>
        </div>
      </div>
    </>
  )
}

function MedalTile({ m }: { m: MedalState }) {
  const Icon = MEDAL_ICON[m.a.icon]
  const tier = LEAGUES.find(l => l.key === m.a.tier) ?? LEAGUES[0]
  return (
    <li className={cn('rounded-2xl bg-p p-3 flex flex-col items-center text-center gap-1.5 min-w-0', !m.earned && 'opacity-90')}>
      <span className={cn('relative size-12 rounded-full grid place-items-center', m.earned ? cn(tier.ring, tier.tone) : 'bg-p2 text-fa')}>
        <Icon size={24} weight={m.earned ? 'fill' : 'regular'} aria-hidden />
        {!m.earned && <span className="absolute -bottom-0.5 -right-0.5 size-5 rounded-full bg-p3 text-mu grid place-items-center"><Lock size={11} weight="bold" aria-hidden /></span>}
      </span>
      <span className={cn('text-[13px] font-semibold leading-tight text-balance break-words', m.earned ? 'text-t' : 'text-mu')}>{m.a.name}</span>
      {m.earned
        ? <span className="text-[11px] text-gr font-semibold">Ganada</span>
        : (
          <>
            <span className="text-[11px] text-mu leading-snug text-pretty break-words">{m.missing}</span>
            <span className="w-full h-1 rounded-full bg-p3 overflow-hidden" aria-hidden><span className="block h-full rounded-full bg-t/40" style={{ width: `${m.pct}%` }} /></span>
          </>
        )}
      <span className="sr-only">{m.a.detail}</span>
    </li>
  )
}

function AppChallengeCard({ c, today }: { c: ChallengeInfo; today: string }) {
  const pct = Math.min(100, Math.round((c.progress / c.target) * 100))
  const upcoming = c.starts_on > today, over = c.ends_on < today
  return (
    <Card className="flex flex-col gap-3 min-w-0">
      <div className="flex items-start gap-3 min-w-0">
        <span className={cn('size-11 rounded-2xl grid place-items-center flex-shrink-0', c.done ? 'bg-gr/15 text-gr' : 'bg-pu/15 text-pu')}>
          {c.done ? <Check size={22} weight="bold" aria-hidden /> : <Target size={22} weight="duotone" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] text-pretty break-words">{c.title}</div>
          {c.description && <div className="text-sm text-mu text-pretty">{c.description}</div>}
        </div>
        <span className="text-sm text-t flex-shrink-0 tabular-nums">+{c.reward} XP</span>
      </div>
      <div>
        <div className="h-2 rounded-full bg-p3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Avance en ${c.title}`}>
          <div className={cn('h-full rounded-full transition-[width] duration-700 ease-out', c.done ? 'bg-gr' : 'bg-pu')} style={{ width: `${pct}%` }} />
        </div>
        <div className="flex justify-between gap-3 text-xs text-mu mt-1.5">
          <span className="tabular-nums min-w-0">{(METRIC_LABEL[c.metric] ?? (n => String(n)))(Math.min(c.progress, c.target))} de {c.target}</span>
          <span className="flex-shrink-0">{c.done ? 'Completado' : upcoming ? `Empieza el ${formatDateOnly(c.starts_on, { day: 'numeric', month: 'short' })}` : over ? 'Terminó' : `Hasta el ${formatDateOnly(c.ends_on, { day: 'numeric', month: 'short' })}`}</span>
        </div>
      </div>
    </Card>
  )
}
