'use client'

import Image from 'next/image'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FormEvent } from 'react'
import { AuthApiError } from '../../api/authApi'
import {
  downloadStudentReportPdf, listStudentReportHistory, listStudentReportProjects,
  StudentReportApiError, submitStudentReport,
  type StudentReportHistoryVersion,
} from '../../api/studentReportApi'
import type { StudentReportFileKind } from '../../api/studentReportApi'
import type { ReportRound } from '../../api/reportRounds'
import { getReportPdfInputError } from '../../api/reportFile'
import { readReportProgress } from '../../api/reportProgress'
import { describeReceiving, formatReportTime, reportWindowErrorMessage } from '../../api/reportReceipt'
import type { ReportProgress } from '../../api/reportProgress'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import CourseFormDownloads from '../courses/CourseFormDownloads'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import ReportProgressDetails from './ReportProgressDetails'
import ReportReceiptDetails from './ReportReceiptDetails'
import ReportReceivingStatus from './ReportReceivingStatus'
import ReportRoundPicker from './ReportRoundPicker'
import { reportDeadlineDate, studentReportStatusLabels } from './reportDisplay'
import styles from './ReportWorkspace.module.css'
import projectWork from '../../assets/project-work.webp'
import AppIcon, { type IconName } from '../ui/AppIcon'
import FileDrop from '../ui/FileDrop'
import { Card, PageHead, Row, Rows, type Tone } from '../ui/Kit'

type ProjectPage = Awaited<ReturnType<typeof listStudentReportProjects>>
type ReportHistoryPage = Awaited<ReturnType<typeof listStudentReportHistory>>

const reportTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

function apiStatus(error: unknown) {
  return error instanceof StudentReportApiError || error instanceof AuthApiError ? error.status : null
}

function submissionMessage(error: unknown) {
  const status = apiStatus(error)
  if (status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
  if (status === 403) return 'สิทธิ์หรือเซสชันของคุณเปลี่ยนไป กรุณาตรวจสอบอีกครั้ง'
  if (status === 413) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
  if (error instanceof StudentReportApiError) {
    const closed = reportWindowErrorMessage(error.code)
    if (closed) return closed
    if (error.code === 'INVALID_REPORT_PDF' || status === 415) return 'กรุณาเลือกไฟล์ PDF ที่ถูกต้อง'
    if (error.code === 'INVALID_REPORT_PROGRESS') return 'กรุณากรอกข้อมูลสำคัญทั้งสองช่อง ช่องละ 1–2,000 ตัวอักษร'
    if (error.code === 'REPORT_ADVISOR_UNAVAILABLE') return 'โครงงานยังไม่มีที่ปรึกษาที่สามารถตรวจรายงานได้'
    if (error.code === 'REPORT_ALREADY_SUBMITTED' || error.code === 'REPORT_NOT_REVISABLE') {
      return 'สถานะรายงานเปลี่ยนแล้ว กรุณาตรวจสอบฉบับล่าสุด'
    }
  }
  return 'ยืนยันผลการส่งไม่ได้ กรุณาโหลดสถานะล่าสุดก่อนลองส่งอีกครั้ง'
}

function historyErrorMessage(error: unknown) {
  const status = apiStatus(error)
  if (status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
  if (status === 403) return 'สิทธิ์ของคุณเปลี่ยนไป กรุณาโหลดสถานะล่าสุด'
  if (status === 404) return 'ไม่พบเอกสารที่เปิดได้ กรุณาโหลดสถานะล่าสุดเพื่อตรวจสอบสิทธิ์และฉบับเอกสาร'
  return 'เปิดข้อมูลรายงานไม่สำเร็จ กรุณาโหลดสถานะล่าสุดแล้วลองอีกครั้ง'
}

const MISSING = 'ยังไม่มีข้อมูล'

// แสดงเฉพาะผู้ส่งและผลตรวจขั้นที่ปรึกษาที่เก็บกับฉบับนั้น ไม่ยืมค่าจากฉบับอื่นหรือผู้ใช้ปัจจุบัน
function ReportVersionActors({ version }: { version: StudentReportHistoryVersion }) {
  const reviewedAt = version.advisorReview?.reviewedAt
  return (
    <>
      <p>ผู้ส่ง: {version.submittedByName ?? MISSING}</p>
      {version.status === 'awaiting_advisor' ? <p>ผู้ตรวจ (ที่ปรึกษา): ยังไม่ได้ตรวจฉบับนี้</p> : (
        <p>
          ผู้ตรวจ (ที่ปรึกษา): {version.advisorReview?.reviewedByName ?? MISSING}{' · '}
          ตรวจเมื่อ: {reviewedAt ? <time dateTime={reviewedAt}>{reportTime.format(new Date(reviewedAt))}</time> : MISSING}
        </p>
      )}
    </>
  )
}

const reportTones: Record<StudentReportHistoryVersion['status'], Tone> = {
  awaiting_advisor: 'wait', changes_requested: 'bad', advisor_approved: 'ok',
}

const sentIcons: Record<StudentReportHistoryVersion['status'], IconName> = {
  awaiting_advisor: 'clock', changes_requested: 'alert', advisor_approved: 'check',
}

function ReportVersionHistory({ projectId, roundNumber, initialPage }: {
  projectId: string
  roundNumber: ReportRound
  initialPage: ReportHistoryPage
}) {
  const [page, setPage] = useState(initialPage)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [downloading, setDownloading] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const request = useRef<AbortController | null>(null)
  const download = useRef<AbortController | null>(null)

  useEffect(() => () => {
    request.current?.abort()
    download.current?.abort()
  }, [])

  // แยกสถานะ session จากข้อความ เพื่อให้ลิงก์เข้าสู่ระบบไม่ผูกกับถ้อยคำที่แสดง
  function showError(cause: unknown) {
    setError(cause === null ? '' : historyErrorMessage(cause))
    setSessionExpired(cause !== null && apiStatus(cause) === 401)
  }

  async function downloadVersion(versionNumber: number, kind: StudentReportFileKind) {
    if (download.current) return
    const controller = new AbortController()
    download.current = controller
    setDownloading(versionNumber + ':' + kind)
    showError(null)
    setNotice('')
    try {
      const file = await downloadStudentReportPdf(projectId, roundNumber, versionNumber, kind, controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setNotice('เริ่มดาวน์โหลด' + (kind === 'signed' ? 'ฉบับรับรอง' : 'ต้นฉบับ') + ' รุ่นที่ ' + versionNumber + ' แล้ว')
    } catch (error: unknown) {
      if (!controller.signal.aborted) showError(error)
    } finally {
      if (!controller.signal.aborted) {
        download.current = null
        setDownloading(null)
      }
    }
  }

  async function loadOlder() {
    if (request.current || page.nextCursor === null) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    showError(null)
    try {
      const older = await listStudentReportHistory(projectId, roundNumber, page.nextCursor, controller.signal)
      if (!controller.signal.aborted) {
        setPage((current) => ({ ...older, versions: [...current.versions, ...older.versions] }))
      }
    } catch (error: unknown) {
      if (!controller.signal.aborted) showError(error)
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setLoading(false)
      }
    }
  }

  return (
    <Card title="ทุกฉบับของรอบนี้">
      <Rows>
        {page.versions.map((version) => (
          <Row key={version.versionNumber} title={`ฉบับ ${version.versionNumber}`}
            note={<time dateTime={version.submittedAt}>{reportTime.format(new Date(version.submittedAt))}</time>}
            tag={studentReportStatusLabels[version.status]} tone={reportTones[version.status]}
            action={version.files && (
              <>
                <button type="button" className={styles.secondaryButton}
                  aria-label={`ดาวน์โหลดต้นฉบับรอบที่ ${roundNumber} ฉบับที่ ${version.versionNumber}`}
                  disabled={downloading !== null} onClick={() => downloadVersion(version.versionNumber, 'original')}>
                  {downloading === version.versionNumber + ':original' ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด'}
                </button>
                {version.files.hasSignedPdf && version.files.signedPdfBytes !== null && (
                  <button type="button" className={styles.secondaryButton}
                    aria-label={`ดาวน์โหลดฉบับรับรองรอบที่ ${roundNumber} ฉบับที่ ${version.versionNumber}`}
                    disabled={downloading !== null} onClick={() => downloadVersion(version.versionNumber, 'signed')}>
                    {downloading === version.versionNumber + ':signed' ? 'กำลังดาวน์โหลด…' : 'ฉบับรับรอง'}
                  </button>
                )}
              </>
            )}>
            <details open={version.versionNumber === page.versions[0].versionNumber}>
              <summary>รายละเอียดฉบับ {version.versionNumber}</summary>
              <ReportVersionActors version={version} />
              <ReportReceiptDetails receipt={version.receipt} sourceRound={roundNumber} />
              {version.advisorFeedback && <p className={styles.feedback}>{version.advisorFeedback}</p>}
              {version.files ? (
                <p className={styles.fileNote}>ต้นฉบับ {formatPdfSize(version.files.pdfBytes)} · {
                  version.files.hasSignedPdf && version.files.signedPdfBytes !== null
                    ? 'ฉบับรับรอง ' + formatPdfSize(version.files.signedPdfBytes) : 'ยังไม่มีฉบับรับรอง'}</p>
              ) : <p className={styles.fileNote}>ยังไม่มีข้อมูลไฟล์ของฉบับนี้ กรุณาโหลดสถานะล่าสุดเพื่อตรวจสอบ</p>}
            </details>
          </Row>
        ))}
      </Rows>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      {page.nextCursor !== null && (
        <button type="button" className={styles.secondaryButton} onClick={loadOlder} disabled={loading}>
          {loading ? 'กำลังโหลด…' : 'ดูฉบับก่อนหน้า'}
        </button>
      )}
    </Card>
  )
}

function ReportPanel({ projectId, roundNumber, forms }: { projectId: string; roundNumber: ReportRound; forms: ReactNode }) {
  const [history, setHistory] = useState<ReportHistoryPage | null>(null)
  const report = history?.versions[0] ?? null
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'unauthenticated'>('loading')
  const [refresh, setRefresh] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // ข้อความที่พิมพ์ค้างไว้ก่อนโหลดสถานะใหม่ ใช้เติมกลับลงฟอร์ม
  const [draft, setDraft] = useState<{ progressSummary: string; nextSteps: string } | null>(null)
  const formElement = useRef<HTMLFormElement>(null)
  const pendingSubmission = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listStudentReportHistory(projectId, roundNumber, null, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return
        setHistory(result)
        setStatus('ready')
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        setStatus(apiStatus(error) === 401 ? 'unauthenticated' : 'error')
      },
    )
    return () => controller.abort()
  }, [projectId, roundNumber, refresh])

  useEffect(() => () => pendingSubmission.current?.abort(), [])

  const receiving = history?.receiving
  // ฟอร์มเปิดเมื่อสถานะรายงานส่งได้และช่วงรับอนุญาต server ตรวจเวลาและสิทธิ์ซ้ำตอนรับจริง
  const accepting = receiving?.next ? describeReceiving(receiving.next, roundNumber).accepting : true
  const canSubmit = status === 'ready' && accepting && (report === null || report.status === 'changes_requested')

  function reloadStatus(sent = false) {
    // อ่านจากช่องโดยตรง เพราะระหว่างส่งช่องถูกปิดไว้และ FormData จะไม่มีค่า
    const typed = (name: string) => formElement.current?.querySelector<HTMLTextAreaElement>(`textarea[name="${name}"]`)?.value ?? ''
    setDraft(!sent && formElement.current ? { progressSummary: typed('progressSummary'), nextSteps: typed('nextSteps') } : null)
    setFile(null)
    setStatus('loading')
    setRefresh((current) => current + 1)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit || pendingSubmission.current) return
    const fileError = getReportPdfInputError(file)
    if (!file || fileError) {
      setError(fileError ?? 'กรุณาเลือกไฟล์ PDF')
      return
    }

    const form = new FormData(event.currentTarget)
    let progress: ReportProgress
    try {
      progress = readReportProgress({
        progressSummary: form.get('progressSummary'),
        nextSteps: form.get('nextSteps'),
      })
    } catch {
      setError('กรุณากรอกข้อมูลสำคัญทั้งสองช่อง ช่องละ 1–2,000 ตัวอักษร')
      return
    }

    const controller = new AbortController()
    pendingSubmission.current = controller
    setSending(true)
    setError('')
    setNotice('')
    try {
      const version = await submitStudentReport(projectId, report?.versionNumber ?? null, file, controller.signal, progress, roundNumber)
      if (controller.signal.aborted) return
      setNotice(`ส่งรายงานรุ่นที่ ${version} แล้ว`)
      reloadStatus(true)
    } catch (error) {
      if (controller.signal.aborted) return
      setError(submissionMessage(error))
      // โหลดใหม่เฉพาะเมื่อสถานะหรือสิทธิ์เปลี่ยน กรณีอื่นคงฟอร์มและไฟล์ไว้ให้ลองส่งอีกครั้ง
      if ([403, 404, 409].includes(apiStatus(error) ?? 0)) reloadStatus()
    } finally {
      if (!controller.signal.aborted) {
        pendingSubmission.current = null
        setSending(false)
      }
    }
  }

  const sentMessage = report && {
    awaiting_advisor: 'รอที่ปรึกษาตรวจ', changes_requested: 'ที่ปรึกษาส่งกลับให้แก้ไข', advisor_approved: 'ที่ปรึกษารับรองแล้ว',
  }[report.status]
  const quoted = history?.versions.find((version) => version.advisorFeedback)
  const closesAt = receiving?.next?.decision === 'window' ? receiving.next.closesAt : null
  const receivingStatus = receiving && <ReportReceivingStatus receiving={receiving} roundNumber={roundNumber} />

  return (
    <>
      <aside className={styles.reportAside} aria-label={`ข้อมูลประกอบรายงานรอบที่ ${roundNumber}`}>
        <Image src={projectWork} alt="" sizes="320px" priority />
        {status === 'ready' && (
          <>
            {quoted && (
              <figure>
                <figcaption>{quoted === report ? 'ข้อความจากที่ปรึกษา' : `ข้อความของฉบับ ${quoted.versionNumber}`}</figcaption>
                <blockquote>{quoted.advisorFeedback}</blockquote>
              </figure>
            )}
            {closesAt && <p className={styles.dueChip}><AppIcon name="calendar" /><span>ปิดรับ <time dateTime={closesAt}>{formatReportTime(closesAt)}</time></span></p>}
            {history?.dueOn && <p>กำหนดส่งตามปฏิทินรายวิชา <time dateTime={history.dueOn}>
              {reportDeadlineDate.format(new Date(history.dueOn + 'T00:00:00Z'))}
            </time></p>}
            {!history?.dueOn && !closesAt && <p>ยังไม่ได้ระบุกำหนดส่งสำหรับรอบนี้</p>}
            {accepting && receivingStatus}
            {report && history && (
              <details className={styles.fold}>
                <summary><AppIcon name="documents" />ฉบับที่ส่งแล้ว<AppIcon name="chevronDown" /></summary>
                <ReportVersionHistory projectId={projectId} roundNumber={roundNumber} initialPage={history} />
              </details>
            )}
          </>
        )}
        {forms && (
          <details className={styles.fold}>
            <summary><AppIcon name="book" />แบบฟอร์ม Word<AppIcon name="chevronDown" /></summary>
            {forms}
          </details>
        )}
      </aside>

      <section className={styles.reportMain} aria-labelledby="student-report-status">
        <h2 id="student-report-status" className="visually-hidden">สถานะรายงานรอบที่ {roundNumber}</h2>
        {notice && <p role="status" className={styles.sent}>{notice}</p>}
        {!canSubmit && error && <p role="alert" className={styles.error}>{error}</p>}
        {status === 'loading' && <p role="status">กำลังโหลดสถานะรายงาน…</p>}
        {status === 'error' && <p role="alert">โหลดสถานะรายงานไม่สำเร็จ</p>}
        {status === 'unauthenticated' && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
        {status === 'ready' && !accepting && receivingStatus}
        {canSubmit && (
          <form ref={formElement} className={`${styles.form} ${styles.taskForm}`} onSubmit={handleSubmit}>
            <label htmlFor="student-report-progress">สรุปผลการดำเนินงาน</label>
            <textarea
              id="student-report-progress" name="progressSummary" rows={4} maxLength={4000}
              defaultValue={draft?.progressSummary ?? report?.progress?.progressSummary} disabled={sending} required
              aria-describedby="student-report-progress-help"
            />
            <label htmlFor="student-report-next-steps">งานที่จะทำต่อ</label>
            <textarea
              id="student-report-next-steps" name="nextSteps" rows={4} maxLength={4000}
              defaultValue={draft?.nextSteps ?? report?.progress?.nextSteps} disabled={sending} required
              aria-describedby="student-report-progress-help"
            />
            <small id="student-report-progress-help">กรอกทั้งสองช่อง ช่องละ 1–2,000 ตัวอักษร</small>
            <label htmlFor="student-report-pdf">แนบรายงาน</label>
            <small id="student-report-pdf-help">รวม ENG.P.01 และ ENG.P.02 เป็น PDF ไฟล์เดียว ไม่เกิน 5 MiB</small>
            <FileDrop
              id="student-report-pdf" aria-describedby="student-report-pdf-help" disabled={sending} required
              onChange={(event) => {
                setFile(event.currentTarget.files?.[0] ?? null)
                setError('')
                setNotice('')
              }}
            />
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <SessionExpiredLink message={error} />
            <button type="submit" className={styles.primaryButton} disabled={sending || !file}>
              {sending ? 'กำลังส่งรายงาน…' : report ? 'ส่งฉบับแก้ไข' : 'ส่งให้ที่ปรึกษา'}
              {!sending && <AppIcon name="arrowRight" />}
            </button>
          </form>
        )}
        {status === 'ready' && !canSubmit && (report ? (
          <>
            {!notice && <p className={styles.sent} data-tone={reportTones[report.status]}>
              <AppIcon name={sentIcons[report.status]} />
              ส่งรายงานรอบ {roundNumber} ฉบับ {report.versionNumber} แล้ว {sentMessage}
            </p>}
            <ReportProgressDetails progress={report.progress} />
          </>
        ) : <p>ยังไม่มีรายงานสำหรับรอบนี้</p>)}
        {status !== 'loading' && status !== 'unauthenticated' && (
          <button type="button" className={styles.secondaryButton} onClick={() => reloadStatus()} disabled={sending}>
            โหลดสถานะล่าสุด
          </button>
        )}
      </section>
    </>
  )
}

export default function StudentReportWorkspace({ initialRound = 1, initialProject = '' }: { initialRound?: ReportRound; initialProject?: string }) {
  const [page, setPage] = useState<ProjectPage | null>(null)
  const [after, setAfter] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [roundNumber, setRoundNumber] = useState<ReportRound>(initialRound)
  const [error, setError] = useState<'unauthenticated' | 'forbidden' | 'failed' | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    listStudentReportProjects(after, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return
        setPage(result)
        // โครงงานจากลิงก์ใช้ได้เฉพาะเมื่ออยู่ในรายการที่บัญชีนี้มีสิทธิ์
        setSelectedId((result.projects.find((project) => project.projectId === initialProject) ?? result.projects[0])?.projectId ?? '')
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        const status = apiStatus(error)
        setError(status === 401 ? 'unauthenticated' : status === 403 ? 'forbidden' : 'failed')
      },
    )
    return () => controller.abort()
  }, [after, retry, initialProject])

  function changePage(cursor: string | null) {
    setPage(null)
    setError(null)
    setAfter(cursor)
  }

  const selectedProject = page?.projects.find((project) => project.projectId === selectedId)

  return (
    <section>
      {!selectedProject && <PageHead title="ส่งรายงานโครงงาน" />}
      <div className={styles.reportGrid}>
        {error === 'unauthenticated' && <p>กรุณา<a href="/">เข้าสู่ระบบ</a>เพื่อดูโครงงานของคุณ</p>}
        {error === 'forbidden' && <p role="alert">หน้านี้สำหรับบัญชีนักศึกษาในโครงงาน</p>}
        {error === 'failed' && (
          <>
            <p role="alert">โหลดรายการโครงงานไม่สำเร็จ</p>
            <button type="button" className={styles.secondaryButton} onClick={() => {
              setError(null)
              setRetry((value) => value + 1)
            }}>
              โหลดใหม่
            </button>
          </>
        )}
        {!page && !error && <p role="status">กำลังโหลดโครงงาน…</p>}
        {page && page.projects.length === 0 && <p>ไม่พบโครงงานที่คุณเข้าถึงได้</p>}
        {page && page.projects.length > 0 && (
          <div className={styles.reportPickers}>
            <h1>ส่งรายงานรอบ {roundNumber}</h1>
            {selectedProject && <p><AppIcon name="folder" />{selectedProject.groupLabel} · {selectedProject.courseCode} เทอม {selectedProject.termCode}/{selectedProject.academicYear}</p>}
            {/* ตัวเลือกอยู่นอกส่วนที่โหลดใหม่ตามรอบ จึงไม่เสียโฟกัสเมื่อเปลี่ยนรอบ */}
            <details className={styles.switcher}>
              <summary>{page.projects.length > 1 ? 'เปลี่ยนรอบหรือโครงงาน' : 'เปลี่ยนรอบ'}</summary>
              {selectedProject && <ReportRoundPicker roundNumber={roundNumber} onChange={setRoundNumber} />}
              <div className={styles.projectPicker}>
                <label htmlFor="student-report-project">โครงงาน</label>
                <select id="student-report-project" value={selectedId} onChange={(event) => setSelectedId(event.currentTarget.value)}>
                  {page.projects.map((project) => (
                    <option key={project.projectId} value={project.projectId}>
                      {project.groupLabel} · {project.courseCode} · เทอม {project.termCode}/{project.academicYear}
                    </option>
                  ))}
                </select>
              </div>
            </details>
          </div>
        )}
        {page && (after !== null || page.nextCursor !== null) && (
          <div className={styles.actions}>
            {after !== null && (
              <button type="button" className={styles.secondaryButton} onClick={() => changePage(null)}>
                กลับหน้าแรก
              </button>
            )}
            {page.nextCursor !== null && (
              <button type="button" className={styles.secondaryButton} onClick={() => changePage(page.nextCursor)}>
                โครงงานหน้าถัดไป
              </button>
            )}
          </div>
        )}
        {selectedProject && (
          <ReportPanel key={`${selectedId}:${roundNumber}`} projectId={selectedId} roundNumber={roundNumber}
            forms={<CourseFormDownloads course={selectedProject} purpose="report" />} />
        )}
      </div>
    </section>
  )
}
