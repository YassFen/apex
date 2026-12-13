'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { QrCode } from '@/components/ui/QrCode'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { Empty } from '@/components/manage/ui'
import { BoxSwitch } from '@/components/store/shared'
import { IdentificationCard, FirstAidKit, Ticket, CaretRight, ArrowsClockwise } from '@/components/ui/icons'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/utils/errors'
import { PLAN_STATE_META, classesLeft, planState } from '@/lib/utils/membership'
import { MEDICAL_META, medicalLine, medicalState, passUrl } from '@/lib/utils/front-desk'
import { formatDateOnly } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import type { BoxLite } from '@/components/store/data'
import type { Membership, Profile } from '@/lib/types/database'

export function PassView({ profile, box, boxes, today, origin, code, missing, membership, medicalUntil, lastCheckin }: {
  profile: Profile; box: BoxLite | null; boxes: BoxLite[]; today: string; origin: string; code: string | null; missing: boolean
  membership: Membership | null; medicalUntil: string | null; lastCheckin: string | null
}) {
  const router = useRouter()
  const { fire } = useToast()
  const [renewing, setRenewing] = useState(false)
  const [busy, setBusy] = useState(false)

  // Keep the screen on while the pass is shown at reception.
  useEffect(() => {
    let lock: any = null
    const nav = navigator as any
    const take = () => { nav.wakeLock?.request?.('screen').then((l: any) => { lock = l }).catch(() => {}) }
    take()
    const onVis = () => { if (document.visibilityState === 'visible') take() }
    document.addEventListener('visibilitychange', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); lock?.release?.().catch?.(() => {}) }
  }, [])

  async function renew() {
    if (!box) return
    setBusy(true)
    const { error } = await createClient().rpc('my_pass', { p_box: box.id, p_renew: true })
    setBusy(false)
    if (error) { fire(friendlyError(error.message), 'error'); return }
    setRenewing(false); fire('Nuevo código listo. El anterior ya no sirve.', 'ok'); router.refresh()
  }

  const state = planState(membership, today)
  const meta = PLAN_STATE_META[state]
  const left = classesLeft(membership)
  const med = medicalState(medicalUntil, today)

  return (
    <>
      <Topbar title="Mi pase" profile={profile} />
      <div className="p-4 lg:p-6 grid grid-cols-1 gap-4 max-w-md w-full mx-auto">
        {box && <BoxSwitch boxes={boxes} current={box.id} base="/pass" />}

        {!box ? (
          <Empty icon={<IdentificationCard size={26} />} title="Aún no estás en un box" body="Únete a tu box con su código de invitación para tener tu pase de entrada." />
        ) : missing || !code ? (
          <Empty icon={<IdentificationCard size={26} />} title="El pase todavía no está disponible" body="Tu box aún no activa la entrada con QR. Mientras tanto, avisa en recepción al llegar." />
        ) : (
          <>
            <Card className="flex flex-col items-center gap-4 text-center animate-fade-up">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-mu">{box.name}</div>
                <div className="font-display text-2xl font-bold tracking-tight truncate">{profile.full_name ?? 'Atleta'}</div>
              </div>
              <QrCode value={passUrl(origin, code)} size={248} label={`Pase de entrada de ${profile.full_name ?? 'atleta'}`} />
              <div>
                <div className="font-display text-2xl font-bold tracking-widest tabular-nums">{code.slice(0, 4)} {code.slice(4)}</div>
                <p className="text-xs text-mu mt-1 text-pretty">Muéstralo en recepción al llegar. Si el lector no lo toma, dicta el código.</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Badge color={meta.color}>{meta.label}</Badge>
                <Badge color={MEDICAL_META[med].color}>{MEDICAL_META[med].label}</Badge>
              </div>
              {lastCheckin && (
                <p className="text-xs text-fa">Última entrada: {formatDateOnly(lastCheckin.slice(0, 10), { weekday: 'long', day: 'numeric', month: 'short' })}, {new Date(lastCheckin).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Santiago' })}</p>
              )}
            </Card>

            <Link href={`/plan?box=${box.id}`} className="tap-card flex items-center gap-3 p-4 rounded-2xl bg-p">
              <span className="size-10 rounded-full bg-p2 grid place-items-center flex-shrink-0"><Ticket size={18} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold truncate">{membership?.plan_name ?? 'Sin plan'}</span>
                <span className={cn('block text-xs', state === 'expired' || state === 'no_classes' ? 'text-rd' : state === 'expiring' ? 'text-or' : 'text-mu')}>
                  {membership ? `${membership.ends_on < today ? 'Venció' : 'Vence'} el ${formatDateOnly(membership.ends_on, { day: 'numeric', month: 'short' })}${left !== null ? ` · quedan ${left} clases` : ''}` : 'Revisa los planes en la Tienda'}
                </span>
              </span>
              <CaretRight size={16} className="text-fa" aria-hidden />
            </Link>

            <div className="flex items-center gap-3 p-4 rounded-2xl bg-p">
              <span className="size-10 rounded-full bg-p2 grid place-items-center flex-shrink-0"><FirstAidKit size={18} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Apto médico</span>
                <span className={cn('block text-xs', MEDICAL_META[med].tone)}>{medicalLine(medicalUntil, today)}</span>
                {(med === 'none' || med === 'expired' || med === 'expiring') && <span className="block text-xs text-mu mt-0.5 text-pretty">Lleva tu certificado al box; la administración lo registra.</span>}
              </span>
            </div>

            <button type="button" onClick={() => setRenewing(true)} className="h-11 rounded-full text-sm font-semibold text-mu hover:text-t inline-flex items-center justify-center gap-2">
              <ArrowsClockwise size={16} aria-hidden /> Generar un código nuevo
            </button>
          </>
        )}
      </div>
      <ConfirmDialog open={renewing} onClose={() => setRenewing(false)} onConfirm={renew} busy={busy} confirmLabel="Generar nuevo"
        title="¿Generar un código nuevo?" body="Úsalo si compartiste una captura de tu pase. El código anterior deja de funcionar al instante." />
    </>
  )
}
