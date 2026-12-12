'use client'
// "Más": MacroFactor-style profile header + grouped lists. Each row opens its own screen (/settings/[section]).
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { SignOut } from '@/components/ui/icons'
import { useSettingsGroups } from './SettingsNav'
import { Topbar } from '@/components/layout/Topbar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ListGroup, ListRow } from '@/components/ui/kit'
import { RoleSwitch } from '@/components/layout/RoleSwitch'
import { createClient } from '@/lib/supabase/client'
import { roleLabel } from '@/lib/utils/cn'
import { APP_VERSION } from '@/lib/constants/version'
import type { Profile } from '@/lib/types/database'

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
function memberSince(iso: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})/.exec(iso ?? '')
  if (!m) return null
  const month = MONTHS[Number(m[2]) - 1]
  return month ? `${month} ${m[1]}` : null
}

export function SettingsHub({ profile, ownsBox }: { profile: Profile; ownsBox: boolean }) {
  const router = useRouter()
  const [confirmOut, setConfirmOut] = useState(false)
  const [busy, setBusy] = useState(false)
  const initials = profile.full_name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase()
  const since = memberSince(profile.created_at)

  async function signOut() {
    setBusy(true)
    await createClient().auth.signOut()
    router.push('/auth/login')
    router.refresh()
  }

  const groups = useSettingsGroups(profile, ownsBox)
  return (
    <>
      <Topbar title="Más" profile={profile} />
      <div className="p-4 lg:p-6 lg:px-8 xl:px-10 flex flex-col gap-7 max-w-2xl lg:max-w-none 2xl:max-w-[1600px] w-full mx-auto pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-6 lg:grid lg:grid-cols-12 lg:gap-x-10 lg:gap-y-7 lg:items-start lg:content-start">
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-p lg:col-start-6 lg:col-span-7 lg:row-start-1">
          {profile.avatar_url
            ? <img src={profile.avatar_url} alt="" className="size-16 rounded-full object-cover flex-shrink-0" />
            : <span className="size-16 rounded-full bg-t text-bg grid place-items-center text-xl font-semibold flex-shrink-0" aria-hidden>{initials}</span>}
          <span className="min-w-0 flex-1">
            <span className="block text-[22px] font-semibold tracking-tight leading-tight truncate">{profile.full_name}</span>
            <span className="block text-mu text-sm truncate">{since ? `Miembro desde ${since}` : roleLabel(profile.role)}</span>
          </span>
        </div>

        <section className="flex flex-col gap-3 lg:col-start-6 lg:col-span-7">
          <h2 className="text-[22px] font-semibold tracking-tight leading-none px-1">Cambiar de modo</h2>
          <div className="flex flex-col gap-1.5"><RoleSwitch /></div>
        </section>

        <div className="contents lg:flex lg:flex-col lg:gap-7 lg:col-start-1 lg:col-span-5 lg:row-start-1 lg:row-span-4">
        {groups.map(g => g.rows.length > 0 && (
          <section key={g.title} className="flex flex-col gap-3">
            <h2 className="text-[22px] font-semibold tracking-tight leading-none px-1">{g.title}</h2>
            <ListGroup>
              {g.rows.map(r => (
                <ListRow key={r.label} href={r.href} onClick={r.onClick} icon={<r.icon size={22} aria-hidden />} label={r.label} value={r.hint} />
              ))}
            </ListGroup>
          </section>
        ))}
        </div>

        <ListGroup className="lg:col-start-6 lg:col-span-7">
          <ListRow onClick={() => setConfirmOut(true)} icon={<SignOut size={22} aria-hidden />} label="Cerrar sesión" danger />
        </ListGroup>
        <p className="text-center text-xs text-fa lg:col-start-6 lg:col-span-7 lg:text-left">APEX {APP_VERSION} · {profile.email}</p>
      </div>
      <ConfirmDialog open={confirmOut} title="¿Cerrar sesión?" body="Tendrás que volver a ingresar tu email y contraseña." confirmLabel="Cerrar sesión" danger busy={busy}
        onConfirm={signOut} onClose={() => setConfirmOut(false)} />
    </>
  )
}
