'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Reorder, motion } from 'motion/react'
import {
  LayoutGrid, Flame, Timer, TrendingUp, Activity, Users, ArrowLeftRight, MoreHorizontal,
  Trophy, Calculator, BarChart3, Gear, History, ChevronRight, CalendarDays, Medal, BookOpenText, Flag,
  SlidersHorizontal, ArrowCounterClockwise, CalendarCheck, Megaphone, Ticket, ChalkboardTeacher, ChartPieSlice, ShieldCheck, Lifebuoy, RectangleDashed, ShieldStar, Books,
} from '@/components/ui/icons'
import { cn } from '@/lib/utils/cn'
import { SPRING } from '@/components/ui/motion'
import { useShell, MODE_LABEL, type ViewMode } from '@/lib/hooks/useShell'
import { useModeSwitch } from '@/lib/hooks/useModeSwitch'
import { Modal } from '@/components/ui/Modal'
import { MorphIcon } from '@/components/ui/MorphIcon'
import { playSound } from '@/lib/utils/sound'
import type { Profile } from '@/lib/types/database'

type Item = { href: string; label: string; short: string; icon: typeof Flame; desc: string }

// Every destination a person can pin to the tab bar. `short` is the 1-word tab label.
const ATHLETE_ITEMS: Item[] = [
  { href: '/dashboard',    label: 'Inicio',            short: 'Inicio',    icon: LayoutGrid,  desc: 'Tu estado y tus widgets' },
  { href: '/wod',          label: 'WOD del día',       short: 'WOD',       icon: Flame,       desc: 'El WOD de tu box y el ranking' },
  { href: '/calendar',     label: 'Calendario',        short: 'Agenda',    icon: CalendarDays, desc: 'WODs programados y competencias' },
  { href: '/classes',      label: 'Clases',            short: 'Clases',    icon: CalendarCheck, desc: 'Reserva tu clase y mira tu plan' },
  { href: '/announcements', label: 'Comunicados',      short: 'Avisos',    icon: Megaphone,   desc: 'Comunicados de tu box' },
  { href: '/league',       label: 'Liga',              short: 'Liga',      icon: ShieldStar,  desc: 'Tu liga, racha, duplas y retos' },
  { href: '/prs',          label: 'Récords',           short: 'Récords',       icon: TrendingUp,  desc: 'Tus RMs y su evolución' },
  { href: '/timer',        label: 'Timer',             short: 'Timer',     icon: Timer,       desc: 'For Time, AMRAP, EMOM, Tabata' },
  { href: '/calc',         label: 'Calculadora RM',    short: 'Calcular',  icon: Calculator,  desc: 'Porcentajes y discos' },
  { href: '/challenges',   label: 'Retos',             short: 'Retos',     icon: Flag,        desc: 'Desafíos con tu box' },
  { href: '/competitions', label: 'Competencias',      short: 'Torneos',   icon: Medal,       desc: 'Resultados y tu progreso' },
  { href: '/movements',    label: 'Ejercicios',        short: 'Ejercicios', icon: BookOpenText, desc: 'Cómo se hace cada uno' },
  { href: '/wod/history',  label: 'Historial de WODs', short: 'Historial', icon: History,     desc: 'Tus resultados día a día' },
  { href: '/benchmarks',   label: 'Benchmarks',        short: 'Bench',     icon: Trophy,      desc: 'Fran, Grace, Murph…' },
  { href: '/support',      label: 'Ayuda',             short: 'Ayuda',     icon: Lifebuoy,    desc: 'Reporta un problema o escríbenos' },
  { href: '/settings',     label: 'Configuración',     short: 'Ajustes',   icon: Gear,        desc: 'Perfil, box, avisos y apariencia' },
]
const COACH_ITEMS: Item[] = [
  { href: '/dashboard',         label: 'Inicio',              short: 'Inicio',    icon: LayoutGrid,   desc: 'Clases, actividad y tu box' },
  { href: '/coach/publish-wod', label: 'Publicar WOD',        short: 'WOD',       icon: Flame,        desc: 'El WOD del día para todas las clases' },
  { href: '/coach/library',     label: 'Biblioteca de WODs',  short: 'Biblioteca', icon: Books,       desc: 'Todos los WODs enviados, para reutilizar' },
  { href: '/coach/competitions', label: 'Competencias del box', short: 'Torneos', icon: Medal,       desc: 'Eventos del box y ranking de cada atleta' },
  { href: '/calendar',          label: 'Calendario',          short: 'Agenda',    icon: CalendarDays, desc: 'WODs programados y eventos' },
  { href: '/classes',           label: 'Mis clases',          short: 'Clases',    icon: CalendarCheck, desc: 'Tus horarios, lista y asistencia' },
  { href: '/announcements',     label: 'Comunicados',         short: 'Avisos',    icon: Megaphone,    desc: 'Comunicados y avisos a atletas' },
  { href: '/coach/athletes',    label: 'Atletas',             short: 'Atletas',   icon: Users,        desc: 'Tu roster e inactivos' },
  { href: '/coach/wod-live',    label: 'En vivo',             short: 'En vivo',   icon: Activity,     desc: 'Quién ya registró el WOD' },
  { href: '/analytics',         label: 'Estadísticas',        short: 'Datos',     icon: BarChart3,    desc: 'Progreso del box' },
  { href: '/challenges',        label: 'Retos',               short: 'Retos',     icon: Flag,         desc: 'Desafíos del box' },
  { href: '/movements',         label: 'Ejercicios',          short: 'Ejercicios', icon: BookOpenText, desc: 'Crea los de tu box' },
  { href: '/timer',             label: 'Timer',               short: 'Timer',     icon: Timer,        desc: 'For Time, AMRAP, EMOM, Tabata' },
  { href: '/calc',              label: 'Calculadora RM',      short: 'Calcular',  icon: Calculator,   desc: 'Porcentajes y discos' },
  { href: '/support',           label: 'Ayuda',               short: 'Ayuda',     icon: Lifebuoy,     desc: 'Reporta un problema o escríbenos' },
  { href: '/settings',          label: 'Configuración',       short: 'Ajustes',   icon: Gear,         desc: 'Perfil, box, avisos y apariencia' },
]
const ADMIN_ITEMS: Item[] = [
  { href: '/manage',          label: 'Resumen',       short: 'Resumen',   icon: ChartPieSlice,     desc: 'Números y alertas del box' },
  { href: '/manage/members',  label: 'Personas',      short: 'Personas',  icon: Users,             desc: 'Fichas, planes y asistencia' },
  { href: '/manage/schedule', label: 'Horarios',      short: 'Horarios',  icon: CalendarDays,      desc: 'Grilla de clases y cupos' },
  { href: '/manage/coaches',  label: 'Coaches',       short: 'Coaches',   icon: ChalkboardTeacher, desc: 'Horas, clases y reemplazos' },
  { href: '/manage/plans',    label: 'Planes',        short: 'Planes',    icon: Ticket,            desc: 'Crea y edita los planes' },
  { href: '/announcements',   label: 'Comunicados',   short: 'Avisos',    icon: Megaphone,         desc: 'Avisa a coaches y atletas' },
  { href: '/manage/banners',  label: 'Banners',       short: 'Banners',   icon: RectangleDashed,   desc: 'Tarjetas destacadas del inicio' },
  { href: '/coach/library',   label: 'Biblioteca de WODs', short: 'Biblioteca', icon: Books,      desc: 'Todos los WODs enviados' },
  { href: '/coach/competitions', label: 'Competencias', short: 'Torneos',  icon: Medal,             desc: 'Eventos del box y su ranking' },
  { href: '/support',         label: 'Ayuda',         short: 'Ayuda',     icon: Lifebuoy,          desc: 'Reporta un problema o escríbenos' },
  { href: '/settings',        label: 'Configuración', short: 'Ajustes',   icon: Gear,              desc: 'Perfil, box, avisos y apariencia' },
]
const DEFAULT_TABS: Record<ViewMode, string[]> = {
  admin: ['/manage', '/manage/members', '/manage/schedule'],
  athlete: ['/dashboard', '/wod', '/league'],
  coach: ['/dashboard', '/coach/publish-wod', '/coach/athletes'],
}
const tabsKey = (m: ViewMode) => `apex.tabs.${m}`

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== '/dashboard' && href !== '/manage' && pathname.startsWith(href + '/'))
}

export function MobileNav({ profile }: { profile: Profile }) {
  const pathname = usePathname()
  const { viewMode, canSwitchMode, modes, isPlatformAdmin, boxes, activeBoxId, setActiveBoxId } = useShell()
  const { go } = useModeSwitch()
  const [moreOpen, setMoreOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const coach = viewMode === 'coach'
  const items = viewMode === 'admin' ? ADMIN_ITEMS : coach ? COACH_ITEMS : ATHLETE_ITEMS
  const [pinned, setPinned] = useState<string[]>(DEFAULT_TABS[viewMode])

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(tabsKey(viewMode)) ?? 'null')
      // Three pinned tabs around the "+" (older saves had four: keep the first three).
      const ok = Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((h: string) => items.some(i => i.href === h))
      setPinned(ok ? v.slice(0, 3) : DEFAULT_TABS[viewMode])
    } catch { setPinned(DEFAULT_TABS[viewMode]) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode])
  function savePinned(next: string[]) {
    setPinned(next)
    try { localStorage.setItem(tabsKey(viewMode), JSON.stringify(next)) } catch {}
  }

  // Close the sheet after navigating from it.
  useEffect(() => { setMoreOpen(false); setQuickOpen(false) }, [pathname])

  const tabs = pinned.map(h => items.find(i => i.href === h)).filter((i): i is Item => !!i)
  const more = items.filter(i => !pinned.includes(i.href))
  const moreActive = !tabs.some(t => isActive(pathname, t.href)) && more.some(m => isActive(pathname, m.href))

  return (
    <>
      {/* Solid bar (MacroFactor style): two tabs, the big white "+" in the middle, one tab and Más. */}
      <nav aria-label="Navegación principal"
        className="mf-bar fixed z-40 lg:hidden inset-x-0 bottom-0 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-[520px] h-[60px] flex items-stretch">
          {tabs.slice(0, 2).map(item => <TabLink key={item.href} item={item} active={isActive(pathname, item.href)} />)}
          <div className="flex-1 min-w-0 grid place-items-center">
            <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={() => { playSound('tap'); setQuickOpen(true) }}
              aria-haspopup="dialog" aria-expanded={quickOpen} aria-label="Registrar algo" data-track="nav-plus"
              className="size-[48px] rounded-full bg-t text-bg grid place-items-center shadow-e1">
              <MorphIcon icon={quickOpen ? 'cross' : 'plus'} size={22} strokeWidth={2.2} />
            </motion.button>
          </div>
          {tabs.slice(2, 3).map(item => <TabLink key={item.href} item={item} active={isActive(pathname, item.href)} />)}
          <button type="button" onClick={() => { playSound('tap'); setMoreOpen(true) }} aria-haspopup="dialog" aria-expanded={moreOpen} aria-label="Más"
            className={cn('flex-1 min-w-0 flex flex-col items-center justify-center gap-1 transition-colors', moreActive || moreOpen ? 'text-t' : 'text-mu')}>
            <MorphIcon icon={moreOpen ? 'cross' : 'more'} size={22} strokeWidth={moreOpen ? 1.6 : 2.4} />
            <span className={cn('text-[11px] leading-none', moreActive || moreOpen ? 'font-bold' : 'font-medium')}>Más</span>
          </button>
        </div>
      </nav>

      <QuickSheet open={quickOpen} onClose={() => setQuickOpen(false)} mode={viewMode} />

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Más" subtitle={profile.full_name}>
        {boxes.length > 1 && (
          <div className="mb-3">
            <div className="text-xs font-semibold text-mu mb-2">Box</div>
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {boxes.map(b => (
                <button key={b.id} type="button" aria-pressed={b.id === activeBoxId} onClick={() => setActiveBoxId(b.id)}
                  className={cn('flex-shrink-0 h-10 px-4 rounded-full text-sm font-semibold', b.id === activeBoxId ? 'bg-ac text-onac' : 'bg-p2 text-mu')}>{b.name}</button>
              ))}
            </div>
          </div>
        )}
        <nav className="flex flex-col gap-1.5 stagger" aria-label="Más secciones">
          {more.map(item => {
            const Icon = item.icon
            const active = isActive(pathname, item.href)
            return (
              <Link key={item.href} href={item.href}
                className={cn('flex items-center gap-3.5 p-3 rounded-2xl transition-colors', active ? 'bg-p3' : 'bg-p2 hover:bg-p3')}>
                <span className={cn('size-10 rounded-xl grid place-items-center flex-shrink-0', active ? 'bg-ac text-onac' : 'bg-p3 text-t')}>
                  <Icon size={20} weight={active ? 'fill' : 'regular'} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-sm">{item.label}</span>
                  <span className="block text-mu text-xs leading-snug">{item.desc}</span>
                </span>
                <ChevronRight size={16} className="text-fa" aria-hidden />
              </Link>
            )
          })}

          <button type="button" onClick={() => { setMoreOpen(false); setEditing(true) }}
            className="flex items-center gap-3.5 p-3 rounded-2xl bg-p2 hover:bg-p3 transition-colors text-left">
            <span className="size-10 rounded-xl grid place-items-center flex-shrink-0 bg-ac/15 text-ac"><SlidersHorizontal size={20} aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-sm">Personalizar barra</span>
              <span className="block text-mu text-xs">Elige qué va abajo</span>
            </span>
          </button>

          {canSwitchMode && modes.filter(m => m !== viewMode).map(m => (
            <button key={m} type="button" onClick={() => { go(m); setMoreOpen(false) }}
              className="flex items-center gap-3.5 p-3 rounded-2xl bg-p2 hover:bg-p3 transition-colors text-left">
              <span className="size-10 rounded-xl grid place-items-center flex-shrink-0 bg-bl/15 text-bl">
                <ArrowLeftRight size={20} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-sm">Cambiar a modo {MODE_LABEL[m].toLowerCase()}</span>
                <span className="block text-mu text-xs">{m === 'admin' ? 'Personas, planes, horarios y coaches' : m === 'coach' ? 'Publicar WODs y ver tu box' : 'Tus RMs, WOD y timer personal'}</span>
              </span>
            </button>
          ))}

          {isPlatformAdmin && (
            <Link href="/admin" className="flex items-center gap-3.5 p-3 rounded-2xl bg-p2 hover:bg-p3 transition-colors">
              <span className="size-10 rounded-xl grid place-items-center flex-shrink-0 bg-pu/15 text-pu"><ShieldCheck size={20} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-sm">Panel de la aplicación</span>
                <span className="block text-mu text-xs">Boxes, uso y errores</span>
              </span>
            </Link>
          )}
        </nav>
      </Modal>

      <TabBarEditor open={editing} onClose={() => setEditing(false)} items={items} pinned={pinned}
        onChange={savePinned} onReset={() => savePinned(DEFAULT_TABS[viewMode])} />
    </>
  )
}

/* ── Editor: a live preview of the bar; tap a slot, then pick what goes there ── */

function TabBarEditor({ open, onClose, items, pinned, onChange, onReset }: {
  open: boolean; onClose: () => void; items: Item[]; pinned: string[]; onChange: (next: string[]) => void; onReset: () => void
}) {
  const [slot, setSlot] = useState(0)
  const byHref = new Map(items.map(i => [i.href, i]))

  function place(href: string) {
    const next = [...pinned]
    const existing = next.indexOf(href)
    if (existing >= 0) [next[existing], next[slot]] = [next[slot], next[existing]] // swap
    else next[slot] = href
    onChange(next)
    setSlot(s => (s + 1) % 3)
  }

  return (
    <Modal open={open} onClose={onClose} eyebrow="Barra de abajo" title={<>Elige tus <span className="text-ac">accesos</span></>}
      subtitle="Toca un espacio y luego lo que quieres ahí.">
      {/* Live preview of the bar: tap a slot to fill it, drag a slot to move it */}
      <div className="rounded-full bg-p2 p-1.5 flex gap-1">
        <Reorder.Group axis="x" values={pinned} onReorder={next => { onChange(next as string[]) }} className="flex flex-[3] gap-1 min-w-0">
          {pinned.map((href, k) => {
            const it = byHref.get(href)
            if (!it) return null
            const on = k === slot
            return (
              <Reorder.Item key={href} value={href} onTap={() => setSlot(k)} whileDrag={{ scale: 1.08, zIndex: 5 }}
                onDragStart={() => playSound('tick')} onDragEnd={() => playSound('tap')}
                className={cn('relative isolate flex-1 min-w-0 h-[56px] rounded-full flex flex-col items-center justify-center gap-0.5 cursor-grab active:cursor-grabbing select-none touch-none transition-colors',
                  on ? 'text-onac' : 'text-t')}>
                {on && <motion.span layoutId="slot-pill" transition={SPRING} className="absolute inset-0 -z-10 rounded-full bg-ac" />}
                <it.icon size={22} weight={on ? 'fill' : 'regular'} />
                <span className="text-[10px] font-semibold leading-none whitespace-nowrap">{it.short}</span>
              </Reorder.Item>
            )
          })}
        </Reorder.Group>
        <span className="flex-1 h-[56px] rounded-full flex flex-col items-center justify-center gap-0.5 text-mu opacity-60">
          <MoreHorizontal size={22} /><span className="text-[10px] font-semibold leading-none">Más</span>
        </span>
      </div>
      <p className="text-center text-xs text-mu mt-2">Mantén y arrastra para cambiar el orden</p>

      <div className="grid grid-cols-2 gap-2 mt-5">
        {items.map(it => {
          const at = pinned.indexOf(it.href)
          return (
            <motion.button key={it.href} type="button" onClick={() => place(it.href)} whileTap={{ scale: 0.95 }}
              className={cn('relative h-14 px-3 rounded-[18px] flex items-center gap-2.5 text-left transition-colors min-w-0',
                at >= 0 ? 'bg-ac/15 ring-1 ring-inset ring-ac/50' : 'bg-p2 hover:bg-p3')}>
              <it.icon size={22} weight="duotone" className={cn('flex-shrink-0', at >= 0 ? 'text-ac' : 'text-t')} />
              <span className="text-[13px] font-semibold whitespace-nowrap overflow-hidden">{it.label}</span>
              {at >= 0 && <span className="ml-auto flex-shrink-0 size-5 rounded-full bg-ac text-onac text-[10px] font-bold grid place-items-center">{at + 1}</span>}
            </motion.button>
          )
        })}
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-3 mt-6">
        <button type="button" onClick={onReset} aria-label="Restablecer barra"
          className="h-[52px] w-[52px] rounded-full ring-1 ring-inset ring-t/30 grid place-items-center"><ArrowCounterClockwise size={18} /></button>
        <button type="button" onClick={onClose} className="h-[52px] rounded-full bg-t text-bg font-semibold">Listo</button>
      </div>
    </Modal>
  )
}

function TabLink({ item, active }: { item: Item; active: boolean }) {
  const Icon = item.icon
  return (
    <Link href={item.href} aria-current={active ? 'page' : undefined} onClick={() => { if (!active) playSound('tap') }}
      className={cn('flex-1 min-w-0 flex flex-col items-center justify-center gap-1 transition-colors', active ? 'text-t' : 'text-mu')}>
      <Icon size={23} weight={active ? 'fill' : 'regular'} aria-hidden />
      <span className={cn('text-[11px] leading-none whitespace-nowrap', active ? 'font-bold' : 'font-medium')}>{item.short}</span>
    </Link>
  )
}

/* ── "+" sheet: the things people log or start most, per mode (MacroFactor "Shortcuts") ── */

type Quick = { href: string; label: string; icon: typeof Flame }
const QUICK: Record<ViewMode, { grid: Quick[]; list: (Quick & { desc: string })[] }> = {
  athlete: {
    grid: [
      { href: '/wod', label: 'Resultado', icon: Flame },
      { href: '/prs', label: 'Récord', icon: TrendingUp },
      { href: '/classes', label: 'Reservar', icon: CalendarCheck },
      { href: '/timer', label: 'Timer', icon: Timer },
    ],
    list: [
      { href: '/benchmarks', label: 'Registrar un benchmark', desc: 'Fran, Grace, Murph…', icon: Trophy },
      { href: '/challenges', label: 'Sumar a un reto', desc: 'Los desafíos de tu box', icon: Flag },
      { href: '/calc', label: 'Calcular porcentajes', desc: 'Tu 1RM, % y discos', icon: Calculator },
    ],
  },
  coach: {
    grid: [
      { href: '/coach/publish-wod', label: 'WOD', icon: Flame },
      { href: '/classes', label: 'Asistencia', icon: CalendarCheck },
      { href: '/announcements', label: 'Aviso', icon: Megaphone },
      { href: '/timer', label: 'Timer', icon: Timer },
    ],
    list: [
      { href: '/coach/library', label: 'Reutilizar un WOD', desc: 'Desde la biblioteca de WODs', icon: Books },
      { href: '/calendar/event/new', label: 'Nueva competencia', desc: 'Un evento para el box', icon: Medal },
      { href: '/coach/wod-live', label: 'Ver el WOD en vivo', desc: 'Quién ya registró', icon: Activity },
    ],
  },
  admin: {
    grid: [
      { href: '/manage/members', label: 'Persona', icon: Users },
      { href: '/manage/plans', label: 'Plan', icon: Ticket },
      { href: '/manage/schedule', label: 'Clase', icon: CalendarDays },
      { href: '/announcements', label: 'Aviso', icon: Megaphone },
    ],
    list: [
      { href: '/manage/banners', label: 'Nuevo banner', desc: 'Tarjeta destacada en el inicio', icon: RectangleDashed },
      { href: '/manage/coaches', label: 'Reemplazar a un coach', desc: 'Horas y avisos de los coaches', icon: ChalkboardTeacher },
    ],
  },
}

function QuickSheet({ open, onClose, mode }: { open: boolean; onClose: () => void; mode: ViewMode }) {
  const q = QUICK[mode]
  return (
    <Modal open={open} onClose={onClose} title="Atajos">
      <div className="grid grid-cols-4 gap-2">
        {q.grid.map(it => (
          <Link key={it.href} href={it.href} className="flex flex-col items-center gap-2 py-1">
            <span className="size-14 rounded-full bg-p2 grid place-items-center text-t"><it.icon size={24} weight="fill" aria-hidden /></span>
            <span className="text-xs font-medium text-center leading-tight">{it.label}</span>
          </Link>
        ))}
      </div>
      <nav aria-label="Más atajos" className="mt-5 flex flex-col">
        {q.list.map((it, i) => (
          <Link key={it.href} href={it.href} className={cn('flex items-center gap-4 py-3.5', i > 0 && 'border-t border-[var(--ln)]')}>
            <it.icon size={22} className="text-t flex-shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{it.label}</span>
              <span className="block text-xs text-mu">{it.desc}</span>
            </span>
            <ChevronRight size={16} className="text-fa" aria-hidden />
          </Link>
        ))}
      </nav>
    </Modal>
  )
}
