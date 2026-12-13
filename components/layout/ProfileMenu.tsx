'use client'
// Top-right avatar: photo or initials. Opens a small sheet with the shortcuts a person needs most.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { UserCircle, Ticket, Storefront, Gear, Lifebuoy, ChevronRight, IdentificationCard } from '@/components/ui/icons'
import { Modal } from '@/components/ui/Modal'
import { useShell, MODE_LABEL } from '@/lib/hooks/useShell'
import { createClient } from '@/lib/supabase/client'
import { todayISO } from '@/lib/utils/dates'
import type { Profile } from '@/lib/types/database'

function planLine(m: { plan_name: string; classes_total: number | null; classes_used: number; ends_on: string } | null): string | null {
  if (!m) return null
  const left = m.classes_total != null ? Math.max(0, m.classes_total - m.classes_used) : null
  return left != null ? `${m.plan_name} · te quedan ${left} de ${m.classes_total} clases` : `${m.plan_name} · vence ${m.ends_on}`
}

export function ProfileMenu({ profile }: { profile: Profile }) {
  const { viewMode, activeBoxId } = useShell()
  const [open, setOpen] = useState(false)
  const [plan, setPlan] = useState<string | null>(null)
  const initials = profile.full_name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase()

  // Only when the menu opens: one small lookup for the plan summary. Any failure just hides the line.
  useEffect(() => {
    if (!open || !activeBoxId) return
    let alive = true
    void (async () => {
      try {
        const today = todayISO()
        const { data } = await createClient().from('memberships')
          .select('plan_name, classes_total, classes_used, ends_on')
          .eq('user_id', profile.id).eq('box_id', activeBoxId).eq('status', 'active')
          .lte('starts_on', today).gte('ends_on', today).order('ends_on', { ascending: false }).limit(1)
        if (alive) setPlan(planLine(((data ?? []) as any[])[0] ?? null))
      } catch { if (alive) setPlan(null) }
    })()
    return () => { alive = false }
  }, [open, activeBoxId, profile.id])

  const rows = [
    { href: '/settings/profile', icon: UserCircle, label: 'Mi perfil', hint: undefined as string | undefined },
    { href: '/plan', icon: Ticket, label: 'Mi plan', hint: plan ?? undefined },
    { href: '/pass', icon: IdentificationCard, label: 'Mi pase', hint: 'QR de entrada' },
    { href: '/store', icon: Storefront, label: 'Tienda', hint: undefined },
    { href: '/settings', icon: Gear, label: 'Configuración', hint: undefined },
    { href: '/support', icon: Lifebuoy, label: 'Ayuda', hint: undefined },
  ]

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Mi cuenta" aria-haspopup="dialog"
        className="size-10 rounded-full overflow-hidden bg-p2 text-t hover:bg-p3 active:scale-95 transition grid place-items-center flex-shrink-0">
        {profile.avatar_url
          ? <img src={profile.avatar_url} alt="" className="size-full object-cover" />
          : <span className="text-sm font-semibold" aria-hidden>{initials}</span>}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={profile.full_name} subtitle={`Modo ${MODE_LABEL[viewMode].toLowerCase()}`}>
        <nav className="flex flex-col gap-1.5" aria-label="Mi cuenta">
          {rows.map(r => (
            <Link key={r.href} href={r.href} onClick={() => setOpen(false)}
              className="flex items-center gap-3.5 p-3 rounded-2xl bg-p2 hover:bg-p3 transition-colors">
              <span className="size-10 rounded-xl grid place-items-center flex-shrink-0 bg-p3 text-t"><r.icon size={20} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-sm">{r.label}</span>
                {r.hint && <span className="block text-mu text-xs leading-snug truncate">{r.hint}</span>}
              </span>
              <ChevronRight size={16} className="text-fa" aria-hidden />
            </Link>
          ))}
        </nav>
      </Modal>
    </>
  )
}
