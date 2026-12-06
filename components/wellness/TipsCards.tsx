'use client'
import Link from 'next/link'
import { Lightbulb } from '@/components/ui/icons'
import { Card } from '@/components/ui/Card'
import type { Tip } from '@/lib/utils/tips'

/** The "Consejos" home widget: up to two tips, each with one action. */
export function TipsCards({ tips }: { tips: Tip[] }) {
  if (tips.length === 0) {
    return (
      <Card padding={false} className="p-4 flex items-center gap-3">
        <span className="size-10 rounded-2xl bg-p2 grid place-items-center text-mu flex-shrink-0"><Lightbulb size={20} weight="duotone" aria-hidden /></span>
        <span className="min-w-0">
          <span className="block font-semibold">Consejos</span>
          <span className="block text-mu text-sm">Hoy no hay nada que corregir. Sigue así.</span>
        </span>
      </Card>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {tips.map(t => (
        <Card key={t.id} padding={false} className="p-4">
          <div className="flex items-start gap-3">
            <span className="size-10 rounded-2xl bg-ac/15 text-ac grid place-items-center flex-shrink-0"><Lightbulb size={20} weight="duotone" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold leading-tight text-balance">{t.title}</h3>
              <p className="text-mu text-sm mt-1 text-pretty">{t.text}</p>
              <Link href={t.href} className="mt-3 inline-flex items-center h-10 px-4 rounded-full bg-ac text-onac text-sm font-bold active:scale-[0.96] transition-transform">{t.cta}</Link>
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}
