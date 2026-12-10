'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthApiError } from '../../api/authApi'
import { findWindowConflicts, fromBangkokInput, toBangkokInput } from '../../api/reportReceipt'
import type { ReceivingWindow } from '../../api/reportReceipt'
import { listReportWindows, ReportWindowError, saveReportWindow } from '../../api/reportWindowApi'
import { ReportWindowSummary } from '../reports/ReportReceivingStatus'
import styles from '../reports/ReportWorkspace.module.css'
import courseStyles from './CourseAnnouncements.module.css'

type Page = Awaited<ReturnType<typeof listReportWindows>>

function statusOf(error: unknown) {
  return error instanceof ReportWindowError || error instanceof AuthApiError ? error.status : null
}

function errorMessage(error: unknown) {
  if (error instanceof ReportWindowError) {
    if (error.code === 'REPORT_WINDOW_ORDER') return 'เวลาปิดต้องอยู่หลังเวลาเปิด'
    if (error.code === 'REPORT_WINDOW_CHANGED') return 'ช่วงรับถูกแก้ไปแล้ว โหลดค่าล่าสุดให้ กรุณาตรวจก่อนบันทึกอีกครั้ง'
    if (error.code === 'REPORT_WINDOW_ALREADY_CLOSED') return 'ช่วงรับนี้ปิดแล้ว จึงแก้เวลาไม่ได้'
    if (error.code === 'REPORT_WINDOW_SEQUENCE') return 'ช่วงรับต้องเรียงรอบ 1 → 2 → 3 และไม่ซ้อนกัน รอบถัดไปเปิดได้ตั้งแต่เวลาปิดของรอบก่อน'
    if (error.code === 'REPORT_WINDOW_CLOSE_IN_PAST') return 'เวลาปิดต้องยังมาไม่ถึง'
  }
  const status = statusOf(error)
  if (status === 400) return 'กรุณาตรวจวันเวลาเปิดและปิดให้ครบถูกต้อง'
  if (status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
  if (status === 403 || status === 404) return 'ไม่พบช่วงรับที่คุณเข้าถึงได้ หรือสิทธิ์รายวิชาเปลี่ยนไป'
  return 'ดำเนินการไม่สำเร็จ กรุณาโหลดค่าล่าสุดก่อนลองอีกครั้ง'
}

function WindowForm({ window, saving, onSave }: {
  window: ReceivingWindow
  saving: boolean
  onSave: (event: FormEvent<HTMLFormElement>, window: ReceivingWindow) => void
}) {
  const opens = toBangkokInput(window.opensAt)
  const closes = toBangkokInput(window.closesAt)
  const id = `report-window-${window.roundNumber}`
  return (
    <form className={`${styles.form} ${courseStyles.editor} ${courseStyles.windowForm}`} noValidate onSubmit={(event) => onSave(event, window)}>
      <label htmlFor={id + '-opens'}>เวลาเปิดรับรอบ {window.roundNumber} (เวลาไทย)</label>
      <input className={courseStyles.titleInput} id={id + '-opens'} name="opens" type="datetime-local"
        step={opens.length > 16 ? 1 : 60} defaultValue={opens} required disabled={saving} />
      {window.state === 'open' && <small>กำลังเปิดรับ แก้ได้จนกว่าจะปิด หลักฐานของฉบับที่ส่งแล้วคงเวลาเดิม</small>}
      <label htmlFor={id + '-closes'}>เวลาปิดรับรอบ {window.roundNumber} (เวลาไทย)</label>
      <input className={courseStyles.titleInput} id={id + '-closes'} name="closes" type="datetime-local"
        step={closes.length > 16 ? 1 : 60} defaultValue={closes} required disabled={saving} />
      <button type="submit" className={styles.primaryButton} disabled={saving}>
        {saving ? 'กำลังบันทึก…' : `บันทึกช่วงรับรอบ ${window.roundNumber}`}
      </button>
    </form>
  )
}

// ผู้เรียกใส่ key ตามรายวิชา การสลับรายวิชาจึงยกเลิกคำขอค้างและล้างข้อความเดิม
export default function ReportWindowSettings({ offeringId }: { offeringId: string }) {
  const [page, setPage] = useState<Page | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [failure, setFailure] = useState<unknown>(null)
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listReportWindows(offeringId, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setPage(result) },
      (error: unknown) => {
        if (controller.signal.aborted) return
        setPage(null)
        setFailure(error)
      },
    )
    return () => controller.abort()
  }, [offeringId, attempt])

  useEffect(() => () => pending.current?.abort(), [])

  function load() {
    setPage(null)
    setFailure(null)
    setAttempt((value) => value + 1)
  }

  async function save(event: FormEvent<HTMLFormElement>, window: ReceivingWindow) {
    event.preventDefault()
    if (pending.current) return
    const data = new FormData(event.currentTarget)
    // ค่าที่ไม่ได้แก้ส่งกลับตามเดิม เวลาเปิดที่ล็อกแล้วจึงไม่เปลี่ยนจากการปัดวินาที
    const read = (name: string, original: string | null) => {
      const value = data.get(name)
      return original !== null && value === toBangkokInput(original) ? original : fromBangkokInput(value)
    }
    const opensAt = read('opens', window.opensAt)
    const closesAt = read('closes', window.closesAt)
    setNotice('')
    if (opensAt === null || closesAt === null) {
      setMessage(`กรุณาระบุวันเวลาเปิดและปิดของรอบ ${window.roundNumber} ให้ครบ`)
      return
    }
    if (Date.parse(closesAt) <= Date.parse(opensAt)) {
      setMessage('เวลาปิดต้องอยู่หลังเวลาเปิด')
      return
    }
    const conflicts = findWindowConflicts(page?.rounds ?? [], window.roundNumber, opensAt, closesAt)
    if (conflicts.length > 0) {
      setMessage(`รอบ ${window.roundNumber} ซ้อนหรือผิดลำดับกับรอบ ${conflicts.join(', ')} ช่วงรับต้องเรียง 1 → 2 → 3 ` +
        'รอบถัดไปเปิดได้ตั้งแต่เวลาปิดของรอบก่อน')
      return
    }

    const controller = new AbortController()
    pending.current = controller
    setSaving(true)
    setMessage('')
    try {
      await saveReportWindow(offeringId, window.roundNumber, { opensAt, closesAt, revision: window.revision }, controller.signal)
      if (controller.signal.aborted) return
      setNotice(`บันทึกช่วงรับรอบ ${window.roundNumber} แล้ว`)
      load()
    } catch (error) {
      if (controller.signal.aborted) return
      setMessage(errorMessage(error))
      const status = statusOf(error)
      if (status === 401 || status === 403 || status === 404) {
        setPage(null)
        setFailure(error)
      } else if (status === 409) {
        load()
      }
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setSaving(false)
      }
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="report-window-title">
      <h2 id="report-window-title">ช่วงรับรายงาน 3 รอบ</h2>
      <p>ใช้ตัดสินการรับไฟล์จริง แยกจากวันกำหนดส่งในปฏิทิน รับตั้งแต่เวลาเปิดจนถึงก่อนเวลาปิด งานค้างและฉบับแก้ส่งผ่านช่วงรับของรอบหลังได้</p>
      <p>ช่วงรับต้องเรียงรอบ 1 → 2 → 3 และไม่ซ้อนกัน แก้ได้จนกว่าจะปิดรับ หลังรอบ 3 ปิดจะรับเฉพาะข้อยกเว้นจากที่ปรึกษา</p>
      {page?.rounds.some((window) => window.conflictsWith.length > 0) && (
        <p className={styles.error}>มีช่วงรับที่บันทึกไว้เดิมซ้อนหรือผิดลำดับ ระบบคงประวัติไว้ตามจริง ช่วงที่ยังไม่ปิดให้แก้ให้เรียงถูก</p>
      )}
      {notice && <p role="status">{notice}</p>}
      {message && <p role="alert" className={styles.error}>{message}</p>}
      {failure !== null && !message && <p role="alert" className={styles.error}>{errorMessage(failure)}</p>}
      {statusOf(failure) === 401 && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      {!page && failure === null && <p role="status">กำลังโหลดช่วงรับรายงาน…</p>}
      {page?.rounds.map((window) => (
        <div key={`${window.roundNumber}:${window.revision}`} className={styles.exceptionRound}>
          <p><ReportWindowSummary window={window} /></p>
          {page.canManage && window.state !== 'closed' && <WindowForm window={window} saving={saving} onSave={save} />}
        </div>
      ))}
      {(page || failure !== null) && statusOf(failure) !== 401 && (
        <button type="button" className={styles.secondaryButton} disabled={saving} onClick={() => {
          setMessage('')
          setNotice('')
          load()
        }}>โหลดช่วงรับล่าสุด</button>
      )}
    </section>
  )
}
