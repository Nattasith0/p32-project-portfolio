'use client'

import { useEffect, useState } from 'react'
import { getPrivacyNotice, privacyErrorMessage, type PrivacyNotice } from '../../api/privacyApi'
import styles from '../reports/ReportWorkspace.module.css'
import PrivacyDialog, { NoticeSections } from './PrivacyDialog'
import dialogStyles from './Privacy.module.css'

function Reader({ onClose }: { onClose: () => void }) {
  const [notice, setNotice] = useState<PrivacyNotice | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    getPrivacyNotice(controller.signal).then(
      (latest) => { if (!controller.signal.aborted) setNotice(latest) },
      (failure) => { if (!controller.signal.aborted) setError(privacyErrorMessage(failure)) },
    )
    return () => controller.abort()
  }, [])

  return (
    <PrivacyDialog title={notice?.content.title ?? 'ประกาศความเป็นส่วนตัว'} note={notice?.content.label} onClose={onClose}
      footer={<form method="dialog" className={dialogStyles.actions}><button type="submit" className={styles.secondaryButton}>ปิด</button></form>}>
      {notice ? <NoticeSections notice={notice} />
        : error ? <p role="alert">{error}</p>
          : <p role="status">กำลังโหลดประกาศ…</p>}
    </PrivacyDialog>
  )
}

export default function PrivacyNoticeLink({ label = 'ประกาศความเป็นส่วนตัว' }: { label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={dialogStyles.link} aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</button>
      {open && <Reader onClose={() => setOpen(false)} />}
    </>
  )
}
