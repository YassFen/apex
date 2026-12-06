// Small queue of writes made without signal. Lives in localStorage and is replayed
// by <OfflineSync /> when the connection comes back.
const KEY = 'apex.offlineQueue'
const MAX_ITEMS = 50

export interface QueueItem {
  id: string
  table: string
  op: 'insert' | 'upsert'
  values: Record<string, unknown>
  onConflict?: string
  at: number
}

function read(): QueueItem[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch { return [] }
}

function write(list: QueueItem[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX_ITEMS))) } catch { /* storage full or blocked */ }
}

export function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

/** True for "no connection" failures (as opposed to a rejected write). */
export function isNetworkError(err: unknown): boolean {
  if (isOffline()) return true
  const e = err as { name?: string; message?: string } | null | undefined
  if (!e) return false
  return (e.name === 'TypeError' && /failed to fetch|network|load failed/i.test(e.message ?? ''))
    || /failed to fetch|networkerror|load failed|network request failed/i.test(e.message ?? '')
}

export function enqueue(item: Omit<QueueItem, 'id' | 'at'>): void {
  const list = read()
  list.push({ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now() })
  write(list)
}

export function pending(): QueueItem[] {
  return read()
}

let flushing = false

/** Replays the queue in order. Returns how many items reached the server. */
export async function flush(supabase: any): Promise<number> {
  if (flushing || isOffline()) return 0
  flushing = true
  let uploaded = 0
  try {
    const list = read()
    const keep: QueueItem[] = []
    let stopped = false
    for (const item of list) {
      if (stopped) { keep.push(item); continue }
      try {
        const q = supabase.from(item.table)
        const { error } = item.op === 'upsert'
          ? await q.upsert(item.values, item.onConflict ? { onConflict: item.onConflict } : undefined)
          : await q.insert(item.values)
        if (!error) { uploaded++; continue }
        if (isNetworkError(error)) { keep.push(item); stopped = true; continue }
        // Rejected for another reason (missing table, policy…): drop it, retrying won't help.
      } catch (err) {
        if (isNetworkError(err)) { keep.push(item); stopped = true; continue }
      }
    }
    write(keep)
  } finally {
    flushing = false
  }
  return uploaded
}
