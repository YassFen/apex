'use client'
import { Logo } from '@/components/ui/Logo'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SidebarSimple } from '@/components/ui/icons'
import {
  LayoutGrid, TrendingUp, Timer, Flame, Activity,
  BarChart3, Calculator, Users, User, Trophy, Dumbbell,
  ChevronDown, History, CalendarDays, Medal, BookOpenText, Gear, UserCircle, Storefront,
  CalendarCheck, Megaphone, Ticket, ChalkboardTeacher, ChartPieSlice, ShieldCheck, Lifebuoy, RectangleDashed, ShieldStar, Books, IdentificationCard, QrCode,
} from '@/components/ui/icons'
import { cn } from '@/lib/utils/cn'
import { useShell, MODE_LABEL } from '@/lib/hooks/useShell'
import { RoleSwitch } from '@/components/layout/RoleSwitch'
import { APP_VERSION } from '@/lib/constants/version'
import type { Profile } from '@/lib/types/database'

// Analytics is coach-only (box-level stats). Athletes see their own history in /prs.
const ATHLETE_NAV = [
  { label: 'Mi cuenta', items: [
    { href: '/settings/profile', icon: UserCircle, label: 'Mi perfil' },
    { href: '/store',        icon: Storefront, label: 'Tienda' },
    { href: '/plan',         icon: Ticket,     label: 'Mi plan' },
    { href: '/pass',         icon: IdentificationCard, label: 'Mi pase' },
  ]},
  { label: 'Entrenar', items: [
    { href: '/dashboard',    icon: LayoutGrid, label: 'Inicio' },
    { href: '/wod',          icon: Flame,      label: 'WOD del día', dot: true },
    { href: '/classes',      icon: CalendarCheck, label: 'Clases' },
    { href: '/calendar',     icon: CalendarDays, label: 'Calendario' },
    { href: '/wod/history',  icon: History,    label: 'Historial de WODs' },
    { href: '/timer',        icon: Timer,      label: 'Timer' },
  ]},
  { label: 'Progreso', items: [
    { href: '/league',       icon: ShieldStar, label: 'Liga' },
    { href: '/prs',          icon: TrendingUp, label: 'Récords' },
    { href: '/benchmarks',   icon: Trophy,     label: 'Benchmarks' },
    { href: '/competitions', icon: Medal,      label: 'Competencias' },
    { href: '/announcements', icon: Megaphone, label: 'Comunicados' },
  ]},
  { label: 'Herramientas', items: [
    { href: '/calc',         icon: Calculator, label: 'Calculadora RM' },
    { href: '/movements',    icon: BookOpenText, label: 'Ejercicios' },
  ]},
  { label: 'Ajustes', items: [
    { href: '/support',      icon: Lifebuoy,   label: 'Ayuda' },
    { href: '/settings',     icon: Gear,       label: 'Configuración' },
  ]},
]

const COACH_NAV = [
  { label: 'Mi cuenta', items: [{ href: '/settings/profile', icon: UserCircle, label: 'Mi perfil' }] },
  { label: 'Box', items: [
    { href: '/dashboard',           icon: LayoutGrid, label: 'Inicio' },
    { href: '/coach/publish-wod',   icon: Flame,      label: 'WOD' },
    { href: '/coach/library',       icon: Books,      label: 'Biblioteca de WODs' },
    { href: '/coach/competitions',  icon: Medal,      label: 'Competencias del box' },
    { href: '/calendar',            icon: CalendarDays, label: 'Calendario' },
    { href: '/classes',             icon: CalendarCheck, label: 'Mis clases' },
    { href: '/checkin',             icon: QrCode,     label: 'Recepción' },
    { href: '/coach/wod-live',      icon: Activity,   label: 'En vivo', dot: true },
    { href: '/coach/athletes',      icon: Users,      label: 'Atletas' },
    { href: '/analytics',           icon: BarChart3,  label: 'Estadísticas' },
    { href: '/league',              icon: ShieldStar, label: 'Liga y retos' },
    { href: '/announcements',       icon: Megaphone,  label: 'Comunicados' },
  ]},
  { label: 'Herramientas', items: [
    { href: '/calc',                icon: Calculator, label: 'Calculadora RM' },
    { href: '/movements',           icon: BookOpenText, label: 'Ejercicios' },
    { href: '/timer',               icon: Timer,      label: 'Timer' },
  ]},
  { label: 'Ajustes', items: [
    { href: '/support',             icon: Lifebuoy,   label: 'Ayuda' },
    { href: '/settings',            icon: Gear,       label: 'Configuración' },
  ]},
]

const ADMIN_NAV = [
  { label: 'Mi cuenta', items: [{ href: '/settings/profile', icon: UserCircle, label: 'Mi perfil' }] },
  { label: 'Administración', items: [
    { href: '/manage',               icon: ChartPieSlice,     label: 'Resumen' },
    { href: '/manage/members',       icon: Users,             label: 'Personas' },
    { href: '/checkin',              icon: QrCode,            label: 'Recepción' },
    { href: '/manage/plans',         icon: Ticket,            label: 'Planes' },
    { href: '/manage/schedule',      icon: CalendarDays,      label: 'Horarios' },
    { href: '/manage/coaches',       icon: ChalkboardTeacher, label: 'Coaches' },
    { href: '/announcements',        icon: Megaphone,         label: 'Comunicados' },
    { href: '/manage/banners',       icon: RectangleDashed,   label: 'Banners' },
    { href: '/coach/library',        icon: Books,             label: 'Biblioteca de WODs' },
    { href: '/coach/competitions',   icon: Medal,             label: 'Competencias del box' },
  ]},
  { label: 'Ajustes', items: [
    { href: '/support',              icon: Lifebuoy,          label: 'Ayuda' },
    { href: '/settings',             icon: Gear,              label: 'Configuración' },
  ]},
]

/**
 * Desktop menu width. 'auto' = icons only at lg (1024–1279 px), full at xl; the person can pin
 * it to 'icons' or 'full' with the button at the bottom (saved in localStorage `apex.sidebarRail`).
 */
export type Rail = 'auto' | 'icons' | 'full'
export const RAIL_KEY = 'apex.sidebarRail'
/** Left margin of the content next to the menu (Tailwind needs literal classes). */
export const RAIL_MAIN: Record<Rail, string> = { auto: 'lg:ml-[76px] xl:ml-[240px]', icons: 'lg:ml-[76px]', full: 'lg:ml-[240px]' }
const RAIL_ASIDE: Record<Rail, string> = { auto: 'w-[76px] xl:w-[240px]', icons: 'w-[76px]', full: 'w-[240px]' }
// Shown only when the menu is wide / only when it is icons. The aside itself is lg-only.
const WIDE: Record<Rail, { block: string; flex: string; inline: string }> = {
  auto: { block: 'hidden xl:block', flex: 'hidden xl:flex', inline: 'hidden xl:inline' },
  icons: { block: 'hidden', flex: 'hidden', inline: 'hidden' },
  full: { block: 'block', flex: 'flex', inline: 'inline' },
}
const NARROW: Record<Rail, { block: string; flex: string }> = {
  auto: { block: 'block xl:hidden', flex: 'flex xl:hidden' },
  icons: { block: 'block', flex: 'flex' },
  full: { block: 'hidden', flex: 'hidden' },
}

export function Sidebar({ profile, onClose, rail = 'auto', onRail }: { profile: Profile; isOpen?: boolean; onClose: () => void; rail?: Rail; onRail?: (r: Rail) => void }) {
  const pathname = usePathname()
  const { viewMode, boxes, activeBoxId, setActiveBoxId, isPlatformAdmin } = useShell()
  const nav = viewMode === 'admin' ? ADMIN_NAV : viewMode === 'coach' ? COACH_NAV : ATHLETE_NAV
  const initials = profile.full_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
  const wide = WIDE[rail], narrow = NARROW[rail]

  const activeBox = boxes.find(b => b.id === activeBoxId) ?? boxes[0]

  return (
    <>
      {/* Desktop only: phones and tablets use the bottom tab bar. */}
      <aside className={cn('hidden lg:flex fixed top-0 left-0 bottom-0 bg-p flex-col z-30 transition-[width] duration-200', RAIL_ASIDE[rail])}>
        <div className="px-5 py-[22px] flex items-center gap-3 min-h-[78px]">
          <span className={wide.block}><Logo size={34} /></span>
          <span className={narrow.block}><Logo size={30} /></span>
        </div>

        {/* Box selector + mode toggle (wide menu only) */}
        <div className={cn(wide.flex, 'px-3 pb-3 flex-col gap-2')}>
          {boxes.length > 0 && (
            <label className="relative block">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-fa">
                <Dumbbell size={13} />
              </span>
              <select
                value={activeBoxId ?? ''}
                onChange={e => setActiveBoxId(e.target.value)}
                aria-label="Box"
                className="w-full appearance-none bg-p2 rounded-xl pl-8 pr-8 py-2.5 text-[12px] font-semibold text-t outline-none focus:bg-p3 cursor-pointer truncate"
              >
                {boxes.map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fa pointer-events-none" />
            </label>
          )}
          <RoleSwitch variant="sidebar" />
        </div>

        <nav className="flex-1 py-2 px-2.5 overflow-y-auto overflow-x-hidden flex flex-col gap-1 [scrollbar-width:thin]">
          {nav.map(group => (
            <div key={group.label}>
              <div className={cn(wide.block, 'px-2.5 pt-3 pb-1.5 text-xs text-mu font-semibold')}>{group.label}</div>
              <div className={cn(narrow.block, 'mx-3 my-2 h-px bg-[var(--ln)]')} aria-hidden />
              {group.items.map(item => {
                const active = pathname === item.href || (item.href !== '/dashboard' && item.href !== '/manage' && pathname.startsWith(item.href + '/') && !nav.some(g => g.items.some(i => i.href !== item.href && pathname.startsWith(i.href) && i.href.length > item.href.length)))
                const Icon = item.icon
                return (
                  <Link
                    key={item.href} href={item.href} onClick={onClose} title={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex items-center gap-3 px-3 py-[11px] rounded-xl text-[13px] font-medium transition-all duration-[180ms]',
                      active
                        ? 'bg-p2 text-t font-semibold'
                        : 'text-mu hover:bg-p2 hover:text-t'
                    )}
                  >
                    <Icon size={17} strokeWidth={active ? 2.2 : 1.9} className={cn('flex-shrink-0', active ? 'text-ac' : '')} aria-hidden />
                    <span className={cn(wide.inline, 'truncate')}>{item.label}</span>
                    <span className={cn(narrow.block, 'sr-only')}>{item.label}</span>
                    {(item as any).dot && !active && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 w-[7px] h-[7px] rounded-full bg-ac animate-pulse" />
                    )}
                  </Link>
                )
              })}
            </div>
          ))}
          {isPlatformAdmin && (
            <Link href="/admin" title="Panel de la aplicación" className="mt-2 flex items-center gap-3 px-3 py-[11px] rounded-xl text-[13px] font-medium text-mu hover:bg-p2 hover:text-t transition-colors">
              <ShieldCheck size={17} className="flex-shrink-0" aria-hidden /> <span className={cn(wide.inline, 'truncate')}>Panel de la aplicación</span>
            </Link>
          )}
        </nav>

        <Link
          href="/settings" onClick={onClose} title="Configuración"
          className="px-5 py-4 flex items-center gap-2.5 hover:bg-p2 transition-colors"
        >
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
          ) : (
            <div className="w-9 h-9 rounded-full bg-p3 grid place-items-center font-bold text-sm text-t flex-shrink-0">
              {initials}
            </div>
          )}
          <div className={cn(wide.block, 'min-w-0 flex-1')}>
            <div className="font-semibold text-sm leading-tight truncate">{profile.full_name.split(' ')[0]}</div>
            <div className="text-mu text-[11px] truncate">
              {MODE_LABEL[viewMode]}
              {activeBox ? ` · ${activeBox.name}` : profile.city ? ` · ${profile.city}` : ''}
            </div>
          </div>
        </Link>

        <div className="px-3 pb-3 pt-1 flex items-center gap-2">
          {onRail && (
            <>
              <button type="button" onClick={() => onRail('full')} aria-label="Expandir menú" title="Expandir menú"
                className={cn(narrow.flex, 'mx-auto size-9 rounded-xl items-center justify-center text-mu hover:bg-p2 hover:text-t')}>
                <SidebarSimple size={18} aria-hidden />
              </button>
              <button type="button" onClick={() => onRail('icons')} aria-label="Contraer menú" title="Contraer menú"
                className={cn(wide.flex, 'size-9 rounded-xl items-center justify-center text-mu hover:bg-p2 hover:text-t flex-shrink-0')}>
                <SidebarSimple size={18} weight="fill" aria-hidden />
              </button>
            </>
          )}
          <span className={cn(wide.block, 'flex-1 text-xs text-mu/70 font-semibold text-center pr-9')}>APEX · v{APP_VERSION}</span>
        </div>
      </aside>
    </>
  )
}
