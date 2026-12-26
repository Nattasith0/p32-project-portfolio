'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { emailModeNote, getEmailSettings, notificationSettingsErrorMessage, setEmailEnabled, type EmailSettings } from '../../api/notificationSettingsApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import design from './ProfileWorkspace.module.css'

export const events: Record<string, string[]> = {
  student: [
    'รายงานของกลุ่มถูกส่งกลับให้แก้ ได้รับการรับรอง หรือผู้ดูแลรายวิชาตรวจแล้ว',
    'มีผลคำขอทำโครงงานต่อ คำขอสอบ หรือสิทธิ์สอบ',
    'มีกำหนดสอบ ผลสอบ หรือการแก้ไขกำหนดสอบ',
    'มีผลตรวจฉบับแก้หลังสอบ เล่มโครงงาน หรือหลักฐานส่งเล่ม',
    'ที่ปรึกษาให้หรือยกเลิกข้อยกเว้นการส่งรายงาน',
  ],
  advisor: [
    'กลุ่มที่คุณดูแลส่งรายงาน คำขอทำโครงงานต่อ หรือคำขอสอบ',
    'กลุ่มที่คุณดูแลมีกำหนดสอบ ผลสอบ หรือการแก้ไขกำหนดสอบ',
    'กลุ่มที่คุณดูแลส่งฉบับแก้หลังสอบหรือเล่มโครงงาน',
  ],
  course_manager: [
    'ที่ปรึกษารับรองรายงาน คำขอสอบ หรือเล่มโครงงานในรายวิชาที่คุณรับผิดชอบ',
    'กลุ่มในรายวิชาส่งคำขอทำโครงงานต่อหรือหลักฐานส่งเล่ม',
  ],
  examiner: ['มีกำหนดสอบ ผลสอบ หรือการแก้ไขกำหนดสอบที่คุณเป็นกรรมการ'],
}

// CFR-09.01: เปิดหรือปิดรับอีเมลของบัญชีตนเอง ค่าเริ่มต้นปิด
export default function EmailNotificationCard({ roles }: { roles: string[] }) {
  const [settings, setSettings] = useState<EmailSettings | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pending = useRef<AbortController | null>(null)
  const id = useId()
  const mine = roles.filter((role) => Object.hasOwn(events, role))

  useEffect(() => {
    const controller = new AbortController()
    getEmailSettings(controller.signal).then(
      (value) => { if (!controller.signal.aborted) { setSettings(value); setError('') } },
      (failure) => { if (!controller.signal.aborted) setError(notificationSettingsErrorMessage(failure)) },
    )
    return () => controller.abort()
  }, [attempt])
  useEffect(() => () => pending.current?.abort(), [])

  async function change(enabled: boolean) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const saved = await setEmailEnabled(enabled, controller.signal)
      if (controller.signal.aborted) return
      setSettings(saved)
      setMessage(saved.enabled ? 'เปิดรับแจ้งเตือนทางอีเมลแล้ว' : 'ปิดรับแจ้งเตือนทางอีเมลแล้ว')
    } catch (failure) {
      if (!controller.signal.aborted) setError(notificationSettingsErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  if (!mine.length) return null
  return (
    <section className={design.card} aria-labelledby={id} aria-busy={busy}>
      <h2 id={id}>แจ้งเตือนทางอีเมล</h2>
      {settings && <>
        {emailModeNote[settings.mode] && <p id={id + '-mode'} className={design.notice}>{emailModeNote[settings.mode]}</p>}
        <label className={design.toggle}>
          <input type="checkbox" role="switch" checked={settings.enabled} disabled={busy} aria-describedby={emailModeNote[settings.mode] ? `${id}-mode ${id}-about` : id + '-about'}
            onChange={(event) => void change(event.target.checked)} />
          <span>รับการแจ้งเตือนทางอีเมล</span>
        </label>
        <div id={id + '-about'}>
          <p className={design.address}>อีเมลในบัญชี: <b>{settings.address}</b></p>
          <p className={design.hint}>คุณจะได้รับอีเมลเมื่อ</p>
          <ul className={design.events}>{mine.flatMap((role) => events[role]).map((event) => <li key={event}>{event}</li>)}</ul>
          <p className={design.hint}>อีเมลบอกประเภทงานพร้อมลิงก์เข้าระบบ ไม่มีชื่อบุคคล ผล หรือความเห็น ส่งผ่าน Gmail ของ Google</p>
        </div>
      </>}
      {!settings && !error && <p role="status" className={design.hint}>กำลังโหลดการตั้งค่า</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <SessionExpiredLink message={error} />
      {!settings && error && <button type="button" className={styles.secondaryButton} onClick={() => { setError(''); setAttempt((value) => value + 1) }}>ลองอีกครั้ง</button>}
      {message && <p role="status" className={design.notice}>{message}</p>}
    </section>
  )
}
