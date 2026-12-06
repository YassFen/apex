import { Flame, Trophy } from '@/components/ui/icons'
import { SectionHeader } from '@/components/ui/kit'
import { cn } from '@/lib/utils/cn'

// Expects results already ordered with rankResults().
// `bumps` null hides reactions (table not migrated yet).
export function WodLeaderboard({ results, currentUserId, bumps = null, onBump }: {
  results: any[]
  currentUserId: string
  bumps?: { result_id: string; user_id: string }[] | null
  onBump?: (resultId: string) => void
}) {
  if (results.length === 0) {
    return (
      <section className="flex flex-col gap-3">
        <SectionHeader title="Leaderboard" />
        <div className="rounded-2xl bg-p text-center py-8 px-5 flex flex-col items-center gap-2">
          <Trophy size={22} className="text-fa" aria-hidden />
          <p className="text-mu text-sm max-w-xs text-pretty">
            Nadie ha registrado todavía. Sé el primero en el leaderboard de hoy.
          </p>
        </div>
      </section>
    )
  }

  const myIndex = results.findIndex(r => r.user_id === currentUserId)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <SectionHeader title="Leaderboard" />
        <span className="text-sm text-mu tabular-nums pb-0.5">
          {results.length} {results.length === 1 ? 'atleta' : 'atletas'}
          {myIndex >= 0 && <> · vas #{myIndex + 1}</>}
        </span>
      </div>
      <ol className="rounded-2xl bg-p overflow-hidden divide-y divide-[var(--ln)]">
        {results.map((r, i) => {
          const isMe = r.user_id === currentUserId
          const name = r.profiles?.full_name ?? 'Atleta'
          const initials = name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()
          const count = bumps?.filter(b => b.result_id === r.id).length ?? 0
          const bumped = !!bumps?.some(b => b.result_id === r.id && b.user_id === currentUserId)
          return (
            <li key={r.id ?? r.user_id}
              className={cn('flex items-center gap-3 px-4 min-h-[64px]', isMe && 'bg-p2')}
              aria-current={isMe ? 'true' : undefined}
            >
              <span className="w-5 flex-shrink-0 text-[15px] tabular-nums text-mu text-center">{i + 1}</span>
              {r.profiles?.avatar_url ? (
                <img src={r.profiles.avatar_url} alt="" width={36} height={36}
                  className="size-9 rounded-full object-cover flex-shrink-0 outline outline-1 -outline-offset-1 outline-t/10" />
              ) : (
                <span className="size-9 rounded-full bg-p3 grid place-items-center text-xs text-mu flex-shrink-0">{initials}</span>
              )}
              <span className="flex-1 min-w-0">
                <span className="block truncate text-[16px]">{name}{isMe && <span className="text-mu"> (tú)</span>}</span>
              </span>
              <span className="flex items-center gap-2 flex-shrink-0">
                <span className="text-[17px] tabular-nums">{r.result_value}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-p2 text-[11px] uppercase text-mu">{r.rx_level}</span>
              </span>
              {bumps && onBump && (
                isMe ? (
                  count > 0 && (
                    <span className="flex items-center gap-1 text-or text-xs tabular-nums px-1" aria-label={`${count} te dieron fuego`}>
                      <Flame size={15} fill="currentColor" aria-hidden />{count}
                    </span>
                  )
                ) : (
                  <button type="button" onClick={() => onBump(r.id)} aria-pressed={bumped}
                    aria-label={bumped ? `Quitar fuego a ${name}` : `Dar fuego a ${name}`}
                    className={cn(
                      'h-9 min-w-[44px] px-2 rounded-full flex items-center justify-center gap-1 text-xs tabular-nums transition-[background-color,color,transform] active:scale-90',
                      bumped ? 'bg-or/20 text-or' : 'bg-p2 text-mu hover:text-t',
                    )}>
                    <Flame size={15} fill={bumped ? 'currentColor' : 'none'} aria-hidden className={bumped ? 'animate-pop' : ''} />
                    {count > 0 && count}
                  </button>
                )
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
