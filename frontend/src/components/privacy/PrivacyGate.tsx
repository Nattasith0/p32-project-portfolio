'use client'

import { useEffect, useRef, useState } from 'react'
import { acknowledgeNotice, getMyPrivacy, getPrivacyNotice, PrivacyError, privacyErrorMessage, type PrivacyNotice } from '../../api/privacyApi'
import LogoutButton from '../auth/LogoutButton'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import PrivacyDialog, { ConsentCheckbox, NoticeSections } from './PrivacyDialog'
import dialogStyles from './Privacy.module.css'

// ขึ้นหลังเข้าสู่ระบบจนกว่าบัญชีจะรับทราบประกาศฉบับปัจจุบัน เป็นการรับทราบ ไม่ใช่การยินยอม
export default function PrivacyGate({ onSettled, onLogout }: { onSettled: () => void; onLogout: () => void }) {
  const [notice, setNotice] = useState<PrivacyNotice | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function check() {
      try {
        const mine = await getMyPrivacy(controller.signal)
        if (controller.signal.aborted) return
        if (mine.acknowledgedAt) { setNotice(null); onSettled(); return }
        const latest = await getPrivacyNotice(controller.signal)
        if (!controller.signal.aborted) setNotice(latest)
      } catch {
        // อ่านสถานะไม่ได้: ไม่ล็อกทั้งระบบ ป๊อปอัปจะขึ้นในการโหลดครั้งถัดไป
        if (!controller.signal.aborted) onSettled()
      }
    }
    void check()
    return () => controller.abort()
  }, [attempt, onSettled])

  useEffect(() => () => pending.current?.abort(), [])

  async function confirm() {
    if (!notice || !agreed || busy) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      await acknowledgeNotice(notice.version, controller.signal)
      if (controller.signal.aborted) return
      setNotice(null)
      onSettled()
      requestAnimationFrame(() => document.getElementById('workspace-main')?.focus({ preventScroll: true }))
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(privacyErrorMessage(failure))
      if (failure instanceof PrivacyError && failure.status === 409) {
        setAgreed(false)
        setAttempt((value) => value + 1)
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  if (!notice) return null
  return (
    <PrivacyDialog title={notice.content.title} note={`${notice.content.label} · อ่านก่อนเริ่มใช้งาน`} footer={(
      <>
        <ConsentCheckbox text={notice.content.acknowledge} checked={agreed} disabled={busy} onChange={setAgreed} />
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <SessionExpiredLink message={error} />
        <div className={dialogStyles.actions}>
          <LogoutButton onSuccess={onLogout} />
          <button type="button" className={styles.primaryButton} disabled={!agreed || busy} onClick={() => void confirm()}>
            {busy ? 'กำลังบันทึก…' : 'ยืนยัน'}
          </button>
        </div>
      </>
    )}>
      <NoticeSections notice={notice} />
    </PrivacyDialog>
  )
}
