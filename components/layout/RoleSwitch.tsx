'use client'
// Mode switch buttons (Atleta / Coach / Administrador). They are always shown; people the box
// admin has not enabled see them greyed out and inert.
import { ArrowLeftRight } from '@/components/ui/icons'
import { cn } from '@/lib/utils/cn'
import { useShell, MODE_LABEL, type ViewMode } from '@/lib/hooks/useShell'
import { useModeSwitch } from '@/lib/hooks/useModeSwitch'

const ALL_MODES: ViewMode[] = ['athlete', 'coach', 'admin']
const DESC: Record<ViewMode, string> = {
  admin: 'Personas, planes, horarios y coaches',
  coach: 'Publicar WODs y ver tu box',
  athlete: 'Tus RMs, WOD y timer personal',
}
const NAME: Record<ViewMode, string> = { admin: 'administrador', coach: 'coach', athlete: 'atleta' }

export function RoleSwitch({ variant = 'sheet', onDone }: { variant?: 'sheet' | 'sidebar'; onDone?: () => void }) {
  const { viewMode, modes } = useShell()
  const { go } = useModeSwitch()
  const targets = ALL_MODES.filter(m => m !== viewMode)

  return (
    <>
      {targets.map(m => {
        const enabled = modes.includes(m)
        const click = () => { if (!enabled) return; go(m); onDone?.() }
        if (variant === 'sidebar') {
          return (
            <button key={m} type="button" onClick={click} disabled={!enabled} aria-disabled={!enabled}
              className={cn('flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-p2 text-left transition-colors',
                enabled ? 'text-mu hover:bg-p3 hover:text-t' : 'grayscale opacity-50 cursor-not-allowed pointer-events-none text-mu')}>
              <ArrowLeftRight size={13} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate">Modo {NAME[m]}</span>
                {!enabled && <span className="block text-[10px] font-normal leading-snug whitespace-normal">Lo habilita el administrador de tu box</span>}
              </span>
            </button>
          )
        }
        return (
          <button key={m} type="button" onClick={click} disabled={!enabled} aria-disabled={!enabled}
            className={cn('flex items-center gap-3.5 p-3 rounded-2xl bg-p2 transition-colors text-left',
              enabled ? 'hover:bg-p3' : 'grayscale opacity-50 cursor-not-allowed pointer-events-none')}>
            <span className="size-10 rounded-xl grid place-items-center flex-shrink-0 bg-bl/15 text-bl">
              <ArrowLeftRight size={20} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-sm">Modo {NAME[m]}</span>
              <span className="block text-mu text-xs leading-snug">{enabled ? DESC[m] : 'Lo habilita el administrador de tu box'}</span>
            </span>
          </button>
        )
      })}
    </>
  )
}

export { MODE_LABEL }
