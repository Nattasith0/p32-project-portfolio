'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  correctionErrorMessage, downloadAnnouncementPdf, type CorrectionArea, type CorrectionWindow,
} from '../../api/examCorrectionApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import FileDrop from '../ui/FileDrop'

// วันที่ตามปฏิทิน ไม่มีเวลา จึงจัดรูปแบบด้วย UTC เพื่อไม่ให้วันเลื่อน
const day = new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' })
const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

const statusLabels: Record<CorrectionWindow['status'], string> = {
  missing_reference: 'ข้อมูลยังไม่ครบ: ยังไม่มีวันประกาศผล',
  open: 'อยู่ในกำหนดแก้',
  overdue: 'เกินกำหนด ยังไม่ผ่านการตรวจฉบับแก้ล่าสุด',
  completed_on_time: 'ตรวจรับฉบับแก้ภายในกำหนด',
  completed_late: 'ตรวจรับฉบับแก้หลังวันครบกำหนด',
}

function Day({ value }: { value: string }) {
  return <time dateTime={value}>{day.format(new Date(value + 'T00:00:00Z'))}</time>
}

function EvidenceButton({ requestId, sequence, bytes }: { requestId: string; sequence: number; bytes: number }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function download() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      const file = await downloadAnnouncementPdf(requestId, sequence, controller.signal)
      if (!controller.signal.aborted) savePdfFile(file.blob, file.filename)
    } catch (failure) {
      if (!controller.signal.aborted) setError(correctionErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  return (
    <>
      <div className={fields.files}>
        <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void download()}
          aria-label={`ดาวน์โหลดหลักฐานประกาศผล บันทึกครั้งที่ ${sequence}`}>
          {busy ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลดหลักฐานประกาศผล'}{' · '}{formatPdfSize(bytes)}
        </button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <SessionExpiredLink message={error} />
    </>
  )
}

// BRL-11: กรอบแก้ปกติหลังประกาศผล แยกจากช่วงตามคำร้อง I ในกรณีพิเศษ ระบบแจ้งสถานะเท่านั้น ไม่ปิดการส่ง
export default function ExamCorrectionDeadline({ area, requestId, correctionWindow, hasItems, busy, onRecord }: {
  area: CorrectionArea
  requestId: string
  correctionWindow: CorrectionWindow
  hasItems: boolean
  busy: boolean
  onRecord: (event: FormEvent<HTMLFormElement>, previous: number) => void
}) {
  const id = useId()
  const { announcement } = correctionWindow
  const latestSequence = correctionWindow.history?.[0]?.sequence ?? 0
  return (
    <section className={fields.stage}>
      <h4>กรอบแก้หลังสอบปกติ {correctionWindow.daysAllowed} วัน</h4>
      {announcement && correctionWindow.dueOn ? (
        <>
          <p>วันประกาศผล <Day value={announcement.announcedOn} /> · ครบกำหนด <strong><Day value={correctionWindow.dueOn} /></strong></p>
          <p>{hasItems ? <span className={styles.statusTag}>{statusLabels[correctionWindow.status]}</span> : 'ยังไม่มีรายการแก้ไขจากผลสอบ'}</p>
          {correctionWindow.completedOn && <p>ที่ปรึกษาตรวจรับฉบับแก้ล่าสุดเมื่อ <Day value={correctionWindow.completedOn} /></p>}
          <p><small>บันทึกวันประกาศโดย {announcement.recordedByName} เมื่อ <time dateTime={announcement.recordedAt}>{dateTime.format(new Date(announcement.recordedAt))}</time></small></p>
        </>
      ) : (
        <>
          <p><span className={styles.statusTag}>{statusLabels.missing_reference}</span></p>
          <p>ระบบจะคำนวณวันครบกำหนดเมื่อผู้ดูแลรายวิชาบันทึกวันประกาศผลพร้อมหลักฐาน ไม่ใช้วันสอบหรือวันที่บันทึกข้อมูลแทน</p>
          {correctionWindow.completedOn && <p>ที่ปรึกษาตรวจรับฉบับแก้ล่าสุดเมื่อ <Day value={correctionWindow.completedOn} /></p>}
        </>
      )}
      <p className={fields.fileNote}>กรณีได้รับอนุมัติผล I ให้ดูวันเริ่มและครบกำหนดตามเอกสารในกรณีพิเศษของโครงงาน</p>
      {correctionWindow.history && correctionWindow.history.length > 0 && (
        <details className={styles.history}>
          <summary>ประวัติการบันทึกวันประกาศผล ({correctionWindow.history.length})</summary>
          <ol reversed>
            {correctionWindow.history.map((record) => (
              <li key={record.sequence} value={record.sequence}>
                <Day value={record.announcedOn} /> · บันทึกโดย {record.recordedByName} เมื่อ {dateTime.format(new Date(record.recordedAt))}
                <p className={styles.feedback}>{record.note}</p>
                <EvidenceButton requestId={requestId} sequence={record.sequence} bytes={record.evidenceBytes} />
              </li>
            ))}
          </ol>
        </details>
      )}
      {area === 'course-manager' && correctionWindow.history && (
        <details className={fields.decision}>
          <summary>{latestSequence ? 'บันทึกแก้ไขวันประกาศผล' : 'บันทึกวันประกาศผล'}</summary>
          <form className={styles.form} key={latestSequence} noValidate onSubmit={(event) => onRecord(event, latestSequence)}>
            <label htmlFor={id + '-date'}>วันประกาศผลตามเอกสาร</label>
            <input id={id + '-date'} className={fields.control} type="date" name="announcedOn" min="2000-01-01" max="2100-12-31" required disabled={busy} />
            <label htmlFor={id + '-note'}>หมายเหตุหรือเลขที่ประกาศ</label>
            <textarea id={id + '-note'} name="note" rows={2} maxLength={2000} required disabled={busy} />
            <label htmlFor={id + '-pdf'}>หลักฐานประกาศผล (PDF ไม่เกิน 5 MiB)</label>
            <FileDrop id={id + '-pdf'} name="pdf" required disabled={busy} />
            <button type="submit" className={styles.primaryButton} disabled={busy}>บันทึกวันประกาศผล</button>
          </form>
        </details>
      )}
    </section>
  )
}
