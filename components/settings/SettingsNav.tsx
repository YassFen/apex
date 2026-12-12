'use client'
// Settings sections grouped for the hub and for the left list of the two-pane layout on PC.
import Link from 'next/link'
import {
  UserCircle, Barbell, ShieldCheck, Buildings, UsersThree, ChartPolar, PaintBrush, Bell, Lock,
  SquaresFour, Storefront, Ticket, BookOpenText, Lifebuoy, ShieldStar,
} from '@/components/ui/icons'
import { useShell } from '@/lib/hooks/useShell'
import { cn } from '@/lib/utils/cn'
import type { Profile } from '@/lib/types/database'

export type SettingsRow = { href?: string; onClick?: () => void; icon: typeof Bell; label: string; hint?: string }
export type SettingsGroup = { title: string; rows: SettingsRow[] }

export function useSettingsGroups(profile: Profile, ownsBox: boolean): SettingsGroup[] {
  const { viewMode } = useShell()
  return [
    { title: 'General', rows: [
      { href: '/settings/profile', icon: UserCircle, label: 'Mi perfil' },
      ...(viewMode === 'athlete' ? [
        { href: '/store', icon: Storefront, label: 'Tienda', hint: 'Compra o renueva tu plan' },
        { href: '/plan', icon: Ticket, label: 'Mi plan', hint: 'Clases e historial' },
      ] : []),
      ...(ownsBox ? [{ href: '/settings/box', icon: Buildings, label: 'Mi box' }] : []),
      { href: '/settings/boxes', icon: UsersThree, label: 'Mis boxes', hint: 'Unirme a otro' },
      { href: '/settings/training', icon: Barbell, label: 'Entrenamiento', hint: `${profile.preferred_unit} · ${profile.sex === 'f' ? 'Femenino' : profile.sex === 'm' ? 'Masculino' : 'Sin definir'}` },
      { href: '/settings/athletic', icon: ChartPolar, label: 'Perfil atlético' },
      { href: '/movements', icon: BookOpenText, label: 'Biblioteca de ejercicios' },
    ]},
    { title: 'Funciones', rows: [
      { href: '/settings/notifications', icon: Bell, label: 'Notificaciones' },
      { href: '/settings/appearance', icon: PaintBrush, label: 'Apariencia', hint: 'Modo y color' },
      { href: '/dashboard?edit=1', icon: SquaresFour, label: 'Personalizar Inicio', hint: 'Orden y widgets' },
    ]},
    { title: 'Datos y privacidad', rows: [
      { href: '/settings/privacy', icon: Lock, label: 'Privacidad', hint: profile.profile_public ? 'Perfil público' : 'Perfil privado' },
      { href: '/settings/security', icon: ShieldCheck, label: 'Cuenta y seguridad' },
    ]},
    { title: 'Comunidad y ayuda', rows: [
      { href: '/league', icon: ShieldStar, label: 'Liga', hint: 'Niveles, racha y retos' },
      { href: '/support', icon: Lifebuoy, label: 'Ayuda', hint: 'Reportar un problema' },
    ]},
  ]
}

/** Left pane of the settings screens on PC. */
export function SettingsNav({ profile, ownsBox, activeHref }: { profile: Profile; ownsBox: boolean; activeHref: string }) {
  const groups = useSettingsGroups(profile, ownsBox)
  return (
    <nav aria-label="Secciones de configuración" className="flex flex-col gap-5">
      {groups.map(g => (
        <div key={g.title}>
          <h2 className="text-xs text-mu px-3 mb-1.5">{g.title}</h2>
          <ul className="flex flex-col gap-0.5">
            {g.rows.map(r => {
              const on = r.href === activeHref
              return (
                <li key={r.label}>
                  <Link href={r.href ?? '#'} aria-current={on ? 'page' : undefined}
                    className={cn('flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] transition-colors', on ? 'bg-p2 text-t font-medium' : 'text-mu hover:text-t hover:bg-p')}>
                    <r.icon size={20} aria-hidden className="flex-shrink-0" />
                    <span className="truncate">{r.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}
