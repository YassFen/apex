'use client'
import { useState, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { Plus, Pencil, Trash2 } from '@/components/ui/icons'
import { Topbar } from '@/components/layout/Topbar'
import { Card } from '@/components/ui/Card'
import { PRModal } from './PRModal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { RmCelebrationModal, type Celebration } from './RmCelebrationModal'
import { InsightCard, Sparkline, SectionHeader, ListGroup } from '@/components/ui/kit'
import { MetricDetail, fmtTime, type DetailTab, type TabIcon } from '@/components/analytics/MetricDetail'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { friendlyError } from '@/lib/utils/errors'
import { lbToKg } from '@/lib/utils/units'
import { todayISO, toDateInput, formatDateOnly } from '@/lib/utils/dates'
import { cn } from '@/lib/utils/cn'
import type { Profile, Movement } from '@/lib/types/database'

// Logical filter buckets: Olympic + Weightlifting collapsed into one "Levantamiento"
const CATEGORIES = ['all', 'lifting', 'gymnastics', 'cardio', 'benchmark']
const CAT_LABELS: Record<string, string> = {
  all: 'Todos', lifting: 'Levantamiento', gymnastics: 'Gimnástico', cardio: 'Monoestructural', benchmark: 'Benchmarks',
}
const CAT_BUCKET: Record<string, string> = {
  weightlifting: 'lifting', olympic: 'lifting', gymnastics: 'gymnastics', cardio: 'cardio', benchmark: 'benchmark',
}

const METRIC_ORDER = ['1rm', '3rm', '2rm', 'max_reps', 'calories', 'time']
const METRIC_LABEL: Record<string, string> = {
  '1rm': '1RM', '2rm': '2RM', '3rm': '3RM', max_reps: 'Máx. reps', calories: 'Calorías', time: 'Tiempo',
}
const METRIC_ICON: Record<string, TabIcon> = {
  '1rm': 'barbell', '2rm': 'barbell', '3rm': 'barbell', max_reps: 'flame', calories: 'flame', time: 'clock',
}
const isWeight = (m: string) => m === '1rm' || m === '2rm' || m === '3rm'

type Unit = 'kg' | 'lb'

/** Stored value (lb for weights, seconds for time, counts otherwise) → the number shown. */
function shown(raw: number, metric: string, unit: Unit): number {
  if (isWeight(metric)) return unit === 'kg' ? lbToKg(raw) : Math.round(raw * 10) / 10
  return Math.round(raw)
}
function unitOf(metric: string, unit: Unit): string {
  if (isWeight(metric)) return unit
  if (metric === 'time') return 'min'
  if (metric === 'calories') return 'cal'
  return 'reps'
}
function valueText(raw: number, metric: string, unit: Unit): string {
  const v = shown(raw, metric, unit)
  return metric === 'time' ? fmtTime(v) : String(v)
}
const better = (metric: string, a: number, b: number) => (metric === 'time' ? a < b : a > b)

interface Lift {
  id: string; name: string; category: string; metrics: string[]
  byMetric: Record<string, any[]>   // chronological, oldest first
}

export function PRsView({ profile, prs }: { profile: Profile; prs: any[]; movements: Movement[] }) {
  const [cat, setCat]                 = useState('all')
  const [prModalOpen, setPrModalOpen] = useState(false)
  const [editingPr, setEditingPr]     = useState<any>(null)
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  const [deletingId, setDeletingId]   = useState<string | null>(null)
  const [confirmId, setConfirmId]     = useState<string | null>(null)
  const router = useRouter()
  const open = useSearchParams().get('m')
  const { fire } = useToast()
  const unit = profile.preferred_unit as Unit
  const today = todayISO()

  async function confirmDelete() {
    if (!confirmId) return
    setDeletingId(confirmId)
    const { error } = await createClient().from('pr_records').delete().eq('id', confirmId)
    setDeletingId(null)
    setConfirmId(null)
    if (error) { fire(friendlyError(error.message), 'error'); return }
    fire('Registro eliminado', 'ok')
    router.refresh()
  }
  function handleEdit(pr: any) { setEditingPr(pr); setPrModalOpen(true) }
  function closeModal() { setPrModalOpen(false); setEditingPr(null) }
  function newRecord() { setEditingPr(null); setPrModalOpen(true) }

  // One entry per movement; inside, every record type apart (a 3RM is not a worse 1RM).
  const lifts = useMemo(() => {
    const map = new Map<string, Lift>()
    for (const pr of prs) {
      const id = String(pr.movement_id)
      const l: Lift = map.get(id) ?? { id, name: pr.movements?.name ?? 'Movimiento', category: pr.movements?.category ?? '', metrics: [], byMetric: {} }
      ;(l.byMetric[pr.metric] = l.byMetric[pr.metric] ?? []).push(pr)
      map.set(id, l)
    }
    const out = [...map.values()]
    for (const l of out) {
      for (const m of Object.keys(l.byMetric)) l.byMetric[m].sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())
      l.metrics = METRIC_ORDER.filter(m => l.byMetric[m]?.length)
      for (const m of Object.keys(l.byMetric)) if (!l.metrics.includes(m)) l.metrics.push(m)
    }
    // Weights first (the main lifts), then by how much history there is.
    return out.sort((a, b) => Number(isWeight(b.metrics[0])) - Number(isWeight(a.metrics[0]))
      || Object.values(b.byMetric).flat().length - Object.values(a.byMetric).flat().length)
  }, [prs])

  const visible = lifts.filter(l => cat === 'all' || (CAT_BUCKET[l.category] ?? 'other') === cat)
  const current = open ? lifts.find(l => l.id === open) : null

  const confirm = (
    <ConfirmDialog
      open={!!confirmId}
      title="¿Eliminar registro?"
      body="Esta acción no se puede deshacer. Si era tu récord, tu récord pasa al siguiente mejor registro."
      confirmLabel="Eliminar" danger busy={!!deletingId}
      onConfirm={confirmDelete} onClose={() => setConfirmId(null)} />
  )
  const modals = (
    <>
      {prModalOpen && (
        <PRModal profile={profile} editingPr={editingPr} onClose={closeModal}
          onSaved={result => { closeModal(); setCelebration(result); router.refresh() }} />
      )}
      {confirm}
      {celebration && <RmCelebrationModal celebration={celebration} onClose={() => setCelebration(null)} />}
    </>
  )

  /* ── Detail of one movement ── */
  if (open) {
    if (!current) {
      return (
        <>
          <Topbar title="Récords" profile={profile} backHref="/prs" />
          <div className="p-4 lg:p-6 lg:px-8 xl:px-10 max-w-3xl lg:max-w-none 2xl:max-w-[1600px] w-full mx-auto">
            <Card className="text-center py-12 text-mu text-sm">No encontramos ese movimiento. Vuelve a Récords para elegir otro.</Card>
          </div>
          {modals}
        </>
      )
    }
    const tabs: DetailTab[] = current.metrics.map(m => ({
      key: m, label: METRIC_LABEL[m] ?? m, icon: METRIC_ICON[m] ?? 'chart', unit: unitOf(m, unit),
      points: current.byMetric[m].map(p => ({ date: toDateInput(p.recorded_at), value: shown(p.value_lb ?? 0, m, unit) })),
      mode: 'line', tone: 'text-ac', value: m === 'time' ? 'time' : 'num',
      stats: m === 'time' ? 'record-low' : 'record-high',
      legend: `${METRIC_LABEL[m] ?? m} (${unitOf(m, unit)})`,
    }))
    const weights = current.metrics.some(isWeight)
    const history = Object.entries(current.byMetric).flatMap(([m, rows]) => rows.map(r => ({ ...r, m })))
      .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime())
    const bestOf = (m: string) => current.byMetric[m].reduce((acc, r) => (better(m, r.value_lb, acc.value_lb) ? r : acc))
    return (
      <>
        <Topbar title={current.name} profile={profile} backHref="/prs"
          actions={<button type="button" onClick={newRecord} aria-label="Nuevo registro"
            className="inline-flex items-center gap-1.5 h-10 px-3 sm:px-4 rounded-full bg-t text-bg text-sm font-semibold active:scale-95 transition">
            <Plus size={16} weight="bold" aria-hidden /><span className="hidden sm:inline">Nuevo registro</span></button>} />
        <div className="p-4 lg:p-6 lg:px-8 xl:px-10 flex flex-col gap-4 max-w-3xl lg:max-w-5xl 2xl:max-w-[1600px] w-full mx-auto">
          <MetricDetail tabs={tabs} today={today} defaultRange="all"
            info={weights
              ? { title: '¿Qué es un RM estimado?', body: 'Tu RM (repetición máxima) es el peso más alto que levantas una sola vez con buena técnica. El 3RM es el máximo para tres repeticiones. Si aún no lo probaste, la calculadora estima tu 1RM desde series más livianas con la fórmula de Epley, y la línea sube a medida que registras marcas nuevas.' }
              : { title: '¿Cómo se mide este récord?', body: 'Cada punto es una marca que registraste. En tiempo, un número más bajo es mejor; en repeticiones o calorías, uno más alto. La diferencia compara tu primera y tu última marca del rango elegido.' }}>
            <SectionHeader title="Historial" />
            <ListGroup>
              {history.slice(0, 30).map(r => {
                const best = bestOf(r.m).id === r.id
                return (
                  <div key={r.id} className="flex items-center gap-3 px-4 min-h-[60px]">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[19px] tabular-nums">{valueText(r.value_lb ?? 0, r.m, unit)}</span>
                        <span className="text-[13px] text-mu">{unitOf(r.m, unit)}</span>
                        {current.metrics.length > 1 && <span className="text-[13px] text-mu">· {METRIC_LABEL[r.m] ?? r.m}</span>}
                        {best && <span className="ml-1 px-2 py-0.5 rounded-full bg-ac/15 text-ac text-[11px] font-medium">Récord</span>}
                      </div>
                      <div className="text-[13px] text-mu">{formatDateOnly(toDateInput(r.recorded_at), { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                    </div>
                    <button type="button" onClick={() => handleEdit(r)} aria-label="Editar registro"
                      className="size-10 rounded-full bg-p2 grid place-items-center text-t hover:bg-p3 flex-shrink-0"><Pencil size={16} aria-hidden /></button>
                    <button type="button" onClick={() => setConfirmId(r.id)} disabled={deletingId === r.id} aria-label="Eliminar registro"
                      className="size-10 rounded-full bg-p2 grid place-items-center text-rd hover:bg-rd/10 disabled:opacity-50 flex-shrink-0"><Trash2 size={16} aria-hidden /></button>
                  </div>
                )
              })}
            </ListGroup>
          </MetricDetail>
        </div>
        {modals}
      </>
    )
  }

  /* ── Grid of movements ── */
  return (
    <>
      <Topbar title="Récords" profile={profile}
        actions={
          <button type="button" onClick={newRecord} aria-label="Nuevo registro"
            className="inline-flex items-center gap-1.5 h-10 px-3 sm:px-4 rounded-full bg-t text-bg text-sm font-semibold active:scale-95 transition">
            <Plus size={16} weight="bold" aria-hidden />
            <span className="hidden sm:inline">Nuevo registro</span>
          </button>
        }
      />

      <div className="p-4 lg:p-6 lg:px-8 xl:px-10 flex flex-col gap-4 max-w-3xl lg:max-w-none 2xl:max-w-[1600px] w-full mx-auto">
        {lifts.length > 0 && (
          <div className="hidden lg:grid grid-cols-3 gap-1 rounded-2xl overflow-hidden">
            {([['Movimientos', lifts.length], ['Registros', prs.length], ['Con récord de peso', lifts.filter(l => l.metrics.some(isWeight)).length]] as const).map(([label, n]) => (
              <div key={label} className="bg-p px-6 py-5"><div className="text-[36px] leading-none tabular-nums">{n}</div><div className="text-sm text-mu mt-1.5">{label}</div></div>
            ))}
          </div>
        )}
        <div role="tablist" aria-label="Categoría" className="flex gap-2 overflow-x-auto [scrollbar-width:none] -mx-4 px-4 lg:mx-0 lg:px-0">
          {CATEGORIES.map(c => (
            <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
              className={cn('h-10 px-4 rounded-full text-sm font-medium whitespace-nowrap flex-shrink-0 transition-colors',
                cat === c ? 'bg-t text-bg' : 'bg-p text-t/80 hover:text-t')}>
              {CAT_LABELS[c]}
            </button>
          ))}
        </div>

        <SectionHeader title="Estadísticas" />
        {visible.length === 0 ? (
          <Card className="text-center py-12">
            <div className="text-mu text-sm">{lifts.length === 0 ? 'Aún no tienes registros.' : 'No hay registros en esta categoría.'}</div>
            <button type="button" onClick={newRecord}
              className="mt-4 inline-flex items-center gap-2 h-12 px-6 rounded-full bg-t text-bg text-sm font-semibold active:scale-95 transition">
              <Plus size={16} weight="bold" aria-hidden /> Agregar primer RM
            </button>
          </Card>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 lg:gap-4">
            {visible.map(l => {
              const m = l.metrics[0]
              const rows = l.byMetric[m]
              const best = rows.reduce((acc, r) => (better(m, r.value_lb, acc.value_lb) ? r : acc))
              const hist = rows.slice(-12).map(r => shown(r.value_lb ?? 0, m, unit))
              return (
                <InsightCard key={l.id} href={`/prs?m=${l.id}`} title={l.name} period={METRIC_LABEL[m] ?? m}
                  chart={<Sparkline values={hist.length > 1 ? hist : [...hist, ...hist]} tone="text-ac" />}
                  value={valueText(best.value_lb ?? 0, m, unit)} unit={unitOf(m, unit)} />
              )
            })}
          </div>
        )}
      </div>
      {modals}
    </>
  )
}
