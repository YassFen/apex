'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import { flush, pending } from '@/lib/utils/offline-queue'
import { isDemoBrowser } from '@/lib/demo/client'

/** Uploads what was saved without signal, on load and whenever the connection returns. */
export function OfflineSync() {
  const router = useRouter()
  const { fire } = useToast()

  useEffect(() => {
    if (isDemoBrowser()) return
    const supabase = createClient()
    let alive = true
    async function run() {
      if (pending().length === 0) return
      const n = await flush(supabase)
      if (!alive || n === 0) return
      fire(`Se subieron ${n} ${n === 1 ? 'registro guardado' : 'registros guardados'} sin señal`, 'ok')
      router.refresh()
    }
    run()
    window.addEventListener('online', run)
    return () => { alive = false; window.removeEventListener('online', run) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}
