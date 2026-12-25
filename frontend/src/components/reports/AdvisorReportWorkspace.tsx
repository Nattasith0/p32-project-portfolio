'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthApiError } from '../../api/authApi'
import { advisorReportPdfUrl, approveAdvisorReport, listAdvisorReports, returnAdvisorReport } from '../../api/advisorReportApi'
import { isReviewFeedbackValid, ReportReviewApiError } from '../../api/reportReviewApi'
import type { AdvisorReport } from '../../api/advisorReportApi'
import { getReportPdfInputError } from '../../api/reportFile'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import ReportReviewQueue from './ReportReviewQueue'
import type { ReportRound } from '../../api/reportRounds'
import ReportProgressDetails from './ReportProgressDetails'
import ReportReceiptDetails from './ReportReceiptDetails'
import AdvisorReportExceptions from './AdvisorReportExceptions'
import styles from './ReportWorkspace.module.css'
import FileDrop from '../ui/FileDrop'
import SigningForm from '../signature/SigningForm'
import { reportSigningPath } from '../../api/signingApi'
import AppIcon from '../ui/AppIcon'
import PdfPreview from '../ui/PdfPreview'

const reportTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

type ReviewAction = 'return' | 'approve' | 'sign'

function responseStatus(error: unknown) {
  return error instanceof ReportReviewApiError || error instanceof AuthApiError ? error.status : null
}

function decisionErrorMessage(error: unknown) {
  if (error instanceof ReportReviewApiError && error.code === 'SIGNED_REPORT_ALREADY_USED') {
    return 'ไฟล์นี้เคยใช้รับรองแล้ว กรุณาแนบ PDF ที่ลงนามสำหรับรอบและฉบับนี้'
  }
  const status = responseStatus(error)
  if (status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
  if (status === 403) return 'สิทธิ์หรือเซสชันของคุณเปลี่ยนไป กรุณาโหลดคิวอีกครั้ง'
  if (status === 413) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
  if (error instanceof ReportReviewApiError) {
    if (error.code === 'SIGNED_REPORT_MATCHES_ORIGINAL') return 'ไฟล์นี้ตรงกับต้นฉบับ กรุณาเลือก PDF ฉบับที่เซ็นแล้ว'
    if (error.code === 'INVALID_REPORT_PDF' || status === 415) return 'กรุณาเลือกไฟล์ PDF ที่ถูกต้อง'
    if (error.code === 'REPORT_NOT_PENDING' || error.code === 'REPORT_NOT_FOUND') {
      return 'รายงานรุ่นนี้ไม่อยู่ในคิวที่คุณตรวจได้แล้ว กรุณาโหลดคิวล่าสุด'
    }
  }
  return 'ยืนยันผลการบันทึกไม่ได้ กรุณาโหลดคิวล่าสุดก่อนลองอีกครั้ง'
}

function AdvisorReviewPanel({
  report, onSaved,
}: {
  report: AdvisorReport
  onSaved: (notice: string) => void
}) {
  const [action, setAction] = useState<ReviewAction>('return')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])

  async function saveReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (operation.current) return

    const data = new FormData(event.currentTarget)
    const feedback = data.get('feedback')
    const pdf = data.get('signedPdf')
    const confirmed = data.get('signatureConfirmed') === 'yes'

    if (action === 'return' && (typeof feedback !== 'string' || !isReviewFeedbackValid(feedback))) {
      setError('กรุณากรอกข้อเสนอแนะ 1–2,000 ตัวอักษร')
      return
    }
    if (action === 'approve') {
      const fileError = getReportPdfInputError(pdf instanceof File ? pdf : null)
      if (fileError || !confirmed) {
        setError(fileError ?? 'กรุณายืนยันว่า PDF มีลายเซ็นและตรงกับรายงานฉบับนี้')
        return
      }
    }

    const controller = new AbortController()
    operation.current = controller
    setSaving(true)
    setError('')
    try {
      if (action === 'return' && typeof feedback === 'string') {
        await returnAdvisorReport(report, feedback, controller.signal)
      } else if (pdf instanceof File) {
        await approveAdvisorReport(report, pdf, confirmed, controller.signal)
      }
      if (!controller.signal.aborted) {
        onSaved(action === 'return'
          ? `ส่งรายงานรุ่น ${report.versionNumber} กลับให้นักศึกษาแก้ไขแล้ว`
          : `บันทึก PDF รับรองของรายงานรุ่น ${report.versionNumber} แล้ว`)
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(decisionErrorMessage(error))
    } finally {
      if (!controller.signal.aborted) {
        operation.current = null
        setSaving(false)
      }
    }
  }

  return (
    <section className={styles.reviewSplit} aria-labelledby="advisor-review-title">
      <div className={styles.reader}>
        <div className={styles.readerBar}>
          <h2 id="advisor-review-title"><AppIcon name="documents" />{report.groupLabel} · รุ่น {report.versionNumber}</h2>
          <details>
            <summary><AppIcon name="clock" />รายละเอียดฉบับ</summary>
            <p>รายงานรอบที่ {report.roundNumber} · ส่งเมื่อ {reportTime.format(new Date(report.submittedAt))}</p>
            <ReportReceiptDetails receipt={report.receipt} sourceRound={report.roundNumber} />
            <ReportProgressDetails progress={report.progress} />
          </details>
          <a href={advisorReportPdfUrl(report)} download aria-label="ดาวน์โหลด PDF ต้นฉบับ"><AppIcon name="download" />ดาวน์โหลด</a>
        </div>
        <PdfPreview auto url={advisorReportPdfUrl(report)} title={`PDF ต้นฉบับ ${report.groupLabel} รุ่น ${report.versionNumber}`} />
      </div>

      <div className={styles.panel}>
        <fieldset className={styles.reviewChoices} disabled={saving}>
          <legend>ผลการตรวจ</legend>
          <label>
            <input type="radio" name="advisor-review-action" checked={action === 'sign'} onChange={() => {
              setAction('sign')
              setError('')
            }} />
            อนุมัติและลงลายเซ็น
          </label>
          <label>
            <input type="radio" name="advisor-review-action" checked={action === 'approve'} onChange={() => {
              setAction('approve')
              setError('')
            }} />
            อนุมัติด้วย PDF ที่เซ็นแล้ว
          </label>
          <label>
            <input type="radio" name="advisor-review-action" checked={action === 'return'} onChange={() => {
              setAction('return')
              setError('')
            }} />
            ส่งกลับให้แก้ไข
          </label>
        </fieldset>

        {action === 'sign' ? (
          <SigningForm path={reportSigningPath(report)} submitLabel="อนุมัติและลงลายเซ็น"
            onSigned={(reference) => onSaved(`อนุมัติและลงลายเซ็นในรายงานรุ่น ${report.versionNumber} แล้ว รหัสอ้างอิง ${reference}`)} />
        ) : (
        <form className={styles.form} onSubmit={saveReview}>
        {action === 'return' ? (
          <>
            <label htmlFor="advisor-feedback">ข้อเสนอแนะสำหรับนักศึกษา</label>
            <textarea
              id="advisor-feedback" name="feedback" rows={4} maxLength={4000}
              disabled={saving} aria-describedby="advisor-feedback-help" required
            />
            <small id="advisor-feedback-help">กรอก 1–2,000 ตัวอักษร</small>
          </>
        ) : (
          <>
            <label htmlFor="advisor-signed-pdf">ไฟล์ PDF ที่ลงลายเซ็นแล้ว</label>
            <FileDrop
              id="advisor-signed-pdf" name="signedPdf"
              disabled={saving} aria-describedby="advisor-signed-pdf-help" required
            />
            <small id="advisor-signed-pdf-help">ขนาดไม่เกิน 5 MiB เมื่อบันทึกแล้ว ผู้ดูแลรายวิชาจะเห็นฉบับนี้</small>
            <label className={styles.signatureConfirmation}>
              <input type="checkbox" name="signatureConfirmed" value="yes" disabled={saving} required />
              ฉันตรวจแล้วว่า PDF มีลายเซ็นรับรองและตรงกับรายงานรอบ {report.roundNumber} ฉบับ {report.versionNumber}
            </label>
          </>
        )}

        {error && <p className={styles.error} role="alert">{error}</p>}
        <SessionExpiredLink message={error} />
        <button type="submit" className={styles.primaryButton} disabled={saving}>
          {saving ? 'กำลังบันทึก…' : action === 'return' ? 'ส่งกลับให้นักศึกษาแก้ไข' : 'บันทึก PDF รับรอง'}
        </button>
        </form>
        )}
      </div>
    </section>
  )
}

export default function AdvisorReportWorkspace({ initialRound }: { initialRound?: ReportRound }) {
  // คืนสถานะแล้วโหลดส่วนข้อยกเว้นใหม่ เพราะผลตรวจเปลี่ยนฉบับที่ขอข้อยกเว้นได้
  const [reviewed, setReviewed] = useState(0)
  return (
    <div className={styles.stack}>
      <ReportReviewQueue
      initialRound={initialRound}
        layout="tabs"
        title="ตรวจรายงาน"
        description="คิวรายงานที่รอตรวจจากโครงงานที่คุณได้รับมอบหมาย"
        roleLabel="ที่ปรึกษาโครงงาน"
        emptyMessage="ไม่มีรายงานที่รอตรวจ"
        loadPage={listAdvisorReports}
        renderReport={(report, onSaved) => (
          <AdvisorReviewPanel key={`${report.projectId}:${report.roundNumber}:${report.versionNumber}`} report={report}
            onSaved={(notice) => {
              setReviewed((value) => value + 1)
              onSaved(notice)
            }} />
        )}
      />
      <details className={styles.extraPanel}>
        <summary>ข้อยกเว้นรับรายงานหลังปิดรอบ 3<AppIcon name="chevronDown" /></summary>
        <AdvisorReportExceptions key={reviewed} />
      </details>
    </div>
  )
}
