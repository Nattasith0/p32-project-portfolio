'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthApiError } from '../../api/authApi'
import { listCourseManagerReports, recordCourseManagerReview, signedReportPdfUrl } from '../../api/courseManagerReportApi'
import type { CourseManagerReport } from '../../api/courseManagerReportApi'
import { isReviewFeedbackValid, ReportReviewApiError } from '../../api/reportReviewApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import ReportReviewQueue from './ReportReviewQueue'
import type { ReportRound } from '../../api/reportRounds'
import ReportProgressDetails from './ReportProgressDetails'
import ReportReceiptDetails from './ReportReceiptDetails'
import ReportSubmissionExport from './ReportSubmissionExport'
import styles from './ReportWorkspace.module.css'

const reportTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

function reviewErrorMessage(error: unknown) {
  const status = error instanceof ReportReviewApiError || error instanceof AuthApiError ? error.status : null
  if (status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
  if (status === 403) return 'สิทธิ์หรือเซสชันของคุณเปลี่ยนไป กรุณาโหลดคิวอีกครั้ง'
  if (status === 404) return 'ไม่พบรายงานรุ่นนี้ในคิวที่คุณเข้าถึงได้ กรุณาโหลดคิวล่าสุด'
  if (status === 409) return 'มีการบันทึกการตรวจรายงานรุ่นนี้แล้ว กรุณาโหลดคิวล่าสุด'
  return 'ยืนยันผลการบันทึกไม่ได้ กรุณาโหลดคิวล่าสุดก่อนลองอีกครั้ง'
}

function CourseManagerReviewPanel({
  report, onSaved,
}: {
  report: CourseManagerReport
  onSaved: (notice: string) => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])

  async function saveReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (operation.current || report.reviewedAt !== null) return

    const input = new FormData(event.currentTarget).get('feedback')
    const note = typeof input === 'string' ? input.trim() : ''
    if (note && !isReviewFeedbackValid(note)) {
      setError('หมายเหตุต้องมีความยาวไม่เกิน 2,000 ตัวอักษร')
      return
    }

    const controller = new AbortController()
    operation.current = controller
    setSaving(true)
    setError('')
    try {
      await recordCourseManagerReview(report, note, controller.signal)
      if (!controller.signal.aborted) onSaved(`บันทึกการตรวจรายงานรุ่น ${report.versionNumber} แล้ว`)
    } catch (error) {
      if (!controller.signal.aborted) setError(reviewErrorMessage(error))
    } finally {
      if (!controller.signal.aborted) {
        operation.current = null
        setSaving(false)
      }
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="course-manager-review-title">
      <h2 id="course-manager-review-title">{report.groupLabel} · รุ่น {report.versionNumber}</h2>
      <dl className={styles.details}>
        <div><dt>รอบรายงาน</dt><dd>{report.roundNumber}</dd></div>
        <div><dt>ที่ปรึกษารับรองเมื่อ</dt><dd>{reportTime.format(new Date(report.approvedAt))}</dd></div>
        <div><dt>สถานะ</dt><dd>{report.reviewedAt === null ? 'รอผู้ดูแลรายวิชาตรวจ' : 'ตรวจแล้ว'}</dd></div>
      </dl>
      <ReportReceiptDetails receipt={report.receipt} sourceRound={report.roundNumber} />
      <ReportProgressDetails progress={report.progress} />
      <a href={signedReportPdfUrl(report)} download>ดาวน์โหลด PDF ฉบับรับรอง</a>

      {report.reviewedAt === null ? (
        <form className={styles.form} onSubmit={saveReview}>
          <label htmlFor="course-manager-feedback">หมายเหตุการตรวจ (ถ้ามี)</label>
          <textarea
            id="course-manager-feedback" name="feedback" rows={4} maxLength={4000}
            disabled={saving} aria-describedby="course-manager-feedback-help"
          />
          <small id="course-manager-feedback-help">กรอกได้ไม่เกิน 2,000 ตัวอักษร</small>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <SessionExpiredLink message={error} />
          <button type="submit" className={styles.primaryButton} disabled={saving}>
            {saving ? 'กำลังบันทึก…' : 'บันทึกว่าตรวจแล้ว'}
          </button>
        </form>
      ) : (
        <div className={styles.form}>
          <p>บันทึกการตรวจเมื่อ {reportTime.format(new Date(report.reviewedAt))}</p>
          {report.reviewFeedback && (
            <>
              <h3>หมายเหตุการตรวจ</h3>
              <p className={styles.feedback}>{report.reviewFeedback}</p>
            </>
          )}
        </div>
      )}
    </section>
  )
}

export default function CourseManagerReportWorkspace({ initialRound }: { initialRound?: ReportRound }) {
  return (
    <ReportReviewQueue
      initialRound={initialRound}
      title="รายงานสำหรับผู้ดูแลรายวิชา"
      description="ดูรายงานที่ที่ปรึกษารับรองแล้วในรายวิชาและภาคเรียนที่คุณรับผิดชอบ"
      roleLabel="ผู้ดูแลรายวิชา"
      emptyMessage="ไม่มีรายงานที่รับรองแล้วในรายวิชาที่คุณรับผิดชอบ"
      loadPage={listCourseManagerReports}
      renderRoundActions={(roundNumber) => (
        <>
          <p><Link href="/courses/manage">กำหนดช่วงรับรายงานในหน้าจัดการรายวิชา</Link></p>
          <ReportSubmissionExport roundNumber={roundNumber} />
        </>
      )}
      renderReport={(report, onSaved) => (
        <CourseManagerReviewPanel key={`${report.projectId}:${report.roundNumber}:${report.versionNumber}`} report={report} onSaved={onSaved} />
      )}
    />
  )
}
