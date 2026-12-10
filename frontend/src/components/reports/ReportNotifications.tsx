'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import {
  listReportNotifications, markReportNotificationRead,
  type ReportNotification, type ReportNotificationKind, type ReportNotifications as NotificationPage,
} from '../../api/reportNotificationsApi'
import AppIcon from '../ui/AppIcon'
import buttons from './ReportWorkspace.module.css'
import styles from './ReportNotifications.module.css'
import { notificationHref } from './reportDisplay'

const time = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})
const titles: Record<ReportNotificationKind, string> = {
  submitted: 'มีรายงานส่งเข้ามาตรวจ',
  changes_requested: 'ที่ปรึกษาส่งรายงานกลับให้แก้ไข',
  advisor_approved: 'รายงานที่ที่ปรึกษารับรองแล้วพร้อมให้ตรวจ',
}

export default function ReportNotifications() {
  const dialogId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const [page, setPage] = useState<NotificationPage | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => request.current?.abort(), [])

  async function refresh(item?: ReportNotification) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      if (item) await markReportNotificationRead(item, controller.signal)
      const nextPage = await listReportNotifications(controller.signal)
      if (!controller.signal.aborted) setPage(nextPage)
    } catch {
      if (!controller.signal.aborted) setError('อัปเดตการแจ้งเตือนไม่สำเร็จ กรุณาโหลดใหม่')
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setBusy(false)
      }
    }
  }

  function reset() {
    request.current?.abort()
    request.current = null
    setPage(null)
    setBusy(false)
    setError('')
  }

  return (
    <>
      <button type="button" className={styles.trigger} aria-label="แจ้งเตือนรายงาน"
        title="แจ้งเตือนรายงาน" aria-haspopup="dialog" aria-controls={dialogId}
        onClick={() => { dialog.current?.showModal(); void refresh() }}>
        <AppIcon name="bell" />
      </button>
      <dialog ref={dialog} id={dialogId} className={styles.dialog} onClose={reset} aria-labelledby={dialogId + '-title'}>
        <header className={styles.header}>
          <h2 id={dialogId + '-title'}>แจ้งเตือนรายงาน</h2>
          <button type="button" aria-label="ปิดการแจ้งเตือน" className={styles.trigger} onClick={() => dialog.current?.close()}>
            <AppIcon name="close" />
          </button>
        </header>
        {busy && <p role="status">กำลังอัปเดตการแจ้งเตือน…</p>}
        {error && <p role="alert" className={buttons.error}>{error}</p>}
        {page && page.notifications.length === 0 && <p>ไม่มีการแจ้งเตือนที่ยังไม่ได้อ่าน</p>}
        {page && page.notifications.length > 0 && (
          <ul className={styles.items}>
            {page.notifications.map((item) => {
              return (
                <li key={JSON.stringify([item.projectId, item.roundNumber, item.versionNumber, item.kind])}>
                  <strong>{titles[item.kind]}</strong>
                  <p>{item.groupLabel} · รอบ {item.roundNumber} · รุ่น {item.versionNumber}</p>
                  <time dateTime={item.occurredAt}>{time.format(new Date(item.occurredAt))}</time>
                  <div className={styles.actions}>
                    <Link href={notificationHref(item)} onClick={() => dialog.current?.close()}>เปิดหน้ารายงาน</Link>
                    <button type="button" disabled={busy} className={buttons.secondaryButton}
                      onClick={() => void refresh(item)}>ทำเครื่องหมายว่าอ่านแล้ว</button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {page?.hasMore && <p>อ่านรายการด้านบนเพื่อดูการแจ้งเตือนที่เหลือ</p>}
        <button type="button" className={buttons.secondaryButton} disabled={busy} onClick={() => void refresh()}>โหลดล่าสุด</button>
      </dialog>
    </>
  )
}
