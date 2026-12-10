'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  ContinuationError, downloadAssessmentFile, isProgressPercent, recordAssessment, recordContinuationException,
  type Assessment, type AssessmentArea, type AssessmentFileKind, type ContinuationRequest, type ExceptionOutcome,
} from '../../api/continuationApi'
import { getReportPdfInputError } from '../../api/reportFile'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import styles from '../reports/ReportWorkspace.module.css'
import continuation from './ContinuationWorkspace.module.css'
import { continuationErrorMessage, dateTime } from './continuationMessages'
import FileDrop from '../ui/FileDrop'

const fileLabels: Record<AssessmentFileKind, string> = {
  assessment: 'หลักฐานผลประเมิน',
  exception: 'หลักฐานข้อยกเว้น',
}

const exceptionLabels: Record<ExceptionOutcome, string> = {
  granted: 'ให้ข้อยกเว้นรายกรณี',
  declined: 'ไม่ให้ข้อยกเว้น',
}

const chapters = [1, 2, 3] as const

// ฟอร์มบันทึกพร้อมหลักฐาน PDF ใช้ร่วมระหว่างผลประเมินและข้อยกเว้น
function EvidenceForm({ fields, pdfLabel, submitLabel, submit, onSaved }: {
  fields: (id: string, disabled: boolean) => React.ReactNode
  pdfLabel: string
  submitLabel: string
  submit: (form: FormData, file: File, signal: AbortSignal) => Promise<void> | string
  onSaved: () => void
}) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const form = new FormData(event.currentTarget)
    const file = form.get('pdf')
    const invalidPdf = file instanceof File ? getReportPdfInputError(file) : 'กรุณาเลือกไฟล์ PDF'
    if (!(file instanceof File) || invalidPdf) {
      setError(invalidPdf ?? 'กรุณาเลือกไฟล์ PDF')
      return
    }
    const controller = new AbortController()
    const result = submit(form, file, controller.signal)
    // ข้อความคือข้อมูลที่ยังกรอกไม่ครบ ไม่ได้ส่งคำขอ
    if (typeof result === 'string') {
      setError(result)
      return
    }
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      await result
      if (!controller.signal.aborted) onSaved()
    } catch (failure) {
      if (!controller.signal.aborted) setError(continuationErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  return (
    <form className={styles.form} onSubmit={save} aria-busy={busy} noValidate>
      {fields(id, busy)}
      <label htmlFor={id + '-pdf'}>{pdfLabel}</label>
      <FileDrop id={id + '-pdf'} name="pdf" aria-describedby={id + '-hint'} required disabled={busy} />
      <small id={id + '-hint'}>ไฟล์ PDF ขนาดไม่เกิน 5 MiB</small>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <SessionExpiredLink message={error} />
      <button type="submit" className={styles.primaryButton} disabled={busy}>{busy ? 'กำลังบันทึก…' : submitLabel}</button>
    </form>
  )
}

function AssessmentForm({ item, onSaved }: { item: ContinuationRequest; onSaved: () => void }) {
  const previous = item.assessments?.[0]?.sequence ?? 0
  return (
    <EvidenceForm
      pdfLabel="หลักฐานผลประเมิน (PDF)" submitLabel="บันทึกผลประเมิน" onSaved={onSaved}
      fields={(id, disabled) => <>
        <label htmlFor={id + '-progress'}>ความก้าวหน้า (ร้อยละ 0–100)</label>
        <input id={id + '-progress'} className={continuation.control} name="progress" inputMode="decimal" maxLength={6} required disabled={disabled} />
        {chapters.map((chapter) => (
          <div key={chapter} className={continuation.field}>
            <label htmlFor={`${id}-chapter${chapter}`}>บทที่ {chapter}</label>
            <select id={`${id}-chapter${chapter}`} className={continuation.control} name={`chapter${chapter}`} defaultValue="" required disabled={disabled}>
              <option value="" disabled>เลือกผลบทที่ {chapter}</option>
              <option value="true">ครบถ้วน</option>
              <option value="false">ยังไม่ครบ</option>
            </select>
          </div>
        ))}
      </>}
      submit={(form, file, signal) => {
        const progressPercent = String(form.get('progress') ?? '').trim()
        if (!isProgressPercent(progressPercent)) return 'กรุณากรอกความก้าวหน้า 0–100 ทศนิยมไม่เกิน 2 ตำแหน่ง'
        const results = chapters.map((chapter) => form.get(`chapter${chapter}`))
        if (results.some((value) => value !== 'true' && value !== 'false')) return 'กรุณาเลือกผลความครบถ้วนของบทที่ 1–3 ให้ครบ'
        return recordAssessment(item.requestId, previous, { progressPercent, chapters: results.map((value) => value === 'true') }, file, signal)
      }}
    />
  )
}

function ExceptionForm({ requestId, sequence, onSaved }: { requestId: string; sequence: number; onSaved: () => void }) {
  return (
    <EvidenceForm
      pdfLabel="หลักฐานการพิจารณาข้อยกเว้น (PDF)" submitLabel="บันทึกผลข้อยกเว้น" onSaved={onSaved}
      fields={(id, disabled) => <>
        <label htmlFor={id + '-outcome'}>ผลพิจารณาข้อยกเว้น</label>
        <select id={id + '-outcome'} className={continuation.control} name="outcome" defaultValue="" required disabled={disabled}>
          <option value="" disabled>เลือกผล</option>
          <option value="granted">{exceptionLabels.granted}</option>
          <option value="declined">{exceptionLabels.declined}</option>
        </select>
        <label htmlFor={id + '-reason'}>เหตุผล</label>
        <textarea id={id + '-reason'} name="reason" rows={3} maxLength={2000} required disabled={disabled} />
      </>}
      submit={(form, file, signal) => {
        const outcome = form.get('outcome')
        const reason = String(form.get('reason') ?? '').trim()
        if (outcome !== 'granted' && outcome !== 'declined') return 'กรุณาเลือกผลพิจารณาข้อยกเว้น'
        if (!reason) return 'กรุณาระบุเหตุผล'
        return recordContinuationException(requestId, sequence, outcome, reason, file, signal)
      }}
    />
  )
}

function AssessmentFileButton({ area, item, sequence, kind, bytes }: {
  area: AssessmentArea; item: ContinuationRequest; sequence: number; kind: AssessmentFileKind; bytes: number
}) {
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
      const file = await downloadAssessmentFile(area, item, sequence, kind, controller.signal)
      if (!controller.signal.aborted) savePdfFile(file.blob, file.filename)
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(continuationErrorMessage(failure instanceof ContinuationError ? failure : null))
      }
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  return (
    <>
      <div className={continuation.files}>
        <button type="button" className={styles.secondaryButton} disabled={busy} onClick={download}
          aria-label={`ดาวน์โหลด${fileLabels[kind]} คำขอฉบับที่ ${item.versionNumber} ผลครั้งที่ ${sequence}`}>
          {busy ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด' + fileLabels[kind]}{' · '}{formatPdfSize(bytes)}
        </button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <SessionExpiredLink message={error} />
    </>
  )
}

function AssessmentEntry({ area, item, assessment }: { area: AssessmentArea; item: ContinuationRequest; assessment: Assessment }) {
  const { exception } = assessment
  return (
    <li className={continuation.stage}>
      <h5>ผลประเมินครั้งที่ {assessment.sequence}</h5>
      <p><span className={styles.statusTag}>{assessment.meetsNormalCriteria ? 'เข้าเกณฑ์ปกติ' : 'ไม่เข้าเกณฑ์ปกติ'}</span></p>
      <p>ความก้าวหน้า {assessment.progressPercent}% · {chapters.map((chapter) =>
        `บทที่ ${chapter} ${assessment[`chapter${chapter}Complete`] ? 'ครบ' : 'ยังไม่ครบ'}`).join(' · ')}</p>
      <p>ประเมินโดย {assessment.assessedByName} · <time dateTime={assessment.assessedAt}>{dateTime.format(new Date(assessment.assessedAt))}</time></p>
      <p><small>รุ่นเกณฑ์ {assessment.criteriaRevision}</small></p>
      <AssessmentFileButton area={area} item={item} sequence={assessment.sequence} kind="assessment" bytes={assessment.evidenceBytes} />
      {exception && <>
        <p><strong>ข้อยกเว้นของที่ปรึกษา: {exceptionLabels[exception.outcome]}</strong></p>
        <p className={styles.feedback}>{exception.reason}</p>
        <p>พิจารณาโดย {exception.decidedByName} · <time dateTime={exception.decidedAt}>{dateTime.format(new Date(exception.decidedAt))}</time></p>
        <AssessmentFileButton area={area} item={item} sequence={assessment.sequence} kind="exception" bytes={exception.evidenceBytes} />
      </>}
    </li>
  )
}

// FR-06.03–05: แสดงประวัติผลประเมินแยกจากผลพิจารณาคำขอ ที่ปรึกษาบันทึกได้เฉพาะฉบับล่าสุดที่ยังรอผล
export default function ContinuationAssessments({ area, item, onSaved }: {
  area: AssessmentArea; item: ContinuationRequest; onSaved: () => void
}) {
  if (item.assessments === null) return null
  const latest = item.assessments[0]
  const writable = area === 'advisor' && item.isLatest === true && item.status === 'submitted'
  return (
    <section className={continuation.assessments} aria-label={`ผลประเมินของคำขอฉบับที่ ${item.versionNumber}`}>
      <h4>ผลประเมินการทำโครงงานต่อ</h4>
      <p className={continuation.fileNote}>เกณฑ์ปกติ: ความก้าวหน้าตั้งแต่ 80% และบทที่ 1–3 ครบถ้วน ใช้ประกอบการพิจารณา ไม่ใช่ผลอนุมัติคำขอ</p>
      {!latest && <p className={styles.emptyState}>ยังไม่มีผลประเมินของคำขอฉบับนี้</p>}
      {latest && <ol className={continuation.assessmentList}>
        {item.assessments.map((assessment) => <AssessmentEntry key={assessment.sequence} area={area} item={item} assessment={assessment} />)}
      </ol>}
      {writable && latest && !latest.meetsNormalCriteria && latest.exception === null && (
        <details className={continuation.decision}>
          <summary>พิจารณาข้อยกเว้นของผลครั้งที่ {latest.sequence}</summary>
          <ExceptionForm requestId={item.requestId} sequence={latest.sequence} onSaved={onSaved} />
        </details>
      )}
      {writable && (
        <details className={continuation.decision}>
          <summary>{latest ? 'บันทึกผลประเมินครั้งใหม่' : 'บันทึกผลประเมิน'}</summary>
          <AssessmentForm item={item} onSaved={onSaved} />
        </details>
      )}
      {area === 'advisor' && !writable && <p className={continuation.fileNote}>
        {item.status === 'submitted' ? 'คำขอฉบับนี้มีฉบับใหม่กว่าแล้ว จึงเปิดดูได้อย่างเดียว' : 'คำขอฉบับนี้มีผลพิจารณาแล้ว จึงเปิดดูได้อย่างเดียว'}
      </p>}
    </section>
  )
}
