'use client'
import { useEffect, useState } from 'react'
import { MotionConfig } from 'motion/react'
import { Sidebar, RAIL_KEY, RAIL_MAIN, type Rail } from './Sidebar'
import { MobileNav } from './MobileNav'
import { ShellProvider } from '@/lib/hooks/useShell'
import { ToastProvider } from '@/components/ui/Toast'
import type { Profile, Box } from '@/lib/types/database'
import type { Notice } from '@/lib/utils/notifications'
import { DEMO_USER_ID } from '@/lib/demo/client'
import { DemoTour } from '@/components/demo/DemoTour'
import { Telemetry } from '@/components/layout/Telemetry'
import { OfflineSync } from '@/components/layout/OfflineSync'
import { BookingWatcher } from '@/components/layout/BookingWatcher'
import { AnnouncementCenter } from '@/components/announcements/AnnouncementCenter'
import type { ShellAnnouncement } from '@/lib/utils/announcements'

export function DashboardShell({ profile, boxes, notices = [], adminBoxIds = [], isPlatformAdmin = false, announcements = [], coachAllowed, children }: { coachAllowed?: boolean; announcements?: ShellAnnouncement[]; profile: Profile; boxes: Box[]; notices?: Notice[]; adminBoxIds?: string[]; isPlatformAdmin?: boolean; children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  // Desktop menu width (icons / full / automatic by screen size). Read after mount so SSR matches.
  const [rail, setRailState] = useState<Rail>('auto')
  useEffect(() => {
    try { const v = localStorage.getItem(RAIL_KEY); if (v === 'icons' || v === 'full') setRailState(v) } catch {}
  }, [])
  const setRail = (r: Rail) => { setRailState(r); try { localStorage.setItem(RAIL_KEY, r) } catch {} }
  return (
    <ShellProvider profile={profile} boxes={boxes} notices={notices} adminBoxIds={adminBoxIds} isPlatformAdmin={isPlatformAdmin} coachAllowed={coachAllowed} openSidebar={() => setSidebarOpen(true)}>
      <MotionConfig reducedMotion="user">
      <ToastProvider>
        <Telemetry />
        <OfflineSync />
        {profile.id !== DEMO_USER_ID && <BookingWatcher userId={profile.id} />}
        <div className="flex min-h-dvh bg-bg">
          <Sidebar profile={profile} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} rail={rail} onRail={setRail} />
          <main className={`flex-1 min-w-0 flex flex-col ${RAIL_MAIN[rail]} min-h-dvh pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-0 transition-[margin] duration-200`}>
            {/* PC: full width next to the menu, soft cap only on very large monitors */}
            <div className="flex-1 min-w-0 flex flex-col w-full 2xl:max-w-[1600px] 2xl:mx-auto">
            {/* DEMO MODE: mode switch, guided tour, exit */}
            {profile.id === DEMO_USER_ID && <DemoTour />}
            <AnnouncementCenter items={announcements} userId={profile.id} />
            {children}
            </div>
          </main>
          <MobileNav profile={profile} />
        </div>
      </ToastProvider>
      </MotionConfig>
    </ShellProvider>
  )
}
