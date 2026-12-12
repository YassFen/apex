'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { AthleteDashboard } from '@/components/athlete/AthleteDashboard'
import { CoachDashboard } from '@/components/coach/CoachDashboard'
import { useShell } from '@/lib/hooks/useShell'
import type { Profile, Box, Movement } from '@/lib/types/database'
import type { NextEvent } from '@/components/calendar/NextEventCard'
import type { TodayWod, GoalProgress } from '@/components/athlete/AthleteDashboard'
import type { Hit } from '@/lib/utils/movement-guide'
import type { CoachActivity, CoachTodayWod, LiveResult, TodayClass } from '@/components/coach/CoachDashboard'
import type { ChallengeSummary } from '@/lib/utils/challenges'
import type { Banner } from '@/lib/utils/banners'
import type { TipsData } from '@/components/athlete/AthleteDashboard'
import type { Wellness } from '@/components/wellness/data'
import { BannerStrip } from '@/components/home/BannerStrip'
import type { HomePlan } from '@/components/store/data'

interface Props {
  profile: Profile
  coachBox: Box | null
  prs: any[]
  movements?: Movement[]
  athleteCount?: number
  todayWod?: CoachTodayWod | null
  todayResults?: number
  liveResults?: LiveResult[]
  todayClasses?: TodayClass[]
  /** People who came to class this week (null when classes aren't available). */
  weekAttendance?: number | null
  /** XP this week and in total (null when progress isn't available). */
  xp?: { week: number; total: number } | null
  recentMembers?: { id: string; name: string; avatar: string | null; joinedAt: string }[]
  athleteToday?: TodayWod | null
  hasBox?: boolean
  resultDates?: string[]
  nextEvent?: NextEvent | null
  hits?: Hit[]
  goals?: GoalProgress[]
  logDates?: string[]
  goalsMissing?: boolean
  coachActivity?: CoachActivity
  challenges?: ChallengeSummary[] | null
  banners?: Banner[]
  tipsData?: TipsData
  wellness?: Wellness | null
  myPlan?: HomePlan | null
}

export function DashboardDispatcher({ profile, coachBox, prs, movements = [], athleteCount = 0, todayWod = null, todayResults = 0, liveResults = [], todayClasses = [], weekAttendance = null, xp = null, recentMembers = [], athleteToday = null, hasBox = false, resultDates = [], nextEvent = null, hits = [], goals = [], logDates = [], goalsMissing = false, coachActivity, challenges = null, banners = [], tipsData, wellness = null, myPlan }: Props) {
  const { viewMode } = useShell()
  const router = useRouter()
  useEffect(() => { if (viewMode === 'admin') router.replace('/manage') }, [viewMode, router])
  const coachView = viewMode !== 'athlete'
  const strip = <BannerStrip banners={banners.filter(b => b.audience === 'all' || b.audience === (coachView ? 'coaches' : 'athletes'))} />
  if (viewMode === 'coach' || viewMode === 'admin') {
    return <CoachDashboard profile={profile} box={coachBox} athleteCount={athleteCount} todayWod={todayWod} todayResults={todayResults} liveResults={liveResults} todayClasses={todayClasses} weekAttendance={weekAttendance} recentMembers={recentMembers} nextEvent={nextEvent} activity={coachActivity} challenges={challenges} banners={strip} wellness={wellness} />
  }
  return <AthleteDashboard profile={profile} prs={prs} movements={movements} today={athleteToday} hasBox={hasBox} resultDates={resultDates} nextEvent={nextEvent} hits={hits} goals={goals} logDates={logDates} goalsMissing={goalsMissing} challenges={challenges} banners={strip} tipsData={tipsData} myPlan={myPlan} xp={xp} />
}
