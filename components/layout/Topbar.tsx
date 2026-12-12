'use client'
import { usePathname, useRouter } from 'next/navigation'
import { motion } from 'motion/react'
import { CaretLeft } from '@/components/ui/icons'
import { NotificationBell } from '@/components/layout/NotificationBell'
import { ProfileMenu } from '@/components/layout/ProfileMenu'
import type { Profile } from '@/lib/types/database'

interface TopbarProps {
  title: string
  profile: Profile
  actions?: React.ReactNode
  /** Where the back arrow goes. Defaults to the parent path on nested screens. */
  backHref?: string | null
  /** PC only (lg+): grey line under the title (date, section…). */
  subtitle?: React.ReactNode
  /** PC only (lg+): replaces the title, e.g. "Hola, Martín" instead of "Inicio". */
  desktopTitle?: string
  /** PC only (lg+): header buttons before the bell (the phone's floating "+" becomes these). */
  desktopActions?: React.ReactNode
  /** The page draws its own big header on PC: keep only the back arrow, bell and avatar there. */
  pageHeader?: boolean
}

/**
 * Parent of a nested screen, or null on top-level screens (those have the tab bar).
 * /coach/... counts as one level: /coach/publish-wod is top-level, /settings/profile is nested.
 */
function parentOf(pathname: string): string | null {
  const parts = pathname.split('/').filter(Boolean)
  const depth = parts[0] === 'coach' || parts[0] === 'manage' ? parts.length - 1 : parts.length
  if (depth <= 1) return null
  if (parts[0] === 'calendar' && parts[1] === 'event') {
    return parts.length > 3 ? `/${parts.slice(0, 3).join('/')}` : '/calendar'
  }
  return `/${parts.slice(0, -1).join('/')}`
}

/**
 * Large-title header (iOS style). Nested screens get a back arrow, since iPhone has no
 * system back button. Notifications and Settings live on every screen.
 * On PC (lg+) it grows into a page header: bigger title, optional subtitle and header buttons.
 */
export function Topbar({ title, profile, actions, backHref, subtitle, desktopTitle, desktopActions, pageHeader }: TopbarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const back = backHref === undefined ? parentOf(pathname) : backHref
  const text = desktopTitle
    ? <><span className="lg:hidden">{title}</span><span className="hidden lg:inline">{desktopTitle}</span></>
    : title

  return (
    <header className={`h-[64px] ${pageHeader ? 'lg:h-[64px]' : 'lg:h-[88px]'} flex items-center justify-between gap-2 lg:gap-6 px-4 lg:px-8 xl:px-10 sticky top-0 bg-bg z-20 pt-[env(safe-area-inset-top)] box-content`}>
      <div className="flex items-center gap-1 min-w-0">
        {back && (
          <motion.button type="button" whileTap={{ scale: 0.88 }} aria-label="Volver"
            initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }}
            onClick={() => (window.history.length > 1 ? router.back() : router.push(back))}
            className="-ml-2 size-10 flex-shrink-0 grid place-items-center rounded-full text-t hover:bg-p2">
            <CaretLeft size={24} weight="bold" />
          </motion.button>
        )}
        <div className={pageHeader ? 'min-w-0 lg:hidden' : 'min-w-0'}>
          {back
            ? <h1 className="text-[18px] lg:text-[22px] font-semibold min-w-0 truncate leading-tight">{text}</h1>
            : <h1 className={`font-wide min-w-0 leading-none whitespace-nowrap lg:truncate ${title.length > 14 ? 'text-[19px]' : title.length > 9 ? 'text-[23px]' : 'text-[28px]'} lg:text-[30px] xl:text-[34px]`}>{text}</h1>}
          {subtitle && <p className="hidden lg:block text-mu text-sm mt-1.5 truncate first-letter:uppercase">{subtitle}</p>}
        </div>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {desktopActions && <div className="hidden lg:flex items-center gap-2 mr-2">{desktopActions}</div>}
        {actions}
        <NotificationBell />
        <ProfileMenu profile={profile} />
      </div>
    </header>
  )
}
