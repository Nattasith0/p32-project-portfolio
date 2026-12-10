'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  examAssessmentUrl, examResultErrorMessage, examResultLabels, recordExamResult, setExamResultRecorder,
  type ExamResult, type ExamResultArea,
} from '../../api/examResultApi'
import type { ExamSchedule } from '../../api/examScheduleApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import FileDrop from '../ui/FileDrop'

const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

type Props = {
  area: ExamResultArea | 'student'
  requestId: string
  schedule: ExamSchedule
  result: ExamResult | null
  recorder?: string | null
  canRecord?: boolean
  onSaved?: () => void
}

export default function ExamResultPanel({ area, requestId, schedule, result, recorder, canRecord, onSaved }: Props) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function save(event: FormEvent<HTMLFormElement>, action: 'delegate' | 'result') {
    event.preventDefault()
    if (pending.current || area === 'student') return
    const form = new FormData(event.currentTarget)
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      if (action === 'delegate') {
        await setExamResultRecorder(requestId, schedule.revision, String(form.get('username') ?? '') || null, controller.signal)
      } else {
        await recordExamResult(area, requestId, schedule.revision, form, controller.signal)
      }
      if (!controller.signal.aborted) onSaved?.()
    } catch (failure) {
      if (!controller.signal.aborted) setError(examResultErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  if (result) {
    return (
      <section className={fields.decision}>
        <h3>ผลสอบโครงงาน</h3>
        <p><strong>{examResultLabels[result.outcome]}</strong></p>
        {result.note && <p className={styles.feedback}>{result.note}</p>}
        <p>บันทึกเมื่อ <time dateTime={result.recordedAt}>{dateTime.format(new Date(result.recordedAt))}</time></p>
        {area !== 'student' && (
          <a href={examAssessmentUrl(area, requestId, result.scheduleRevision)}>ดาวน์โหลดเอกสารประเมิน</a>
        )}
      </section>
    )
  }
  if (area !== 'course-manager' && !canRecord) return null

  const accounts = schedule.committee.filter((member) => member.username)
  return (
    <section className={fields.decision} aria-busy={busy}>
      {area === 'course-manager' && accounts.length > 0 && (
        <details>
          <summary>มอบหมายผู้บันทึกผลสอบ</summary>
          <form className={styles.form} onSubmit={(event) => save(event, 'delegate')}>
            <label htmlFor={id + '-recorder'}>กรรมการหรือที่ปรึกษาที่ผูกบัญชีไว้</label>
            <select id={id + '-recorder'} className={fields.control} name="username" defaultValue={recorder ?? ''} disabled={busy}>
              <option value="">เฉพาะผู้ดูแลรายวิชา</option>
              {accounts.map((member) => <option key={member.username} value={member.username ?? ''}>{member.name}</option>)}
            </select>
            <button type="submit" className={styles.secondaryButton} disabled={busy}>บันทึกการมอบหมาย</button>
          </form>
        </details>
      )}
      <details className={fields.decision}>
        <summary>บันทึกผลสอบ</summary>
        <form className={styles.form} onSubmit={(event) => save(event, 'result')}>
          <label htmlFor={id + '-outcome'}>ผลสอบตามเอกสาร</label>
          <select id={id + '-outcome'} className={fields.control} name="outcome" defaultValue="" required disabled={busy}>
            <option value="" disabled>เลือกผลสอบ</option>
            {Object.entries(examResultLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <label htmlFor={id + '-note'}>ข้อเสนอแนะหรือเหตุผล</label>
          <textarea id={id + '-note'} name="note" rows={3} maxLength={2000} disabled={busy} aria-describedby={id + '-note-help'} />
          <small id={id + '-note-help'}>ระบุสิ่งที่ต้องแก้ไขหรือเหตุผลเมื่อผลสอบไม่ผ่าน</small>
          <label htmlFor={id + '-assessment'}>เอกสารประเมิน (PDF)</label>
          <FileDrop id={id + '-assessment'} name="assessment"
            aria-describedby={id + '-file-help'} required disabled={busy} />
          <small id={id + '-file-help'}>รวมแบบผลสอบและเอกสารประเมินที่เกี่ยวข้องเป็น PDF เดียว ไม่เกิน 5 MiB</small>
          <label className={styles.signatureConfirmation}>
            <input type="checkbox" name="confirmed" value="true" required disabled={busy} />
            ตรวจว่าผลและเอกสารตรงกับการสอบของกลุ่มนี้แล้ว
          </label>
          <button type="submit" className={styles.primaryButton} disabled={busy}>{busy ? 'กำลังบันทึก…' : 'ยืนยันผลสอบ'}</button>
        </form>
      </details>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <SessionExpiredLink message={error} />
    </section>
  )
}
