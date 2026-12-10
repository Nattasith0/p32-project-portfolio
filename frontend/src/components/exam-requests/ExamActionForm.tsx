'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ExamRequestError } from '../../api/examRequestApi'
import { examErrorMessage } from './examMessages'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'

// ฟอร์มบันทึกผลเปิดพร้อมใช้งานและพับได้ ส่งได้ครั้งละหนึ่งคำขอ ยกเลิกเมื่อการ์ดถูกถอดออก และคงค่าที่กรอกไว้เมื่อบันทึกไม่สำเร็จ
export default function ExamActionForm({ heading, submitLabel = heading, send, onSaved, children }: {
  heading: string
  submitLabel?: string
  send: (data: FormData, signal: AbortSignal) => Promise<void>
  onSaved: () => void
  children: (busy: boolean) => ReactNode
}) {
  const pending = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  useEffect(() => () => pending.current?.abort(), [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const data = new FormData(event.currentTarget)
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    setSessionExpired(false)
    try {
      await send(data, controller.signal)
      if (!controller.signal.aborted) onSaved()
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(examErrorMessage(failure))
        setSessionExpired(failure instanceof ExamRequestError && failure.status === 401)
      }
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  return (
    <details className={fields.decision} open>
      <summary>{heading}</summary>
      <form className={styles.form} onSubmit={save} aria-busy={busy}>
        {children(busy)}
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
        <button type="submit" className={styles.primaryButton} disabled={busy}>{busy ? 'กำลังบันทึก…' : submitLabel}</button>
      </form>
    </details>
  )
}
