'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { Avatar, BoxTabs, Empty, MigrationNotice } from '@/components/manage/ui'
import { QrCode as QrIcon, Scan, CheckCircle, WarningCircle, XCircle, IdentificationCard } from '@/components/ui/icons'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/utils/errors'
import { PLAN_STATE_META, classesLeft, isMissingFunction, planState } from '@/lib/utils/membership'
import { MEDICAL_META, medicalLine, medicalState, parsePassCode } from '@/lib/utils/front-desk'
import { formatDateOnly } from '@/lib/utils/dates'
import { playSound } from '@/lib/utils/sound'
import { cn } from '@/lib/utils/cn'
import type { Box, Membership, Profile } from '@/lib/types/database'

export type CheckinRow = { id: string; at: string; name: string; avatar: string | null; withClass: boolean }

type Result = {
  ok: true; member_active: boolean; repeated: boolean; user_id: string; box_id: string; name: string; avatar: string | null
  plan: { name: string; kind: 'unlimited' | 'classes'; status: string; starts_on: string; ends_on: string; classes_total: number | null; classes_used: number } | null
  had_plans: boolean; medical_until: string | null; class: { name: string; time: string } | null
}

const REASONS: Record<string, string> = {
  unknown_code: 'Ese código no existe. Pide a la persona que abra Mi pase de nuevo.',
  not_staff: 'Ese pase es de otro box, o tu cuenta no es del equipo de ese box.',
}
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Santiago' })

export function CheckinView({ profile, box, boxes, today, rows, missing, initialCode }: {
  profile: Profile; box: Box | null; boxes: Box[]; today: string; rows: CheckinRow[]; missing: boolean; initialCode: string | null
}) {
  const router = useRouter()
  const { fire } = useToast()
  const [code, setCode] = useState(initialCode ?? '')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const ran = useRef(false)

  const check = useCallback(async (raw: string) => {
    const c = parsePassCode(raw)
    if (!c) { setError('El código tiene 8 letras y números. Revísalo.'); setResult(null); return }
    setBusy(true); setError(null)
    const { data, error: err } = await createClient().rpc('check_in', { p_code: c })
    setBusy(false)
    if (err) { setResult(null); setError(isMissingFunction(err) ? 'La entrada con QR todavía no está disponible en tu box.' : friendlyError(err.message)); playSound('error'); return }
    if (!data?.ok) { setResult(null); setError(REASONS[data?.reason as string] ?? 'No se pudo registrar la entrada.'); playSound('error'); return }
    setResult(data as Result); setCode('')
    playSound(verdict(data as Result, today).tone === 'red' ? 'error' : 'success')
    router.refresh()
  }, [router, today])

  // Opened from the athlete's QR with the phone camera (/checkin?c=CODE): check in once.
  useEffect(() => {
    if (initialCode && box && !ran.current) { ran.current = true; check(initialCode) }
  }, [initialCode, box, check])

  if (!box) {
    return (
      <>
        <Topbar title="Recepción" profile={profile} />
        <div className="p-4 lg:p-6 max-w-md w-full mx-auto">
          <Empty icon={<IdentificationCard size={26} />} title="Este es un pase de entrada"
            body="Solo el equipo del box puede registrar entradas. Si es tu pase, muéstralo en recepción al llegar."
            action={<Link href="/pass" className="h-11 px-5 rounded-full bg-ac text-onac text-sm font-bold inline-flex items-center">Ver mi pase</Link>} />
        </div>
      </>
    )
  }

  const v = result ? verdict(result, today) : null

  return (
    <>
      <Topbar title="Recepción" profile={profile} />
      <div className="p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-5xl w-full lg:items-start">
        <div className="grid grid-cols-1 gap-4 min-w-0">
          <BoxTabs boxes={boxes} current={box.id} base="/checkin" />
          {missing && <MigrationNotice />}

          <Card className="flex flex-col gap-3">
            <div>
              <div className="font-display text-xl font-bold tracking-tight">Registrar entrada</div>
              <p className="text-sm text-mu mt-0.5 text-pretty">Escanea el QR de Mi pase con esta pantalla o con la cámara del teléfono, o escribe el código. Marca la asistencia a la clase que está por empezar.</p>
            </div>
            <form onSubmit={e => { e.preventDefault(); check(code) }} className="flex gap-2">
              <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Código de 8 caracteres" aria-label="Código del pase"
                autoCapitalize="characters" autoComplete="off" maxLength={80}
                className="flex-1 min-w-0 h-12 px-4 rounded-xl bg-p2 text-t text-base tracking-widest outline-none ring-1 ring-inset ring-transparent focus:ring-ac/60 placeholder:tracking-normal placeholder:text-fa" />
              <Button type="submit" disabled={busy || !code.trim()} className="h-12">{busy ? 'Revisando…' : 'Registrar'}</Button>
            </form>
            <Button variant="secondary" onClick={() => setScanning(true)}><Scan size={18} aria-hidden /> Escanear con la cámara</Button>
            {error && <p role="alert" className="text-sm text-rd">{error}</p>}
          </Card>

          {result && v && (
            <Card className={cn('flex flex-col gap-4 ring-2 ring-inset animate-pop', v.tone === 'green' ? 'ring-gr/60' : v.tone === 'orange' ? 'ring-or/60' : 'ring-rd/60')} aria-live="polite">
              <div className="flex items-center gap-3">
                <Avatar name={result.name} src={result.avatar} size={56} />
                <div className="min-w-0 flex-1">
                  <div className="font-display text-xl font-bold tracking-tight truncate">{result.name}</div>
                  <div className={cn('text-sm font-semibold flex items-center gap-1.5', v.tone === 'green' ? 'text-gr' : v.tone === 'orange' ? 'text-or' : 'text-rd')}>
                    {v.tone === 'green' ? <CheckCircle size={18} weight="fill" aria-hidden /> : v.tone === 'orange' ? <WarningCircle size={18} weight="fill" aria-hidden /> : <XCircle size={18} weight="fill" aria-hidden />}
                    {v.title}
                  </div>
                </div>
              </div>
              <ul className="flex flex-col gap-1.5 text-sm">
                {v.lines.map(l => <li key={l.text} className={l.tone}>{l.text}</li>)}
              </ul>
              <div className="flex gap-2 flex-wrap">
                <Badge color={PLAN_STATE_META[v.plan].color}>{PLAN_STATE_META[v.plan].label}</Badge>
                <Badge color={MEDICAL_META[v.med].color}>{MEDICAL_META[v.med].label}</Badge>
              </div>
              <Link href={`/manage/members/${result.user_id}?box=${result.box_id}`} className="text-sm font-semibold text-mu hover:text-t">Ver ficha →</Link>
            </Card>
          )}
        </div>

        <Card className="min-w-0">
          <div className="flex items-baseline justify-between mb-3">
            <div className="text-xs font-semibold text-mu">Entradas de hoy · {formatDateOnly(today, { weekday: 'long', day: 'numeric' })}</div>
            <div className="font-display text-xl font-bold tabular-nums">{rows.length}</div>
          </div>
          {rows.length === 0 ? <p className="text-sm text-mu">Todavía no entra nadie hoy.</p> : (
            <ul className="flex flex-col divide-y divide-[var(--ln)]">
              {rows.map(r => (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <Avatar name={r.name} src={r.avatar} size={34} />
                  <span className="flex-1 min-w-0 text-sm font-semibold truncate">{r.name}</span>
                  {r.withClass && <span className="text-[11px] text-gr">Clase</span>}
                  <span className="text-xs text-mu tabular-nums">{hhmm(r.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {scanning && <Scanner onClose={() => setScanning(false)} onCode={text => { setScanning(false); check(text) }} onFail={msg => { setScanning(false); fire(msg, 'info') }} />}
    </>
  )
}

function verdict(r: Result, today: string) {
  const m = r.plan ? ({ ...r.plan, plan_name: r.plan.name } as unknown as Membership) : null
  const plan = planState(m, today)
  const med = medicalState(r.medical_until, today)
  const lines: { text: string; tone: string }[] = []
  if (!r.member_active) lines.push({ text: 'Su cuenta está dada de baja en este box.', tone: 'text-rd' })
  if (r.repeated) lines.push({ text: 'Ya había entrado en las últimas 2 horas: no se contó de nuevo.', tone: 'text-mu' })
  if (r.class) lines.push({ text: `Asistencia marcada: ${r.class.name} ${r.class.time}`, tone: 'text-gr' })
  else lines.push({ text: 'No tiene reserva para una clase de esta hora.', tone: 'text-or' })
  if (m) {
    const left = classesLeft(m)
    lines.push({ text: `${m.plan_name}: ${m.ends_on < today ? 'venció' : 'vence'} el ${formatDateOnly(m.ends_on, { day: 'numeric', month: 'short' })}${left !== null ? ` · quedan ${left} clases` : ''}`, tone: plan === 'active' ? 'text-mu' : plan === 'expiring' ? 'text-or' : 'text-rd' })
  } else if (r.had_plans) lines.push({ text: 'No tiene un plan vigente.', tone: 'text-rd' })
  lines.push({ text: `Apto médico: ${medicalLine(r.medical_until, today).toLowerCase()}`, tone: MEDICAL_META[med].tone })

  const red = !r.member_active || plan === 'expired' || plan === 'no_classes' || plan === 'frozen' || (!m && r.had_plans)
  const orange = !red && (plan === 'expiring' || med !== 'ok' || !r.class)
  const tone: 'green' | 'orange' | 'red' = red ? 'red' : orange ? 'orange' : 'green'
  const title = red ? 'Revisar antes de pasar' : orange ? 'Puede pasar, con avisos' : 'Puede pasar'
  return { tone, title, lines, plan, med }
}

/** Camera scanner with the browser's BarcodeDetector (Chrome on Android, Safari 17+ partially). */
function Scanner({ onClose, onCode, onFail }: { onClose: () => void; onCode: (text: string) => void; onFail: (msg: string) => void }) {
  const cb = useRef({ onCode, onFail })
  cb.current = { onCode, onFail }
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const W = window as any
    if (!W.BarcodeDetector || !navigator.mediaDevices?.getUserMedia) {
      cb.current.onFail('Este navegador no lee QR. Usa la cámara del teléfono: al apuntar al pase se abre esta pantalla y registra la entrada.')
      return
    }
    let stream: MediaStream | null = null
    let stop = false
    const detector = new W.BarcodeDetector({ formats: ['qr_code'] })
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(async s => {
      stream = s
      if (!video.current || stop) return
      video.current.srcObject = s
      await video.current.play().catch(() => {})
      const tick = async () => {
        if (stop || !video.current) return
        try {
          const found = await detector.detect(video.current)
          if (found?.[0]?.rawValue) { stop = true; cb.current.onCode(found[0].rawValue); return }
        } catch { /* frame not ready */ }
        setTimeout(tick, 250)
      }
      tick()
    }).catch(() => cb.current.onFail('No se pudo abrir la cámara. Revisa el permiso del navegador.'))
    return () => { stop = true; stream?.getTracks().forEach(t => t.stop()) }
  }, [])

  return (
    <div className="fixed inset-0 z-[80] bg-bg/95 grid place-items-center p-6" role="dialog" aria-label="Escanear pase">
      <div className="w-full max-w-sm flex flex-col gap-4 items-center">
        <div className="relative w-full aspect-square rounded-3xl overflow-hidden bg-p">
          <video ref={video} playsInline muted className="w-full h-full object-cover" />
          <div className="absolute inset-8 rounded-2xl ring-2 ring-ac/80 pointer-events-none" />
          <QrIcon size={28} className="absolute top-3 left-3 text-t/70" aria-hidden />
        </div>
        <p className="text-sm text-mu text-center">Apunta al QR de Mi pase.</p>
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
      </div>
    </div>
  )
}
