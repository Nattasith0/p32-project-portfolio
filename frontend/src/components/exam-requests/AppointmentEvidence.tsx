'use client'

import { useEffect, useRef, useState } from 'react'
import {
  downloadAppointmentPdf, ExamScheduleError, listAppointmentHistory, scheduleErrorMessage, type AppointmentHistory,
} from '../../api/examScheduleApi'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import { Row, Rows } from '../ui/Kit'

const dateTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

// หลักฐานแต่งตั้งของนักศึกษาสมาชิก: ฉบับปัจจุบันเป็นข้อมูลหลัก ฉบับที่ถูกแทนที่อยู่ในประวัติ
// currentRevision คือฉบับของกำหนดสอบที่การ์ดกำลังแสดง ผู้เรียกใส่ key ตามคำขอและฉบับเพื่อไม่ให้ข้อมูลเดิมค้าง
export default function AppointmentEvidence({ requestId, currentRevision }: { requestId: string; currentRevision: number }) {
  const [history, setHistory] = useState<AppointmentHistory | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [downloading, setDownloading] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [notice, setNotice] = useState('')
  const listing = useRef<AbortController | null>(null)
  const saving = useRef<AbortController | null>(null)

  function clearFailure() {
    setError('')
    setSessionExpired(false)
    setNotice('')
  }

  // 401/403/404 หมายถึงเปิดประวัติไม่ได้แล้ว จึงล้างรายการที่โหลดไว้และหยุดคำขอรายการที่ค้าง
  function showFailure(failure: unknown) {
    setError(scheduleErrorMessage(failure))
    setSessionExpired(failure instanceof ExamScheduleError && failure.status === 401)
    if (failure instanceof ExamScheduleError && [401, 403, 404].includes(failure.status)) {
      listing.current?.abort()
      listing.current = null
      setLoading(false)
      setHistory(null)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    listing.current = controller
    listAppointmentHistory(requestId, null, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setHistory(result) },
      (failure) => { if (!controller.signal.aborted) showFailure(failure) },
    ).finally(() => {
      if (!controller.signal.aborted) { listing.current = null; setLoading(false) }
    })
    return () => { controller.abort(); listing.current?.abort(); listing.current = null }
  }, [requestId, attempt])

  useEffect(() => () => saving.current?.abort(), [])

  function retry() {
    clearFailure()
    setLoading(true)
    setAttempt((value) => value + 1)
  }

  async function more() {
    if (listing.current || !history?.nextBefore) return
    const controller = new AbortController()
    listing.current = controller
    setLoading(true)
    clearFailure()
    try {
      const next = await listAppointmentHistory(requestId, history.nextBefore, controller.signal)
      if (!controller.signal.aborted) {
        setHistory({ ...next, revisions: [...history.revisions, ...next.revisions] })
      }
    } catch (failure) {
      if (!controller.signal.aborted) showFailure(failure)
    } finally {
      if (!controller.signal.aborted) { listing.current = null; setLoading(false) }
    }
  }

  async function download(revision: number) {
    if (saving.current) return
    const controller = new AbortController()
    saving.current = controller
    setDownloading(revision)
    clearFailure()
    try {
      const file = await downloadAppointmentPdf(requestId, revision, controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setNotice(`เริ่มดาวน์โหลดหลักฐานแต่งตั้ง ฉบับที่ ${revision} แล้ว`)
    } catch (failure) {
      if (!controller.signal.aborted) showFailure(failure)
    } finally {
      if (!controller.signal.aborted) {
        saving.current = null
        setDownloading(null)
      }
    }
  }

  const latestRevision = history?.currentRevision ?? currentRevision
  const outdated = latestRevision > currentRevision
  const shown = history?.revisions.find((item) => item.revision === currentRevision)
  const others = history?.revisions.filter((item) => item.revision !== currentRevision) ?? []

  function revisionLabel(revision: number) {
    return revision < latestRevision ? 'ถูกแทนที่แล้ว' : 'ฉบับปัจจุบัน'
  }

  function downloadButton(revision: number, text: string, bytes: number | null) {
    return (
      <button type="button" className={styles.secondaryButton} disabled={downloading !== null}
        aria-label={`ดาวน์โหลดหลักฐานแต่งตั้ง ฉบับที่ ${revision}`} onClick={() => download(revision)}>
        {downloading === revision ? 'กำลังดาวน์โหลด…' : text}
        {bytes !== null && <>{' · '}{formatPdfSize(bytes)}</>}
      </button>
    )
  }

  return (
    <section className={fields.decision} aria-busy={loading}>
      <Rows><Row title="หลักฐานแต่งตั้ง" action={downloadButton(currentRevision, 'ดาวน์โหลด', null)} note={<>
        ฉบับที่ {currentRevision} · {revisionLabel(currentRevision)}
        {shown && <>{' · '}เก็บเมื่อ <time dateTime={shown.recordedAt}>{dateTime.format(new Date(shown.recordedAt))}</time></>}
        {shown?.pdfBytes != null && <>{' · '}{formatPdfSize(shown.pdfBytes)}</>}
      </>} /></Rows>
      {outdated && (
        <p role="alert" className={styles.error}>
          มีกำหนดสอบฉบับที่ {latestRevision} ใหม่กว่าข้อมูลที่แสดง กรุณากด “โหลดข้อมูลล่าสุด” ก่อนใช้กำหนดสอบ
        </p>
      )}
      {loading && <p role="status">กำลังโหลดประวัติหลักฐานแต่งตั้ง…</p>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      {!loading && !history && <button type="button" className={styles.secondaryButton} onClick={retry}>โหลดประวัติอีกครั้ง</button>}
      {history && (
        <details className={styles.history}>
          <summary>ประวัติหลักฐานแต่งตั้งฉบับอื่น</summary>
          {others.length === 0 ? <p className={fields.fileNote}>ยังไม่มีฉบับที่ถูกแทนที่</p> : (
            <ul>{others.map((item) => (
              <li key={item.revision}>
                <p>ฉบับที่ {item.revision} · <span className={styles.statusTag}>{revisionLabel(item.revision)}</span></p>
                <p>เก็บเมื่อ <time dateTime={item.recordedAt}>{dateTime.format(new Date(item.recordedAt))}</time></p>
                <div className={styles.historyFiles}>
                  {downloadButton(item.revision, `ดาวน์โหลดฉบับที่ ${item.revision}`, item.pdfBytes)}
                </div>
              </li>
            ))}</ul>
          )}
          {history.nextBefore !== null && (
            <button type="button" className={styles.secondaryButton} disabled={loading} onClick={more}>ดูฉบับก่อนหน้าเพิ่มเติม</button>
          )}
        </details>
      )}
    </section>
  )
}
