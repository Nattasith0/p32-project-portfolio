'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthApiError } from '../../api/authApi'
import {
  cancelReportException, grantReportException, listAdvisorReportExceptions, ReportExceptionError, setReportExceptionExpiry,
} from '../../api/reportExceptionApi'
import type { ExceptionProject, ExceptionRound, GrantedException } from '../../api/reportExceptionApi'
import { formatReportTime, fromBangkokInput } from '../../api/reportReceipt'
import type { ExceptionState } from '../../api/reportReceipt'
import { studentReportStatusLabels } from './reportDisplay'
import styles from './ReportWorkspace.module.css'

type Page = Awaited<ReturnType<typeof listAdvisorReportExceptions>>
// คำขอหนึ่งรายการ พร้อมข้อความเมื่อสำเร็จ
type Action = { run: (signal: AbortSignal) => Promise<void>; done: string }
type RoundProps = {
  project: ExceptionProject
  round: ExceptionRound
  saving: boolean
  onAction: (action: Action) => void
  onInvalid: (message: string) => void
}

const stateLabels: Record<ExceptionState, string> = {
  pending: 'รอนักศึกษาส่ง',
  used: 'ใช้แล้ว',
  cancelled: 'ยกเลิกแล้ว',
  expired: 'หมดอายุแล้ว ยังไม่ได้ใช้',
  needs_expiry: 'ยังใช้ไม่ได้ เพราะไม่มีข้อมูลวันหมดอายุ',
  decider_inactive: 'ใช้ไม่ได้ ผู้พิจารณาไม่ได้เป็นที่ปรึกษาปัจจุบัน',
}

const FAILURE_MESSAGES: Record<string, string> = {
  REPORT_EXCEPTION_EXISTS: 'มีข้อยกเว้นของรายการนี้ที่ยังไม่ถูกใช้แล้ว',
  REPORT_EXCEPTION_NOT_AVAILABLE: 'บันทึกข้อยกเว้นได้หลังช่วงรับรอบ 3 ปิดแล้ว',
  REPORT_EXCEPTION_NOT_ELIGIBLE: 'สถานะรายงานเปลี่ยนแล้ว รายการนี้ส่งไม่ได้ตามสถานะปัจจุบัน',
  REPORT_EXCEPTION_EXPIRY_PAST: 'วันหมดอายุต้องยังมาไม่ถึง',
  REPORT_EXCEPTION_USED: 'ข้อยกเว้นนี้ถูกใช้ส่งรายงานแล้ว',
  REPORT_EXCEPTION_CANCELLED: 'ข้อยกเว้นนี้ถูกยกเลิกแล้ว',
  REPORT_EXCEPTION_EXPIRED: 'ข้อยกเว้นนี้หมดอายุแล้ว',
  REPORT_EXCEPTION_EXPIRY_SET: 'ข้อยกเว้นนี้กำหนดวันหมดอายุไว้แล้ว',
  REPORT_EXCEPTION_NOT_DECIDER: 'ผู้พิจารณาเดิมเท่านั้นที่กำหนดวันหมดอายุได้',
}

function statusOf(error: unknown) {
  return error instanceof ReportExceptionError || error instanceof AuthApiError ? error.status : null
}

function errorMessage(error: unknown) {
  if (error instanceof ReportExceptionError && error.code && FAILURE_MESSAGES[error.code]) return FAILURE_MESSAGES[error.code]
  const status = statusOf(error)
  if (status === 400) return 'กรุณาตรวจข้อมูลข้อยกเว้นให้ครบถูกต้อง'
  if (status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
  if (status === 403 || status === 404) return 'ไม่พบโครงงานที่คุณมีสิทธิ์พิจารณา สิทธิ์อาจเปลี่ยนไป'
  return 'ยืนยันผลไม่ได้ กรุณาโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง'
}

// โหลดรายการไม่สำเร็จยังไม่มีการบันทึกใด จึงไม่ใช้ข้อความ "ยืนยันผลไม่ได้"
function loadErrorMessage(error: unknown) {
  return [401, 403, 404].includes(statusOf(error) ?? 0)
    ? errorMessage(error) : 'โหลดรายการข้อยกเว้นไม่สำเร็จ กรุณาโหลดข้อยกเว้นล่าสุดอีกครั้ง'
}

const itemLabel = (baseVersion: number) => baseVersion === 0 ? 'ฉบับแรก' : `ฉบับแก้ของฉบับ ${baseVersion}`

const readForm = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault()
  const data = new FormData(event.currentTarget)
  return (name: string) => String(data.get(name) ?? '')
}

function ExceptionRecord({ project, round, record, saving, onAction, onInvalid }: RoundProps & { record: GrantedException }) {
  const id = `exception-${record.exceptionId}`
  const name = `${project.groupLabel} รอบ ${round.roundNumber}`

  function cancel(event: FormEvent<HTMLFormElement>) {
    const reason = readForm(event)('reason')
    if (!reason.trim()) return onInvalid('กรุณาระบุเหตุผลที่ยกเลิก')
    onAction({
      run: (signal) => cancelReportException(project.projectId, round.roundNumber, record.exceptionId, reason, signal),
      done: `ยกเลิกข้อยกเว้นของ ${name} แล้ว`,
    })
  }

  function setExpiry(event: FormEvent<HTMLFormElement>) {
    const expiresAt = fromBangkokInput(readForm(event)('expires'))
    if (expiresAt === null) return onInvalid('กรุณาระบุวันเวลาหมดอายุ')
    onAction({
      run: (signal) => setReportExceptionExpiry(project.projectId, round.roundNumber, record.exceptionId, expiresAt, signal),
      done: `บันทึกวันหมดอายุของ ${name} แล้ว`,
    })
  }

  return (
    <li>
      <strong>{itemLabel(record.baseVersion)} · {stateLabels[record.state]}</strong>
      <br />ผู้พิจารณา: {record.decidedByName} · {formatReportTime(record.decidedAt)}
      <br />เหตุผล: {record.reason}
      <br />ขอบเขต: {record.scope}
      <br />หมดอายุ: {record.expiresAt === null ? 'ไม่มีข้อมูลวันหมดอายุ' : formatReportTime(record.expiresAt)}
      {record.expirySetByName && record.expirySetAt !== record.decidedAt && (
        <><br />กำหนดวันหมดอายุภายหลังโดย {record.expirySetByName} · {formatReportTime(record.expirySetAt)}</>
      )}
      {record.usedVersion !== null && (
        <><br />ใช้กับฉบับ {record.usedVersion} โดย {record.usedByName} · {formatReportTime(record.usedAt)}</>
      )}
      {record.cancelledAt !== null && (
        <><br />ยกเลิกโดย {record.cancelledByName} · {formatReportTime(record.cancelledAt)}<br />เหตุผลที่ยกเลิก: {record.cancelReason}</>
      )}
      {record.canSetExpiry && (
        <form className={styles.form} noValidate onSubmit={setExpiry}>
          <label htmlFor={id + '-expires'}>กำหนดวันหมดอายุ (เวลาไทย)</label>
          <input className={styles.dateInput} id={id + '-expires'} name="expires" type="datetime-local" required disabled={saving} />
          <button type="submit" className={styles.primaryButton} disabled={saving}>บันทึกวันหมดอายุ</button>
        </form>
      )}
      {record.canCancel && (
        <details>
          <summary>ยกเลิกข้อยกเว้นนี้</summary>
          <form className={styles.form} noValidate onSubmit={cancel}>
            <label htmlFor={id + '-cancel'}>เหตุผลที่ยกเลิก</label>
            <textarea id={id + '-cancel'} name="reason" rows={2} maxLength={4000} required disabled={saving} />
            <button type="submit" className={styles.secondaryButton} disabled={saving}>ยืนยันยกเลิกข้อยกเว้น</button>
          </form>
        </details>
      )}
    </li>
  )
}

function RoundException(props: RoundProps) {
  const { project, round, saving, onAction, onInvalid } = props
  const base = round.eligibleBaseVersion
  const waiting = round.exceptions.some((record) =>
    record.baseVersion === base && (record.state === 'pending' || record.state === 'needs_expiry'))
  const id = `exception-${round.roundNumber}`

  function grant(event: FormEvent<HTMLFormElement>) {
    const read = readForm(event)
    const [reason, scope, expiresAt] = [read('reason'), read('scope'), fromBangkokInput(read('expires'))]
    if (base === null) return
    if (!reason.trim() || !scope.trim() || expiresAt === null) return onInvalid('กรุณาระบุเหตุผล ขอบเขต และวันเวลาหมดอายุ')
    onAction({
      run: (signal) => grantReportException(project.projectId, round.roundNumber, { baseVersion: base, reason, scope, expiresAt }, signal),
      done: `บันทึกข้อยกเว้นของ ${project.groupLabel} รอบ ${round.roundNumber} แล้ว`,
    })
  }

  return (
    <section className={styles.exceptionRound} aria-label={`รายงานรอบที่ ${round.roundNumber}`}>
      <h3>รายงานรอบที่ {round.roundNumber}</h3>
      <p>{round.versionNumber === null || round.status === null
        ? 'ยังไม่เคยส่ง' : `ฉบับล่าสุด ${round.versionNumber} · ${studentReportStatusLabels[round.status]}`}</p>
      {round.exceptions.length > 0 && (
        <ul>
          {round.exceptions.map((record) => <ExceptionRecord key={record.exceptionId} {...props} record={record} />)}
        </ul>
      )}
      {project.roundThreeClosed && base !== null && !waiting && (
        <form className={styles.form} noValidate onSubmit={grant}>
          <label htmlFor={id + '-reason'}>เหตุผลที่รับหลังปิดรอบ 3 ({itemLabel(base)})</label>
          <textarea id={id + '-reason'} name="reason" rows={3} maxLength={4000} required disabled={saving} />
          <label htmlFor={id + '-scope'}>ขอบเขตที่อนุญาต</label>
          <textarea id={id + '-scope'} name="scope" rows={2} maxLength={4000} required disabled={saving} />
          <label htmlFor={id + '-expires'}>ใช้ได้จนถึง (เวลาไทย)</label>
          <input className={styles.dateInput} id={id + '-expires'} name="expires" type="datetime-local" required disabled={saving} />
          <small>อนุญาตรอบ {round.roundNumber} {itemLabel(base)} ได้หนึ่งครั้ง ต้องส่งก่อนเวลาหมดอายุ ข้อความช่องละ 1–2,000 ตัวอักษร</small>
          <button type="submit" className={styles.primaryButton} disabled={saving}>
            {saving ? 'กำลังบันทึก…' : `บันทึกข้อยกเว้นรอบ ${round.roundNumber}`}
          </button>
        </form>
      )}
    </section>
  )
}

export default function AdvisorReportExceptions() {
  const [page, setPage] = useState<Page | null>(null)
  const [after, setAfter] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [failure, setFailure] = useState<unknown>(null)
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listAdvisorReportExceptions(after, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return
        setPage(result)
        setSelectedId((current) => result.projects.some((project) => project.projectId === current)
          ? current : result.projects[0]?.projectId ?? '')
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        setPage(null)
        setFailure(error)
      },
    )
    return () => controller.abort()
  }, [after, attempt])

  useEffect(() => () => pending.current?.abort(), [])

  function cancelSave() {
    pending.current?.abort()
    pending.current = null
    setSaving(false)
  }

  function load(cursor: string | null, keepMessage = false) {
    cancelSave()
    setPage(null)
    setFailure(null)
    if (!keepMessage) {
      setMessage('')
      setNotice('')
    }
    setAfter(cursor)
    setAttempt((value) => value + 1)
  }

  async function perform({ run, done }: Action) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setSaving(true)
    setMessage('')
    setNotice('')
    try {
      await run(controller.signal)
      if (controller.signal.aborted) return
      setNotice(done)
      load(after, true)
    } catch (error) {
      if (controller.signal.aborted) return
      setMessage(errorMessage(error))
      if (statusOf(error) === 401) {
        setPage(null)
        setFailure(error)
      } else if (error instanceof ReportExceptionError && error.status !== 400 && error.code !== 'REPORT_EXCEPTION_EXPIRY_PAST') {
        // สถานะหรือสิทธิ์เปลี่ยน ไม่ปล่อยฟอร์มเดิมค้างบนจอ ส่วนข้อมูลกรอกผิดคงฟอร์มไว้ให้แก้
        load(after, true)
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setSaving(false)
      }
    }
  }

  const selected = page?.projects.find((project) => project.projectId === selectedId)

  return (
    <section className="welcome-card" aria-labelledby="report-exceptions-title">
      <h2 id="report-exceptions-title">ข้อยกเว้นรับรายงานหลังปิดรอบ 3</h2>
      <p className="welcome-card__description">พิจารณาเป็นรายฉบับสำหรับโครงงานที่คุณเป็นที่ปรึกษา การบันทึกไม่เปิดรอบรายงานเพิ่ม</p>
      <div className={styles.workspace}>
        {notice && <p role="status">{notice}</p>}
        {message && <p role="alert" className={styles.error}>{message}</p>}
        {failure !== null && !message && <p role="alert" className={styles.error}>{loadErrorMessage(failure)}</p>}
        {statusOf(failure) === 401 && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
        {!page && failure === null && <p role="status">กำลังโหลดโครงงานในความดูแล…</p>}
        {page && page.projects.length === 0 && <p>ไม่มีโครงงานที่คุณเป็นที่ปรึกษา</p>}
        {page && page.projects.length > 0 && (
          <div className={styles.projectPicker}>
            <label htmlFor="report-exception-project">โครงงานที่พิจารณาข้อยกเว้น</label>
            <select id="report-exception-project" value={selectedId} onChange={(event) => {
              cancelSave()
              setSelectedId(event.currentTarget.value)
              setMessage('')
              setNotice('')
            }}>
              {page.projects.map((project) => (
                <option key={project.projectId} value={project.projectId}>
                  {project.groupLabel} · {project.courseCode} · เทอม {project.termCode}/{project.academicYear}
                </option>
              ))}
            </select>
          </div>
        )}
        {selected && !selected.roundThreeClosed && (
          <p>ช่วงรับรอบ 3 ของรายวิชานี้ยังไม่ปิด จึงยังบันทึกข้อยกเว้นไม่ได้</p>
        )}
        {selected && selected.rounds.map((round) => (
          <RoundException key={`${selected.projectId}:${round.roundNumber}:${round.versionNumber ?? 0}`}
            project={selected} round={round} saving={saving} onAction={perform}
            onInvalid={(text) => { setNotice(''); setMessage(text) }} />
        ))}
        {(page || failure !== null) && statusOf(failure) !== 401 && (
          <div className={styles.actions}>
            <button type="button" className={styles.secondaryButton} onClick={() => load(after)}>โหลดข้อยกเว้นล่าสุด</button>
            {after !== null && <button type="button" className={styles.secondaryButton} onClick={() => load(null)}>โครงงานหน้าแรก</button>}
            {page && page.nextCursor !== null && (
              <button type="button" className={styles.secondaryButton} onClick={() => load(page.nextCursor)}>โครงงานชุดถัดไป</button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
