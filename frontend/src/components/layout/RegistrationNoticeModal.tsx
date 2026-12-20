import { useEffect, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { Modal, Button } from '@/components/ui'
import { useAuthStore } from '@/store/authStore'

/**
 * One-time notice for CUR staff: the 2026 undergraduate registration numbers
 * now start at 1CUR26AK014316. Shown once per browser session (sessionStorage),
 * so it appears when the system is opened and not on every page change.
 */
const SESSION_KEY = 'cur-reg-notice-2026-ug-014316-seen'
const NON_STAFF_ROLES = ['student', 'applicant']

export default function RegistrationNoticeModal() {
  const user = useAuthStore((s) => s.user)
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem(SESSION_KEY) !== '1'
    } catch {
      return true
    }
  })

  const role = (user?.role_name ?? user?.role ?? '').toLowerCase()
  const isStaff = !!user && !user.is_applicant && !NON_STAFF_ROLES.includes(role)

  // Clicking Home (the "/" route) shows the notice again. Each navigation gets
  // a new location key, so this also fires when Home is clicked on the page
  // already open. The first key (initial load) is skipped: the open state
  // above already handles that.
  const { pathname, key } = useLocation()
  const firstKey = useRef(key)
  useEffect(() => {
    if (key === firstKey.current) return
    if (pathname === '/' && isStaff) setOpen(true)
  }, [key, pathname, isStaff])

  if (!isStaff || !open) return null

  const close = () => {
    try {
      sessionStorage.setItem(SESSION_KEY, '1')
    } catch {
      /* storage unavailable: the notice simply shows again next time */
    }
    setOpen(false)
  }

  return (
    <Modal
      open={open}
      onClose={close}
      size="md"
      static
      title="Notifications"
      footer={
        <div className="flex justify-end">
          <Button variant="secondary" onClick={close}>Close</Button>
        </div>
      }
    >
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
          New
        </span>
      </div>
      <div className="rounded-xl border border-red-500 bg-red-50/60 p-5 dark:bg-red-950/30">
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <h3 className="text-base font-bold uppercase tracking-wide">Important Notice</h3>
        </div>

        <p className="mt-4 text-ink-800 dark:text-ink-100">
          Please be informed that the 2026 Undergraduate Admissions registration numbers will now
          start from:
        </p>
        <p className="mt-2 text-xl font-bold text-red-600 dark:text-red-400">1CUR26AK014316</p>

        <p className="mt-3 text-sm text-ink-700 dark:text-ink-200">
          <span className="font-semibold">Reserved:</span> 250 registration numbers are reserved.
        </p>

        <p className="mt-3 text-ink-800 dark:text-ink-100">
          <span className="font-semibold">Note:</span> Postgraduate registration numbers remain
          unchanged.
        </p>

        <p className="mt-3 text-ink-800 dark:text-ink-100">
          All staff are requested to take note of this change and apply it accordingly.
        </p>

       
      </div>
    </Modal>
  )
}
