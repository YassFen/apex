import { readNoticePrefs } from '@/components/layout/NotificationBell'

/** System notification through the service worker, when the person allowed it (Settings → Avisos). */
export async function systemNotice(id: string, title: string, body: string, href = '/classes') {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !readNoticePrefs().system) return
    const opts = { body, tag: id, icon: '/icons/icon-192.png', data: { href } }
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(title, opts)
    else new Notification(title, opts)
    // The bell pushes new notices too: mark this one so it doesn't show twice.
    const key = 'apex.noticesPushed'
    const list: string[] = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!list.includes(id)) localStorage.setItem(key, JSON.stringify([...list, id].slice(-200)))
  } catch { /* notifications are a nice-to-have */ }
}
