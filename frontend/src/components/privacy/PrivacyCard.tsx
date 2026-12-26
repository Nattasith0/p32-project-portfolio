'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { PrivacyError, privacyErrorMessage, setConsent, type PrivacyPurpose } from '../../api/privacyApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import PrivacyDialog, { ConsentCheckbox } from './PrivacyDialog'
import PrivacyNoticeLink from './PrivacyNoticeLink'
import own from './Privacy.module.css'
import type { usePrivacy } from './usePrivacy'

const when = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

const items: Record<PrivacyPurpose, { title: string; question: string; effect: string; withdrawn: string }> = {
  avatar: {
    title: 'รูปโปรไฟล์',
    question: 'ถอนความยินยอมเรื่องรูปโปรไฟล์?',
    effect: 'รูปของคุณจะถูกลบจากระบบ การเก็บและแสดงรูปก่อนหน้านี้ไม่ถูกย้อนหลัง คุณยังใช้ระบบส่วนอื่นได้ตามปกติ',
    withdrawn: 'ถอนความยินยอมแล้ว และลบรูปโปรไฟล์',
  },
  portfolio_share: {
    title: 'แชร์ Portfolio',
    question: 'ถอนความยินยอมเรื่องการแชร์ Portfolio?',
    effect: 'ผลงานทุกชิ้นที่เปิดไว้จะปิดการแชร์ทันที สำเนาที่ถูกดาวน์โหลดไปแล้วเรียกคืนไม่ได้ คุณยังใช้ระบบส่วนอื่นได้ตามปกติ',
    withdrawn: 'ถอนความยินยอมแล้ว และปิดการแชร์ทุกผลงาน',
  },
  signature: {
    title: 'รูปลายเซ็น',
    question: 'ถอนความยินยอมเรื่องรูปลายเซ็น?',
    effect: 'รูปลายเซ็นต้นฉบับจะถูกลบจากระบบ เอกสารที่ลงลายเซ็นไปแล้วยังคงอยู่ คุณยังแนบ PDF ที่ลงนามเองได้ตามปกติ',
    withdrawn: 'ถอนความยินยอมแล้ว และลบรูปลายเซ็น',
  },
}

export default function PrivacyCard({ className, privacy, advisor, disabled, onChanged }: {
  className: string
  privacy: ReturnType<typeof usePrivacy>
  advisor: boolean
  disabled?: boolean
  onChanged: (message: string) => void
}) {
  const [asking, setAsking] = useState<PrivacyPurpose | null>(null)
  const [withdrawing, setWithdrawing] = useState<PrivacyPurpose | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const id = useId()
  const { mine, notice } = privacy

  useEffect(() => () => pending.current?.abort(), [])

  async function change(purpose: PrivacyPurpose, granted: boolean) {
    if (!notice || pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      const saved = await setConsent(purpose, granted, notice.version, controller.signal)
      if (controller.signal.aborted) return
      privacy.setMine(saved)
      setAsking(null)
      setWithdrawing(null)
      setAgreed(false)
      onChanged(granted ? 'บันทึกความยินยอมแล้ว' : items[purpose].withdrawn)
    } catch (failure) {
      if (controller.signal.aborted) return
      setWithdrawing(null)
      setError(privacyErrorMessage(failure))
      if (failure instanceof PrivacyError && failure.status === 409) { setAgreed(false); privacy.reload() }
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  return (
    <section className={className} aria-labelledby={id}>
      <h2 id={id}>ความเป็นส่วนตัวของฉัน</h2>
      {privacy.error && <><p role="alert" className={styles.error}>{privacy.error}</p><SessionExpiredLink message={privacy.error} />
        <button type="button" className={styles.secondaryButton} onClick={privacy.reload}>ลองอีกครั้ง</button></>}
      {mine && notice && <>
        <div className={own.itemHead}>
          <span>ประกาศฉบับ {notice.version} · {mine.acknowledgedAt ? `รับทราบเมื่อ ${when.format(new Date(mine.acknowledgedAt))}` : 'ยังไม่รับทราบ'}</span>
          <PrivacyNoticeLink label="เปิดอ่านประกาศ" />
        </div>
        <ul className={own.items}>
          {(Object.keys(items) as PrivacyPurpose[]).filter((purpose) =>
            purpose !== 'signature' || advisor || mine.consents.signature.granted).map((purpose) => {
            const state = mine.consents[purpose]
            return (
              <li className={own.item} key={purpose}>
                <div className={own.itemHead}>
                  <strong>{items[purpose].title}</strong>
                  <span className={own.tag} data-granted={state.granted}>{state.granted && state.at ? `ยินยอมเมื่อ ${when.format(new Date(state.at))}` : 'ยังไม่ยินยอม'}</span>
                </div>
                {state.granted ? (
                  <button type="button" className={styles.secondaryButton} disabled={busy || disabled} aria-haspopup="dialog"
                    aria-label={'ถอนความยินยอมเรื่อง' + items[purpose].title} onClick={() => setWithdrawing(purpose)}>ถอนความยินยอม</button>
                ) : asking === purpose ? (
                  <>
                    <ConsentCheckbox text={notice.content.consents[purpose]} checked={agreed} disabled={busy} onChange={setAgreed} />
                    <div className={own.itemHead}>
                      <button type="button" className={styles.primaryButton} disabled={!agreed || busy || disabled} onClick={() => void change(purpose, true)}>บันทึกความยินยอม</button>
                      <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => setAsking(null)}>ยกเลิก</button>
                    </div>
                  </>
                ) : (
                  <button type="button" className={styles.secondaryButton} disabled={busy || disabled}
                    aria-label={'ให้ความยินยอมเรื่อง' + items[purpose].title} onClick={() => { setAsking(purpose); setAgreed(false) }}>ให้ความยินยอม</button>
                )}
              </li>
            )
          })}
        </ul>
      </>}
      {error && <><p role="alert" className={styles.error}>{error}</p><SessionExpiredLink message={error} /></>}
      {withdrawing && (
        <PrivacyDialog small title={items[withdrawing].question} onClose={() => setWithdrawing(null)} footer={(
          <form method="dialog" className={own.actions}>
            <button type="submit" className={styles.secondaryButton} disabled={busy}>ยกเลิก</button>
            <button type="button" className={own.danger} disabled={busy} onClick={() => void change(withdrawing, false)}>ถอนความยินยอม</button>
          </form>
        )}>
          <p>{items[withdrawing].effect}</p>
        </PrivacyDialog>
      )}
    </section>
  )
}
